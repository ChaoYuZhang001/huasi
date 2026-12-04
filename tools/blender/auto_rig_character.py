#!/usr/bin/env python3
r"""
Production Blender CLI Auto-Rigger for 《三四山河》 A-Pose Characters.

Automatically detects anatomical landmarks (including crown/plume-aware head height
for Boss characters like 齐天大圣残魂), builds a clean UE5 Mannequin-compatible
skeleton (+ weapon_r/weapon_l sockets & finger grip curl bones), computes watertight
1.0cm Voxel-Proxy Bone Heat skinning with Dual-Quaternion volume preservation,
exports UE5 FBX + Web/Blender GLB, and renders a 4-pose stress-test QA sheet.

Usage (Mac or Windows):
  blender --background --factory-startup --python tools/blender/auto_rig_character.py
Optional flags after `--`:
  --in-dir  assets/game-ready/characters
  --out-dir assets/rigged
  --only    hero-male
  --no-qa
"""
from __future__ import annotations

import argparse
import json
import math
import struct
import sys
import time
import zlib
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Euler, Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CHARACTERS = [
    "hero-male",
    "hero-female",
    "boss-great-sage-remnant",
    "npc-fenzhou-keeper",
]

# Per-character anatomical overrides only where extreme costume/crown shapes exist;
# otherwise 100% auto-detected from vertex silhouettes.
CHAR_PROFILES = {
    "hero-male": {"shoulder_ratio": 0.72, "hip_frac": 0.525, "knee_frac": 0.275},
    "hero-female": {"shoulder_ratio": 0.68, "hip_frac": 0.530, "knee_frac": 0.280},
    "boss-great-sage-remnant": {"shoulder_ratio": 0.68, "hip_frac": 0.505, "knee_frac": 0.270},
    "npc-fenzhou-keeper": {"shoulder_ratio": 0.68, "hip_frac": 0.505, "knee_frac": 0.265},
}


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser(description="Auto-rig A-Pose characters in Blender with UE5 Mannequin bones")
    p.add_argument("--in-dir", default=str(REPO_ROOT / "assets" / "game-ready" / "characters"))
    p.add_argument("--out-dir", default=str(REPO_ROOT / "assets" / "rigged"))
    p.add_argument("--only", default="", help="Only rig one character stem (e.g. hero-male)")
    p.add_argument("--voxel-size", type=float, default=0.016, help="Initial watertight proxy voxel size in meters")
    p.add_argument("--no-qa", action="store_true", help="Skip 4-pose EEVEE QA renders")
    return p.parse_args(argv)


def detect_landmarks(obj: bpy.types.Object, profile: dict) -> dict:
    co = np.array([obj.matrix_world @ v.co for v in obj.data.vertices], dtype=np.float64)
    z_min, z_raw_max = float(co[:, 2].min()), float(co[:, 2].max())

    # Determine true anatomical head top (ignore detached twin plumes/antennas with no center mass)
    z_head_top = z_raw_max
    for z_probe in np.linspace(z_raw_max, z_min + 0.70 * (z_raw_max - z_min), 60):
        band = co[(co[:, 2] >= z_probe - 0.025) & (co[:, 2] <= z_probe + 0.025)]
        center_band = band[np.abs(band[:, 0]) < 0.045]
        if len(center_band) >= 25:
            z_head_top = float(z_probe) + 0.02
            break
    H = z_head_top - z_min

    def slice_pts(f0: float, f1: float) -> np.ndarray:
        return co[(co[:, 2] >= z_min + f0 * H) & (co[:, 2] <= z_min + f1 * H)]

    # Detect exact neck Z (narrowest central silhouette between 80% and 90% of anatomical height H)
    best_neck_z = z_min + 0.855 * H
    best_span = 1e9
    for frac in np.linspace(0.79, 0.895, 25):
        pts = slice_pts(frac - 0.012, frac + 0.012)
        if len(pts) > 15:
            span = float(np.percentile(pts[:, 0], 98) - np.percentile(pts[:, 0], 2))
            if span < best_span:
                best_span = span
                best_neck_z = z_min + frac * H

    # Detect facing direction (+Y or -Y): toes extend further forward than heels
    foot_pts = slice_pts(0.005, 0.08)
    front_sign = -1.0 if abs(np.percentile(foot_pts[:, 1], 4)) >= abs(np.percentile(foot_pts[:, 1], 96)) else 1.0
    left_foot = foot_pts[foot_pts[:, 0] > 0.02]
    foot_x = float(np.median(left_foot[:, 0])) if len(left_foot) else 0.105 * H
    foot_y = float(np.median(left_foot[:, 1])) if len(left_foot) else 0.0
    toe_y = float(np.percentile(left_foot[:, 1], 4 if front_sign < 0 else 96)) if len(left_foot) else front_sign * 0.11

    # Torso centerline Y
    torso_pts = slice_pts(0.55, 0.78)
    center_torso = torso_pts[np.abs(torso_pts[:, 0]) < 0.12]
    torso_y = float(np.median(center_torso[:, 1])) if len(center_torso) else 0.0

    # Detect outermost A-Pose hand/finger tip on +X side between 42% and 62% of H
    arm_pts = slice_pts(0.42, 0.62)
    outer_pts = arm_pts[arm_pts[:, 0] > float(np.percentile(arm_pts[:, 0], 88))]
    if len(outer_pts) >= 10:
        hand_tip_x = float(np.percentile(outer_pts[:, 0], 97))
        tip_band = outer_pts[outer_pts[:, 0] >= hand_tip_x - 0.045]
        hand_tip_z = float(np.median(tip_band[:, 2]))
        hand_tip_y = float(np.median(tip_band[:, 1]))
    else:
        hand_tip_x, hand_tip_y, hand_tip_z = 0.24 * H, torso_y, z_min + 0.50 * H

    # Shoulder joint inside anatomical socket (below neck, inset from outer deltoid/pauldron)
    sh_z = best_neck_z - 0.068 * H
    sh_pts = slice_pts((sh_z - z_min) / H - 0.02, (sh_z - z_min) / H + 0.02)
    sh_outer_x = float(np.percentile(sh_pts[:, 0], 95)) if len(sh_pts) else 0.13 * H
    sh_x = max(0.085 * H, min(0.145 * H, sh_outer_x * profile["shoulder_ratio"]))
    sh_slice = sh_pts[sh_pts[:, 0] > sh_x * 0.65]
    sh_y = float(np.median(sh_slice[:, 1])) if len(sh_slice) else torso_y

    # Trace arm vector from shoulder -> hand tip; locate wrist (~83% along arm) & elbow (~48% along arm)
    sh_vec = Vector((sh_x, sh_y, sh_z))
    tip_vec = Vector((hand_tip_x, hand_tip_y, hand_tip_z))
    arm_dir = tip_vec - sh_vec
    wrist_vec = sh_vec + arm_dir * 0.80
    grip_vec = sh_vec + arm_dir * 0.90
    elbow_vec = sh_vec + arm_dir * 0.48 + Vector((0.0, -front_sign * 0.018 * H, 0.008 * H))

    # Pelvis, spine, legs
    hip_z = z_min + profile["hip_frac"] * H
    hip_x = max(0.052 * H, min(0.095 * H, foot_x * 0.78))
    knee_z = z_min + profile["knee_frac"] * H
    knee_x = (hip_x + foot_x) * 0.52
    knee_y = torso_y + front_sign * 0.016 * H
    ankle_z = z_min + 0.055 * H
    head_base_z = best_neck_z + 0.032 * H

    return {
        "H": H,
        "z_min": z_min,
        "z_raw_max": z_raw_max,
        "z_head_top": z_head_top,
        "front_sign": front_sign,
        "torso_y": torso_y,
        "pelvis": Vector((0.0, torso_y, hip_z)),
        "spine_01": Vector((0.0, torso_y, hip_z + 0.072 * H)),
        "spine_02": Vector((0.0, torso_y, hip_z + 0.150 * H)),
        "spine_03": Vector((0.0, torso_y, best_neck_z - 0.055 * H)),
        "neck_01": Vector((0.0, torso_y, best_neck_z)),
        "head": Vector((0.0, torso_y, head_base_z)),
        "head_top": Vector((0.0, torso_y, z_head_top)),
        "clavicle_l": Vector((0.025 * H, torso_y, sh_z + 0.012 * H)),
        "upperarm_l": sh_vec,
        "lowerarm_l": elbow_vec,
        "hand_l": wrist_vec,
        "hand_grip_l": grip_vec,
        "hand_tip_l": tip_vec,
        "thigh_l": Vector((hip_x, torso_y, hip_z - 0.022 * H)),
        "calf_l": Vector((knee_x, knee_y, knee_z)),
        "foot_l": Vector((foot_x, foot_y, ankle_z)),
        "ball_l": Vector((foot_x, foot_y + (toe_y - foot_y) * 0.58, z_min + 0.014 * H)),
        "toe_l": Vector((foot_x, toe_y, z_min + 0.010 * H)),
    }


def build_ue5_armature(lm: dict, stem: str) -> bpy.types.Object:
    arm_data = bpy.data.armatures.new(f"{stem}_Skeleton")
    arm_obj = bpy.data.objects.new("Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connect=False, deform=True):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if (b.tail - b.head).length < 1e-4:
            b.tail = b.head + Vector((0, 0, 0.05))
        b.use_deform = deform
        if parent is not None:
            b.parent = parent
            b.use_connect = connect
        return b

    def mir(v: Vector) -> Vector:
        return Vector((-v.x, v.y, v.z))

    # Standard UE5 Mannequin / Quinn hierarchy
    root = add_bone("root", (0, 0, 0), (0, 0, 0.14), deform=False)
    pelvis = add_bone("pelvis", lm["pelvis"], lm["spine_01"], parent=root, connect=False)
    sp1 = add_bone("spine_01", lm["spine_01"], lm["spine_02"], parent=pelvis, connect=True)
    sp2 = add_bone("spine_02", lm["spine_02"], lm["spine_03"], parent=sp1, connect=True)
    sp3 = add_bone("spine_03", lm["spine_03"], lm["neck_01"], parent=sp2, connect=True)
    neck = add_bone("neck_01", lm["neck_01"], lm["head"], parent=sp3, connect=True)
    add_bone("head", lm["head"], lm["head_top"], parent=neck, connect=True)

    # Note: Facing -Y => +X is character's anatomical left (_l), -X is right (_r)
    for side, fn in (("l", lambda v: v), ("r", mir)):
        clav = add_bone(f"clavicle_{side}", fn(lm["clavicle_l"]), fn(lm["upperarm_l"]), parent=sp3, connect=False)
        uarm = add_bone(f"upperarm_{side}", fn(lm["upperarm_l"]), fn(lm["lowerarm_l"]), parent=clav, connect=True)
        larm = add_bone(f"lowerarm_{side}", fn(lm["lowerarm_l"]), fn(lm["hand_l"]), parent=uarm, connect=True)
        hand = add_bone(f"hand_{side}", fn(lm["hand_l"]), fn(lm["hand_grip_l"]), parent=larm, connect=True)
        add_bone(f"hand_grip_{side}", fn(lm["hand_grip_l"]), fn(lm["hand_tip_l"]), parent=hand, connect=True)
        # Non-deform UE5 weapon socket inside palm (for 如意金箍棒 / swords / fans)
        palm = fn(lm["hand_grip_l"])
        add_bone(
            f"weapon_{side}",
            palm,
            palm + Vector((0.0, lm["front_sign"] * 0.12, 0.0)),
            parent=hand,
            connect=False,
            deform=False,
        )

        thigh = add_bone(f"thigh_{side}", fn(lm["thigh_l"]), fn(lm["calf_l"]), parent=pelvis, connect=False)
        calf = add_bone(f"calf_{side}", fn(lm["calf_l"]), fn(lm["foot_l"]), parent=thigh, connect=True)
        foot = add_bone(f"foot_{side}", fn(lm["foot_l"]), fn(lm["ball_l"]), parent=calf, connect=True)
        add_bone(f"ball_{side}", fn(lm["ball_l"]), fn(lm["toe_l"]), parent=foot, connect=True)

    # Align bone rolls cleanly along global axes for predictable UE5 retargeting
    bpy.ops.armature.select_all(action="SELECT")
    bpy.ops.armature.calculate_roll(type="GLOBAL_POS_Y")
    bpy.ops.object.mode_set(mode="OBJECT")
    arm_data.display_type = "OCTAHEDRAL"
    arm_obj.show_in_front = True
    return arm_obj


def _verify_proxy_weights(proxy: bpy.types.Object) -> bool:
    required = ("upperarm_l", "upperarm_r", "thigh_l", "thigh_r", "calf_l", "calf_r", "spine_02", "head")
    counts = {name: 0 for name in required}
    idx_to_name = {vg.index: vg.name for vg in proxy.vertex_groups if vg.name in counts}
    if len(idx_to_name) < len(required):
        return False
    for v in proxy.data.vertices:
        for g in v.groups:
            if g.weight > 0.05 and g.group in idx_to_name:
                counts[idx_to_name[g.group]] += 1
    return all(c >= 40 for c in counts.values())


def bind_with_voxel_proxy(mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object, lm: dict, voxel_size: float) -> dict:
    # 1. Adaptive watertight voxel proxy ladder so Blender Bone Heat succeeds 100% of the time
    #    (prevents silent Bone Heat failures on dense or ornate armored meshes like 齐天大圣残魂).
    proxy = None
    used_voxel = voxel_size
    ladder = [voxel_size, max(voxel_size, 0.018), 0.022, 0.028, 0.036]
    tried = []
    for vs in ladder:
        if vs in tried:
            continue
        tried.append(vs)
        cand = mesh_obj.copy()
        cand.data = mesh_obj.data.copy()
        cand.name = "RigVoxelProxy"
        bpy.context.scene.collection.objects.link(cand)

        bpy.ops.object.select_all(action="DESELECT")
        cand.select_set(True)
        bpy.context.view_layer.objects.active = cand
        remesh = cand.modifiers.new("VoxelClean", "REMESH")
        remesh.mode = "VOXEL"
        remesh.voxel_size = vs
        bpy.ops.object.modifier_apply(modifier=remesh.name)

        # Keep proxy clean & light (~16K tris) so Laplacian Bone Heat is fast and numerically stable
        if len(cand.data.polygons) > 18000:
            dec = cand.modifiers.new("ProxyDecimate", "DECIMATE")
            dec.ratio = max(0.08, 16000.0 / float(len(cand.data.polygons)))
            bpy.ops.object.modifier_apply(modifier=dec.name)

        bpy.ops.object.select_all(action="DESELECT")
        cand.select_set(True)
        arm_obj.select_set(True)
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")

        if _verify_proxy_weights(cand):
            proxy = cand
            used_voxel = vs
            print(f"  [HEAT OK] voxel={vs:.3f}m ({len(cand.data.vertices)} proxy verts)")
            break
        print(f"  [HEAT RETRY] voxel={vs:.3f}m incomplete, escalating...")
        bpy.data.objects.remove(cand, do_unlink=True)

    if proxy is None:
        raise RuntimeError("Bone Heat Weighting failed at all proxy voxel scales!")

    # 2. Transfer weights onto original high-detail PBR mesh (preserves 100% UVs & normals)
    mesh_obj.vertex_groups.clear()
    for vg in proxy.vertex_groups:
        mesh_obj.vertex_groups.new(name=vg.name)

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    dt = mesh_obj.modifiers.new("TransferWeights", "DATA_TRANSFER")
    dt.object = proxy
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    bpy.ops.object.modifier_apply(modifier=dt.name)
    bpy.data.objects.remove(proxy, do_unlink=True)

    # 3. Gentle smooth arm-weight taper on the lower waist/belly (never hard-cut across sleeve folds!)
    arm_vgs = [
        vg for vg in mesh_obj.vertex_groups
        if any(vg.name.startswith(p) for p in ("upperarm_", "lowerarm_", "hand_"))
    ]
    spine_vg_mid = mesh_obj.vertex_groups.get("spine_02") or mesh_obj.vertex_groups.get("spine_01")
    sh_z = lm["upperarm_l"].z
    sh_x = lm["upperarm_l"].x
    z_lo = sh_z - 0.22 * lm["H"]
    z_hi = sh_z - 0.10 * lm["H"]
    x_in = sh_x * 0.85
    x_out = sh_x * 1.35
    if arm_vgs and spine_vg_mid is not None:
        arm_indices = {vg.index for vg in arm_vgs}
        for v in mesh_obj.data.vertices:
            wco = mesh_obj.matrix_world @ v.co
            if wco.z >= z_hi or abs(wco.x) >= x_out:
                continue
            tz = max(0.0, min(1.0, (wco.z - z_lo) / max(1e-5, z_hi - z_lo)))
            tx = max(0.0, min(1.0, (abs(wco.x) - x_in) / max(1e-5, x_out - x_in)))
            keep = max(tz, tx)  # 0.0 deep on belly, smoothly ramps to 1.0 near armpit/sleeve
            if keep >= 0.99:
                continue
            removed = 0.0
            for g in list(v.groups):
                if g.group in arm_indices and g.weight > 1e-4:
                    new_w = g.weight * keep
                    removed += g.weight - new_w
                    mesh_obj.vertex_groups[g.group].add([v.index], new_w, "REPLACE")
            if removed > 1e-4:
                spine_vg_mid.add([v.index], removed, "ADD")

    # 4. Detached high ornaments/plumes strictly ABOVE skull top (e.g. Great Sage twin phoenix feathers)
    #    follow the head bone cleanly without touching face/forehead blending.
    head_vg = mesh_obj.vertex_groups.get("head")
    if head_vg is not None and lm["z_raw_max"] > lm["z_head_top"] + 0.03:
        plume_verts = [
            v.index for v in mesh_obj.data.vertices
            if (mesh_obj.matrix_world @ v.co).z >= lm["z_head_top"] - 0.02
        ]
        if plume_verts:
            for vg in mesh_obj.vertex_groups:
                if vg.name != "head":
                    vg.remove(plume_verts)
            head_vg.add(plume_verts, 1.0, "REPLACE")

    # 5. Parent mesh to armature with Dual-Quaternion volume preservation
    mesh_obj.parent = arm_obj
    mesh_obj.matrix_parent_inverse = arm_obj.matrix_world.inverted()
    arm_mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    arm_mod.object = arm_obj
    arm_mod.use_deform_preserve_volume = True

    # 6. Smooth transitions (eliminates armpit pinching & stiff skirt folds), cap to 4 influences/vert (UE5/WebGL GPU spec)
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
    bpy.ops.object.vertex_group_smooth(group_select_mode="ALL", factor=0.5, repeat=6)
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    # 7. Guarantee 0 zero-weight vertices (fallback to spine_01/pelvis only for isolated orphan vertices)
    spine_vg = mesh_obj.vertex_groups.get("spine_01") or mesh_obj.vertex_groups.get("pelvis")
    zero_fixed = 0
    for v in mesh_obj.data.vertices:
        if sum(g.weight for g in v.groups) < 1e-4 and spine_vg is not None:
            spine_vg.add([v.index], 1.0, "REPLACE")
            zero_fixed += 1

    zero_after = sum(1 for v in mesh_obj.data.vertices if sum(g.weight for g in v.groups) < 1e-4)
    deform_bones = [b.name for b in arm_obj.data.bones if b.use_deform]
    socket_bones = [b.name for b in arm_obj.data.bones if not b.use_deform]
    return {
        "proxyVoxelMeters": used_voxel,
        "totalBones": len(arm_obj.data.bones),
        "deformBones": len(deform_bones),
        "socketBones": socket_bones,
        "zeroWeightVertsFixed": zero_fixed,
        "zeroWeightVerts": zero_after,
    }


def setup_studio(total_h: float):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE" if bpy.app.version >= (5, 0, 0) else "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 540
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("RigStudio")
    scene.world = world
    if bpy.app.version < (5, 0, 0):
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background") if world.node_tree else None
    if bg:
        bg.inputs["Color"].default_value = (0.14, 0.15, 0.18, 1.0)
        bg.inputs["Strength"].default_value = 1.25

    for name, loc, energy, size in (
        ("Key", (2.4, -3.2, total_h * 1.15), 280, 2.2),
        ("Fill", (-2.6, -2.4, total_h * 0.8), 120, 2.5),
        ("Rim", (0.0, 2.8, total_h * 1.15), 190, 2.0),
    ):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, total_h * 0.5)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    cam_d = bpy.data.cameras.new("QACam")
    cam_d.lens = 52
    cam = bpy.data.objects.new("QACam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def pose_and_render(arm_obj, cam, out_png: Path, rotations: dict, cam_loc: Vector, target_z: float):
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    for bname, degs in rotations.items():
        pb = arm_obj.pose.bones.get(bname)
        if pb:
            pb.rotation_euler = Euler([math.radians(d) for d in degs], "XYZ")
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()

    cam.location = cam_loc
    cam.rotation_euler = (Vector((0, 0, target_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)


def stitch_2x2_sheet(panel_paths: list[Path], out_path: Path):
    """Combine four equal-size PNGs into a 2x2 QA contact sheet using Blender Image API (zero PIL dependency)."""
    imgs = [bpy.data.images.load(str(p)) for p in panel_paths]
    w, h = imgs[0].size[0], imgs[0].size[1]
    sheet_w, sheet_h = w * 2, h * 2
    canvas = np.zeros((sheet_h, sheet_w, 4), dtype=np.float32)
    # Blender image pixels are bottom-to-top rows!
    placements = [(0, h), (w, h), (0, 0), (w, 0)]
    for img, (ox, oy) in zip(imgs, placements):
        arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
        canvas[oy : oy + h, ox : ox + w, :] = arr
        bpy.data.images.remove(img)
    out_img = bpy.data.images.new("RigQASheet", width=sheet_w, height=sheet_h, alpha=False)
    out_img.pixels.foreach_set(canvas.ravel())
    out_img.filepath_raw = str(out_path)
    out_img.file_format = "PNG"
    out_img.save()
    bpy.data.images.remove(out_img)


def rig_character(stem: str, src_glb: Path, out_dir: Path, voxel_size: float, do_qa: bool) -> dict:
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    bpy.ops.import_scene.gltf(filepath=str(src_glb))
    meshes = [o for o in scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh found in {src_glb}")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    mesh_obj = bpy.context.view_layer.objects.active
    mesh_obj.name = stem
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Weld split glTF UV-seam vertices (UVs live on loops so welding preserves 100% exact textures
    # while letting weight smoothing cross seams without ever tearing cloth apart under extreme poses!)
    bm_weld = bmesh.new()
    bm_weld.from_mesh(mesh_obj.data)
    bmesh.ops.remove_doubles(bm_weld, verts=bm_weld.verts, dist=0.0003)
    bm_weld.to_mesh(mesh_obj.data)
    bm_weld.free()
    mesh_obj.data.update()
    for obj in list(scene.objects):
        if obj != mesh_obj:
            bpy.data.objects.remove(obj, do_unlink=True)

    profile = CHAR_PROFILES.get(stem, {"shoulder_ratio": 0.70, "hip_frac": 0.52, "knee_frac": 0.275})
    lm = detect_landmarks(mesh_obj, profile)
    arm_obj = build_ue5_armature(lm, stem)
    stats = bind_with_voxel_proxy(mesh_obj, arm_obj, lm, voxel_size)

    try:
        bpy.ops.file.pack_all()
    except Exception:
        pass

    out_dir.mkdir(parents=True, exist_ok=True)
    out_glb = out_dir / f"{stem}-rigged.glb"
    out_fbx = out_dir / f"{stem}-rigged.fbx"

    # Export clean REST-POSE rigged GLB & UE5-ready FBX
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_format="GLB",
        use_selection=True,
        export_skins=True,
        export_all_influences=False,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=85,
        export_draco_mesh_compression_enable=False,
    )
    bpy.ops.export_scene.fbx(
        filepath=str(out_fbx),
        use_selection=True,
        object_types={"ARMATURE", "MESH"},
        apply_scale_options="FBX_SCALE_ALL",
        path_mode="COPY",
        embed_textures=True,
        mesh_smooth_type="FACE",
        add_leaf_bones=False,
        primary_bone_axis="Y",
        secondary_bone_axis="X",
        armature_nodetype="NULL",
        bake_anim=False,
    )

    qa_sheet = None
    if do_qa:
        total_h = lm["z_raw_max"] - lm["z_min"]
        dist = total_h * 1.95
        tz = total_h * 0.50
        cam = setup_studio(total_h)
        tmp_dir = out_dir / "_tmp_qa"
        tmp_dir.mkdir(parents=True, exist_ok=True)
        panels = []
        poses = [
            ("01_rest", {}, Vector((0.0, -dist, tz + 0.08))),
            ("02_arms_high", {
                "clavicle_l": (0, 0, -14), "upperarm_l": (0, 0, -68), "lowerarm_l": (0, 0, -32),
                "clavicle_r": (0, 0, 14), "upperarm_r": (0, 0, 68), "lowerarm_r": (0, 0, 32),
                "spine_02": (-6, 0, 0), "head": (5, 0, 0),
            }, Vector((0.45, -dist, tz + 0.14))),
            ("03_run", {
                "thigh_l": (-38, 0, 0), "calf_l": (30, 0, 0), "foot_l": (12, 0, 0),
                "thigh_r": (34, 0, 0), "calf_r": (48, 0, 0),
                "upperarm_l": (30, 0, 0), "lowerarm_l": (-42, 0, 0), "hand_grip_l": (-35, 0, 0),
                "upperarm_r": (-34, 0, 0), "lowerarm_r": (-36, 0, 0), "hand_grip_r": (-35, 0, 0),
                "spine_01": (12, 0, 8), "head": (-8, 0, -8),
            }, Vector((dist * 0.72, -dist * 0.68, tz + 0.06))),
            ("04_stance", {
                "thigh_l": (-28, 0, -16), "calf_l": (40, 0, 0), "foot_l": (-10, 0, 0),
                "thigh_r": (-28, 0, 16), "calf_r": (40, 0, 0), "foot_r": (-10, 0, 0),
                "upperarm_l": (-42, 18, -22), "lowerarm_l": (-52, 0, 0), "hand_grip_l": (-45, 0, 0),
                "upperarm_r": (-32, -18, 28), "lowerarm_r": (-62, 0, 0), "hand_grip_r": (-45, 0, 0),
                "spine_02": (10, 0, -14), "head": (-6, 0, 16),
            }, Vector((dist * 0.42, -dist * 0.90, tz + 0.02))),
        ]
        for pname, rots, cloc in poses:
            p_png = tmp_dir / f"{stem}_{pname}.png"
            pose_and_render(arm_obj, cam, p_png, rots, cloc, tz)
            panels.append(p_png)
        qa_sheet = out_dir / f"{stem}-rig-qa.png"
        stitch_2x2_sheet(panels, qa_sheet)
        for p in panels:
            p.unlink(missing_ok=True)
        try:
            tmp_dir.rmdir()
        except OSError:
            pass

    def rel(p: Path) -> str:
        try:
            return p.resolve().relative_to(REPO_ROOT.resolve()).as_posix()
        except ValueError:
            return p.as_posix()

    return {
        "id": stem,
        "heightMeters": round(lm["z_raw_max"] - lm["z_min"], 3),
        "anatomicalHeightMeters": round(lm["H"], 3),
        "neckZ": round(lm["neck_01"].z, 3),
        **stats,
        "glb": rel(out_glb),
        "glbMB": round(out_glb.stat().st_size / (1024 * 1024), 2),
        "fbx": rel(out_fbx),
        "fbxMB": round(out_fbx.stat().st_size / (1024 * 1024), 2),
        "qaSheet": rel(qa_sheet) if qa_sheet else None,
        "elapsedSec": round(time.time() - t0, 2),
    }


def main() -> int:
    args = parse_args()
    in_dir = Path(args.in_dir)
    out_dir = Path(args.out_dir)
    targets = [args.only] if args.only else DEFAULT_CHARACTERS

    records = []
    for stem in targets:
        src = in_dir / f"{stem}.glb"
        if not src.is_file():
            print(f"[SKIP] Missing input GLB: {src}")
            continue
        print(f"[RIG] {stem} (voxel={args.voxel_size}m)...")
        rec = rig_character(stem, src, out_dir, args.voxel_size, do_qa=not args.no_qa)
        records.append(rec)
        print(
            f"  DONE: {rec['totalBones']} bones ({rec['deformBones']} deform) | "
            f"zeroW={rec['zeroWeightVerts']} | GLB {rec['glbMB']} MB | FBX {rec['fbxMB']} MB | {rec['elapsedSec']}s"
        )

    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps({"characters": records}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved rig manifest: {manifest_path} ({len(records)} characters)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
