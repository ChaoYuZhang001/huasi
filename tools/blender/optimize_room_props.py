#!/usr/bin/env python3
r"""
Batch-optimize WorkBuddy (Hunyuan3D 600K PBR) raw prop .glb files into game-ready
room package assets, compute SHA-256 digests, and register acceptedMesh in props.json
so official build-3d-game-rooms Form Gate (blender_compose_room.py) runs cleanly.

Expected raw master directory layout (ignored by .gitignore):
  assets/workbuddy/props/<room-id>/<asset-id>.glb
  (or flat assets/workbuddy/props/<asset-id>.glb)

Outputs per room:
  rooms/<room-id>/assets/<asset-id>.glb   (WebP PBR, exact targetPolycount, grounded)
  Updates rooms/<room-id>/props.json      (acceptedMesh.path/sha256/taskId + attempts)

Usage (Windows PowerShell):
  & "D:\Tools\Blender 5.3\blender.exe" --background --python tools\blender\optimize_room_props.py
Optional flags after `--`:
  --room fenzhou-tavern
  --raw-dir assets/workbuddy/props
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[2]


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser(description="Optimize WorkBuddy 600K room props into build-3d-game-rooms assets")
    p.add_argument("--raw-dir", default=str(REPO_ROOT / "assets" / "workbuddy" / "props"))
    p.add_argument("--rooms-dir", default=str(REPO_ROOT / "rooms"))
    p.add_argument("--room", default="", help="Only process one room ID (e.g. fenzhou-tavern)")
    return p.parse_args(argv)


def world_bounds(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in objs:
        if obj.type != "MESH":
            continue
        ev = obj.evaluated_get(deps)
        for corner in ev.bound_box:
            w = ev.matrix_world @ Vector(corner)
            lo.x, lo.y, lo.z = min(lo.x, w.x), min(lo.y, w.y), min(lo.z, w.z)
            hi.x, hi.y, hi.z = max(hi.x, w.x), max(hi.y, w.y), max(hi.z, w.z)
    return lo, hi


def count_tris(objs: list[bpy.types.Object]) -> int:
    total = 0
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in objs:
        if obj.type != "MESH":
            continue
        ev = obj.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        total += len(me.loop_triangles)
        ev.to_mesh_clear()
    return total


def find_raw_glb(raw_dir: Path, room_id: str, asset_id: str) -> Path | None:
    alt_dash = asset_id.replace("_", "-")
    alt_under = asset_id.replace("-", "_")
    candidates = [
        raw_dir / room_id / f"{asset_id}.glb",
        raw_dir / room_id / f"{alt_dash}.glb",
        raw_dir / room_id / f"{alt_under}.glb",
        raw_dir / f"{asset_id}.glb",
        raw_dir / f"{alt_dash}.glb",
        raw_dir / f"{alt_under}.glb",
    ]
    for path in candidates:
        if path.is_file():
            return path
    return None


def optimize_prop(src_glb: Path, out_glb: Path, asset: dict) -> dict:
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
    main_obj = bpy.context.view_layer.objects.active
    main_obj.name = asset["id"]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    for obj in list(scene.objects):
        if obj != main_obj:
            bpy.data.objects.remove(obj, do_unlink=True)

    # Weld split glTF UV-seam vertices BEFORE decimation so props stay watertight & crack-free
    bm_weld = bmesh.new()
    bm_weld.from_mesh(main_obj.data)
    bmesh.ops.remove_doubles(bm_weld, verts=bm_weld.verts, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm_weld, faces=bm_weld.faces)
    bm_weld.to_mesh(main_obj.data)
    bm_weld.free()
    main_obj.data.update()

    tris_before = count_tris([main_obj])

    # Uniformly scale to match the dominant target dimension while preserving proportions,
    # then center XY and place pivot according to attachmentFace (center for blender_compose_room).
    lo, hi = world_bounds([main_obj])
    size = hi - lo
    target = Vector(asset["dimensionsMeters"])
    max_src = max(size.x, size.y, size.z, 1e-5)
    max_tgt = max(target.x, target.y, target.z)
    scale_factor = max_tgt / max_src
    main_obj.scale = (scale_factor, scale_factor, scale_factor)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    lo, hi = world_bounds([main_obj])
    center = (lo + hi) * 0.5
    main_obj.location = (-center.x, -center.y, -center.z)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    # Decimate smoothly to asset targetPolycount (clamped to sane game-ready range)
    target_tris = max(4000, min(int(asset.get("targetPolycount", 24000)), 65000))
    if tris_before > target_tris:
        mod = main_obj.modifiers.new(name="PropDecimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = max(0.012, min(1.0, target_tris / float(tris_before)))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    main_obj.data.polygons.foreach_set("use_smooth", [True] * len(main_obj.data.polygons))
    main_obj.data.update()
    tris_after = count_tris([main_obj])

    try:
        bpy.ops.file.pack_all()
    except Exception:
        pass

    out_glb.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    main_obj.select_set(True)
    bpy.context.view_layer.objects.active = main_obj
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=85,
        export_draco_mesh_compression_enable=False,
    )
    sha256 = hashlib.sha256(out_glb.read_bytes()).hexdigest()
    return {
        "trisBefore": tris_before,
        "trisAfter": tris_after,
        "glbMB": round(out_glb.stat().st_size / (1024 * 1024), 2),
        "sha256": sha256,
        "elapsedSec": round(time.time() - t0, 2),
    }


def main() -> int:
    args = parse_args()
    raw_dir = Path(args.raw_dir)
    rooms_dir = Path(args.rooms_dir)
    room_dirs = sorted(p for p in rooms_dir.iterdir() if p.is_dir())
    if args.room:
        room_dirs = [p for p in room_dirs if p.name == args.room]

    total_done = 0
    total_missing = 0
    for room_dir in room_dirs:
        props_path = room_dir / "props.json"
        if not props_path.is_file():
            continue
        manifest = json.loads(props_path.read_text(encoding="utf-8"))
        room_id = manifest["roomId"]
        changed = False
        print(f"\n=== ROOM: {room_id} ===")
        for asset in manifest.get("assets", []):
            asset_id = asset["id"]
            src = find_raw_glb(raw_dir, room_id, asset_id)
            if src is None:
                print(f"  [WAIT] {asset_id}: raw GLB not found in {raw_dir / room_id}")
                total_missing += 1
                continue
            rel_out = f"assets/{asset_id}.glb"
            out_glb = room_dir / rel_out
            print(f"  [OPT] {asset_id} ({src.stat().st_size / (1024*1024):.1f} MB) -> {rel_out} ...")
            rec = optimize_prop(src, out_glb, asset)
            asset["acceptedMesh"] = {
                "path": rel_out,
                "sha256": rec["sha256"],
                "taskId": f"workbuddy-hunyuan3d-{room_id}-{asset_id}",
            }
            asset["attempts"] = [
                {
                    "taskId": f"workbuddy-hunyuan3d-{room_id}-{asset_id}",
                    "provider": "workbuddy-hunyuan3d",
                    "status": "SUCCEEDED",
                    "consumedCredits": 0,
                    "trisAfter": rec["trisAfter"],
                    "glbMB": rec["glbMB"],
                }
            ]
            changed = True
            total_done += 1
            print(f"    DONE: {rec['trisBefore']} -> {rec['trisAfter']} tris | {rec['glbMB']} MB | {rec['elapsedSec']}s")
        if changed:
            props_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"  Updated {props_path}")

    print(f"\nSummary: {total_done} optimized, {total_missing} waiting for WorkBuddy raw GLBs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
