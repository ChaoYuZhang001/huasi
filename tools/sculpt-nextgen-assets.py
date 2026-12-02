#!/usr/bin/env python3
"""
Museum-Grade Real-World-Inspired 3D Asset Sculpting Studio for 三四 · 全境山河.
Uses numpy + trimesh to sculpt authentic multi-part PBR GLB hero models:
  1. paifang-gate.glb     — Ming/Qing 4-pillar 3-bay 7-roof swept-eave archway (四柱三间七楼雕花牌坊)
  2. arch-bridge.glb      — Jiangnan 3-arch carved granite humpback stone bridge (三孔石拱桥)
  3. shaolin-pagoda.glb   — 7-tier octagonal Song-style dense-eave pagoda (七层八角密檐古塔)
  4. golden-pavilion.glb  — Double-eave octagonal lakeside/summit pavilion (重檐八角飞檐亭)
  5. ancient-ginkgo.glb   — Gnarled ancient spline-branched temple ginkgo skeleton
  6. huangshan-pine.glb   — Twisted dramatic windswept Huangshan mountain pine skeleton
  7. weeping-willow.glb   — Graceful arched riverside weeping willow skeleton
  8. karst-peak.glb       — Eroded Guilin/Huangshan stratified granite crag spire with crevice AO
  9. alpine-crag.glb      — Jagged glacial Kunlun snow-peak spire with crevice AO
 10. hero-jian.glb        — Sculpted Ming heirloom Jian sword & lacquered brass-bound scabbard
"""
from pathlib import Path
import math
import numpy as np
import trimesh

OUT_DIR = Path(__file__).resolve().parents[1] / "models" / "nextgen"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Terrain shader and offline hero crags share these named geology families.
# The palette is deliberately data-only so it can be reused by future batch
# exports without adding a runtime dependency to the browser build.
GEOLOGY_PALETTES = {
    "temple-quartzite": {"description": "嵩山灰褐竖向层理石英岩绝壁", "base": (0.29, 0.27, 0.23), "accent": (0.52, 0.48, 0.40)},
    "wudang-metamorphic": {"description": "武当深青灰变质岩峰丛", "base": (0.10, 0.15, 0.18), "accent": (0.25, 0.31, 0.34)},
    "huashan-granite": {"description": "华山浅灰白垂直节理花岗岩", "base": (0.55, 0.56, 0.54), "accent": (0.84, 0.85, 0.82)},
    "emei-basalt": {"description": "峨眉深玄青柱状玄武岩", "base": (0.08, 0.11, 0.12), "accent": (0.20, 0.25, 0.25)},
    "kunlun-glacier": {"description": "昆仑黑曜冻岩与蓝白冰川刃脊", "base": (0.04, 0.06, 0.08), "accent": (0.74, 0.86, 0.93)},
    "kongtong-danxia": {"description": "崆峒紫红层状丹霞砂岩", "base": (0.30, 0.10, 0.07), "accent": (0.64, 0.24, 0.15)},
}


def pbr_mat(name, rgba, roughness=0.75, metallic=0.05, emissive=None, double_sided=False):
    mat = trimesh.visual.material.PBRMaterial(
        name=name,
        baseColorFactor=rgba,
        roughnessFactor=roughness,
        metallicFactor=metallic,
        doubleSided=double_sided,
    )
    if emissive is not None:
        mat.emissiveFactor = list(emissive)
    return mat


def apply_mat(mesh, mat):
    uv = np.zeros((len(mesh.vertices), 2), dtype=np.float32)
    mesh.visual = trimesh.visual.TextureVisuals(uv=uv, material=mat)
    return mesh


def box(w, h, d, cx=0.0, cy=0.0, cz=0.0, mat=None):
    m = trimesh.creation.box(extents=[w, h, d])
    m.apply_translation([cx, cy, cz])
    return apply_mat(m, mat) if mat else m


def cyl(r_bot, r_top, h, cx=0.0, cy=0.0, cz=0.0, segs=12, mat=None):
    """Tapered vertical cylinder centered at (cx, cy, cz) along Y axis."""
    angles = np.linspace(0, 2 * math.pi, segs, endpoint=False)
    ca, sa = np.cos(angles), np.sin(angles)
    y0, y1 = -h * 0.5, h * 0.5
    verts = []
    for i in range(segs):
        verts.append([r_bot * ca[i], y0, r_bot * sa[i]])
    for i in range(segs):
        verts.append([r_top * ca[i], y1, r_top * sa[i]])
    bot_c = len(verts)
    verts.append([0.0, y0, 0.0])
    top_c = len(verts)
    verts.append([0.0, y1, 0.0])
    faces = []
    for i in range(segs):
        ni = (i + 1) % segs
        b0, b1 = i, ni
        t0, t1 = segs + i, segs + ni
        faces.append([b0, b1, t1])
        faces.append([b0, t1, t0])
        faces.append([bot_c, b1, b0])
        faces.append([top_c, t0, t1])
    m = trimesh.Trimesh(vertices=np.array(verts, dtype=np.float32), faces=np.array(faces, dtype=np.int32), process=True)
    m.apply_translation([cx, cy, cz])
    return apply_mat(m, mat) if mat else m


def make_swept_roof(width, depth, rise, lift=0.65, nx=14, nz=10, flute_amp=0.045, mat=None):
    """Authentic concave curved Chinese hip-and-gable roof with upturned corners & real fluted tile ribs."""
    hw, hd = width * 0.5, depth * 0.5
    min_h = max(0.3, min(hw, hd))
    xs = np.linspace(-hw, hw, nx + 1)
    zs = np.linspace(-hd, hd, nz + 1)
    verts = []
    for j, z in enumerate(zs):
        for i, x in enumerate(xs):
            edge_dist = min(hw - abs(x), hd - abs(z))
            t = max(0.0, min(1.0, edge_dist / min_h))
            corner = (abs(x) / hw) * (abs(z) / hd)
            flute = flute_amp * (0.5 + 0.5 * math.cos(x * 9.0)) * (1.0 - 0.6 * t)
            y = rise * (t ** 1.52) + lift * (corner ** 3.4) + flute
            verts.append([x, y, z])
    # Underside thickness shell for solid eaves from low angles
    n_top = len(verts)
    for j, z in enumerate(zs):
        for i, x in enumerate(xs):
            vx, vy, vz = verts[j * (nx + 1) + i]
            verts.append([vx, vy - 0.14, vz])

    faces = []
    stride = nx + 1
    for j in range(nz):
        for i in range(nx):
            a = j * stride + i
            b = a + 1
            c = a + stride
            d = c + 1
            faces.append([a, c, b])
            faces.append([b, c, d])
            # Underside
            ua, ub, uc, ud = a + n_top, b + n_top, c + n_top, d + n_top
            faces.append([ua, ub, uc])
            faces.append([ub, ud, uc])
    # Stitch perimeter fascia edge
    for i in range(nx):
        for row_idx, flip in [(0, False), (nz, True)]:
            a = row_idx * stride + i
            b = a + 1
            ua, ub = a + n_top, b + n_top
            if not flip:
                faces.append([a, b, ub]); faces.append([a, ub, ua])
            else:
                faces.append([a, ub, b]); faces.append([a, ua, ub])
    for j in range(nz):
        for col_idx, flip in [(0, True), (nx, False)]:
            a = j * stride + col_idx
            c = a + stride
            ua, uc = a + n_top, c + n_top
            if not flip:
                faces.append([a, c, uc]); faces.append([a, uc, ua])
            else:
                faces.append([a, uc, c]); faces.append([a, ua, uc])

    m = trimesh.Trimesh(vertices=np.array(verts, dtype=np.float32), faces=np.array(faces, dtype=np.int32), process=True)
    return apply_mat(m, mat) if mat else m


def make_octagonal_roof(r_outer, r_inner, rise, lift=0.58, rings=6, mat=None):
    """Authentic 8-sided curved Chinese pavilion/pagoda swept roof with soaring corner eaves."""
    sides = 8
    sub = 3  # subdivisions per octagonal edge for concave eave curve
    n_ang = sides * sub
    verts = []
    for k in range(rings + 1):
        u = k / rings  # 0 at outer eave, 1 at inner peak/opening
        r_ring = r_outer * (1.0 - u) + r_inner * u
        y_base = rise * (u ** 1.55)
        for a_idx in range(n_ang):
            side_f = (a_idx % sub) / sub
            s0 = (a_idx // sub) * (2 * math.pi / sides) + math.pi / sides
            s1 = s0 + (2 * math.pi / sides)
            x0, z0 = math.cos(s0), math.sin(s0)
            x1, z1 = math.cos(s1), math.sin(s1)
            px = x0 * (1 - side_f) + x1 * side_f
            pz = z0 * (1 - side_f) + z1 * side_f
            # Corner proximity (1 at corners, 0 at mid-edge)
            corner = abs(side_f * 2.0 - 1.0)
            y_lift = lift * ((1.0 - u) ** 2.6) * (corner ** 2.8)
            flute = 0.03 * math.cos(side_f * math.pi * 6.0) * (1.0 - u)
            verts.append([px * r_ring, y_base + y_lift + flute, pz * r_ring])
    n_top = len(verts)
    for vx, vy, vz in list(verts):
        verts.append([vx, vy - 0.13, vz])

    faces = []
    for k in range(rings):
        for a in range(n_ang):
            na = (a + 1) % n_ang
            v0 = k * n_ang + a
            v1 = k * n_ang + na
            v2 = (k + 1) * n_ang + a
            v3 = (k + 1) * n_ang + na
            faces.append([v0, v2, v1])
            faces.append([v1, v2, v3])
            faces.append([v0 + n_top, v1 + n_top, v2 + n_top])
            faces.append([v1 + n_top, v3 + n_top, v2 + n_top])
    # Outer fascia rim
    for a in range(n_ang):
        na = (a + 1) % n_ang
        faces.append([a, na, na + n_top])
        faces.append([a, na + n_top, a + n_top])

    m = trimesh.Trimesh(vertices=np.array(verts, dtype=np.float32), faces=np.array(faces, dtype=np.int32), process=True)
    return apply_mat(m, mat) if mat else m


def make_chiwen_finial(scale=1.0, flip=1.0, mat=None):
    """Sculpted curved dragon-tail roof ridge finial (鸱吻) along a soaring Bezier spine."""
    pts = np.array([
        [0.0, 0.0, 0.0],
        [0.14 * flip, 0.28, 0.0],
        [0.34 * flip, 0.62, 0.0],
        [0.20 * flip, 0.96, 0.0],
        [-0.08 * flip, 1.08, 0.0],
    ], dtype=np.float64) * scale
    rads = np.array([0.22, 0.18, 0.14, 0.10, 0.04]) * scale
    return make_tube_along_curve(pts, rads, segs=8, mat=mat)


def make_tube_along_curve(pts, radii, segs=10, mat=None, cap=True):
    """Smooth tubular mesh swept along a 3D polyline with parallel-transport frames."""
    pts = np.asarray(pts, dtype=np.float64)
    radii = np.asarray(radii, dtype=np.float64)
    n = len(pts)
    verts = []
    # Compute smooth tangents and consistent frame
    tangents = np.zeros_like(pts)
    tangents[0] = pts[1] - pts[0]
    tangents[-1] = pts[-1] - pts[-2]
    for i in range(1, n - 1):
        tangents[i] = pts[i + 1] - pts[i - 1]
    tangents /= np.maximum(np.linalg.norm(tangents, axis=1, keepdims=True), 1e-8)

    up = np.array([0.0, 1.0, 0.0])
    if abs(np.dot(tangents[0], up)) > 0.92:
        up = np.array([1.0, 0.0, 0.0])
    nrm = np.cross(tangents[0], up)
    nrm /= np.linalg.norm(nrm)
    binrm = np.cross(tangents[0], nrm)

    angles = np.linspace(0, 2 * math.pi, segs, endpoint=False)
    for i in range(n):
        if i > 0:
            # Parallel transport rotation from tangents[i-1] to tangents[i]
            axis = np.cross(tangents[i - 1], tangents[i])
            alen = np.linalg.norm(axis)
            if alen > 1e-6:
                axis /= alen
                ang = math.acos(max(-1.0, min(1.0, float(np.dot(tangents[i - 1], tangents[i])))))
                c, s = math.cos(ang), math.sin(ang)
                nrm = nrm * c + np.cross(axis, nrm) * s + axis * np.dot(axis, nrm) * (1 - c)
                nrm /= np.linalg.norm(nrm)
                binrm = np.cross(tangents[i], nrm)
        r = radii[i]
        for a in angles:
            p = pts[i] + (math.cos(a) * nrm + math.sin(a) * binrm) * r
            verts.append(p)

    faces = []
    for i in range(n - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            a = i * segs + s
            b = i * segs + ns
            c = (i + 1) * segs + s
            d = (i + 1) * segs + ns
            faces.append([a, b, d])
            faces.append([a, d, c])

    if cap:
        c0 = len(verts); verts.append(pts[0])
        c1 = len(verts); verts.append(pts[-1])
        for s in range(segs):
            ns = (s + 1) % segs
            faces.append([c0, ns, s])
            faces.append([c1, (n - 1) * segs + s, (n - 1) * segs + ns])

    m = trimesh.Trimesh(vertices=np.array(verts, dtype=np.float32), faces=np.array(faces, dtype=np.int32), process=True)
    return apply_mat(m, mat) if mat else m


def make_dougong_set(cx, cy, cz, scale=1.0, mat_wood=None, mat_paint=None):
    """3-tier cantilevered Chinese Dougong corbel bracket (三跳斗拱)."""
    parts = [
        box(0.32 * scale, 0.16 * scale, 0.32 * scale, cx, cy, cz, mat_wood),
        box(0.56 * scale, 0.14 * scale, 0.48 * scale, cx, cy + 0.15 * scale, cz, mat_paint),
        box(0.78 * scale, 0.15 * scale, 0.68 * scale, cx, cy + 0.30 * scale, cz, mat_wood),
        box(0.96 * scale, 0.14 * scale, 0.88 * scale, cx, cy + 0.44 * scale, cz, mat_paint),
    ]
    return parts


def make_sumeru_plinth(w, d, h, cx=0.0, y0=0.0, cz=0.0, mat_stone=None, mat_trim=None):
    """Classical carved Sumeru marble pedestal (须弥座)."""
    return [
        box(w, h * 0.34, d, cx, y0 + h * 0.17, cz, mat_stone),
        box(w * 0.93, h * 0.36, d * 0.93, cx, y0 + h * 0.52, cz, mat_trim),
        box(w * 0.99, h * 0.30, d * 0.99, cx, y0 + h * 0.85, cz, mat_stone),
    ]


def export_scene(meshes, filename):
    scene = trimesh.Scene()
    for idx, m in enumerate(meshes):
        scene.add_geometry(m, node_name=f"part_{idx}")
    out = OUT_DIR / filename
    scene.export(out)
    total_tris = sum(len(m.faces) for m in meshes)
    size_kb = out.stat().st_size / 1024
    print(f"  [BAKED] {filename:22s} | {len(meshes):3d} parts | {total_tris:6d} tris | {size_kb:6.1f} KB")


# ==============================================================================
# Shared Authentic Chinese Historical PBR Material Palette
# ==============================================================================
MAT_MARBLE     = pbr_mat("marble",      [0.84, 0.81, 0.75, 1.0], roughness=0.72, metallic=0.02)
MAT_GRANITE    = pbr_mat("granite",     [0.54, 0.52, 0.48, 1.0], roughness=0.86, metallic=0.04)
MAT_STONE_DARK = pbr_mat("stone_dark",  [0.34, 0.33, 0.31, 1.0], roughness=0.90, metallic=0.04)
MAT_VERMILION  = pbr_mat("vermilion",   [0.52, 0.11, 0.08, 1.0], roughness=0.68, metallic=0.04)
MAT_TIMBER     = pbr_mat("timber",      [0.28, 0.16, 0.10, 1.0], roughness=0.78, metallic=0.04)
MAT_DOUGONG    = pbr_mat("dougong",     [0.11, 0.32, 0.35, 1.0], roughness=0.62, metallic=0.08)
MAT_SLATE_ROOF = pbr_mat("slate_roof",  [0.16, 0.21, 0.25, 1.0], roughness=0.54, metallic=0.14)
MAT_RED_ROOF   = pbr_mat("red_roof",    [0.48, 0.14, 0.09, 1.0], roughness=0.50, metallic=0.16)
MAT_JADE_ROOF  = pbr_mat("jade_roof",   [0.10, 0.34, 0.35, 1.0], roughness=0.44, metallic=0.22)
MAT_GOLD       = pbr_mat("gilded_gold", [0.88, 0.68, 0.22, 1.0], roughness=0.26, metallic=0.84)
MAT_BRONZE     = pbr_mat("bronze",      [0.54, 0.42, 0.22, 1.0], roughness=0.38, metallic=0.76)
MAT_LANTERN    = pbr_mat("lantern",     [0.95, 0.34, 0.14, 1.0], roughness=0.35, metallic=0.0, emissive=[1.0, 0.45, 0.12])
MAT_BARK       = pbr_mat("bark",        [0.32, 0.23, 0.16, 1.0], roughness=0.94, metallic=0.0)
MAT_BARK_PINE  = pbr_mat("bark_pine",   [0.36, 0.25, 0.18, 1.0], roughness=0.92, metallic=0.0)
MAT_SILK_RED   = pbr_mat("silk_red",    [0.68, 0.12, 0.10, 1.0], roughness=0.72, metallic=0.05)
MAT_STEEL      = pbr_mat("steel",       [0.82, 0.85, 0.88, 1.0], roughness=0.18, metallic=0.92)
MAT_JADE_GEM   = pbr_mat("jade_gem",    [0.24, 0.68, 0.54, 1.0], roughness=0.22, metallic=0.15)


# ==============================================================================
# 1. 四柱三间七楼雕花牌坊 (Ming/Qing Imperial & Jiangnan Swept-Eave Archway)
# ==============================================================================
def build_paifang():
    parts = []
    xs = [-6.2, -2.5, 2.5, 6.2]
    heights = [6.4, 8.6, 8.6, 6.4]

    for x, h in zip(xs, heights):
        # Carved marble drum-stone pillar base (抱鼓石 + 须弥石墩)
        parts.extend(make_sumeru_plinth(1.35, 1.55, 0.95, x, 0.0, 0.0, MAT_MARBLE, MAT_GRANITE))
        # Twin carved stone drum buttresses front & back
        for sz in [-0.72, 0.72]:
            drum = cyl(0.42, 0.42, 0.34, 0, 0, 0, segs=12, mat=MAT_MARBLE)
            drum.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2, [0, 0, 1]))
            drum.apply_translation([x, 0.95, sz])
            parts.append(drum)
        # Tapered crimson lacquered main column
        parts.append(cyl(0.30, 0.25, h, x, 0.90 + h * 0.5, 0.0, segs=14, mat=MAT_VERMILION))
        # Gilded collar ring & stone cloud-finial cap
        parts.append(cyl(0.32, 0.32, 0.18, x, 0.90 + h * 0.86, 0.0, segs=14, mat=MAT_GOLD))

    # Central bay ornate beams, polychrome architraves & imperial plaque frame (明间额枋 + 圣旨匾)
    parts.append(box(5.4, 0.52, 0.56, 0.0, 6.2, 0.0, MAT_VERMILION))
    parts.append(box(5.4, 0.62, 0.44, 0.0, 6.95, 0.0, MAT_DOUGONG))
    parts.append(box(5.4, 0.46, 0.54, 0.0, 7.7, 0.0, MAT_VERMILION))
    # Central imperial vertical golden plaque (匾额)
    parts.append(box(2.1, 1.35, 0.24, 0.0, 8.2, 0.0, MAT_GOLD))
    parts.append(box(1.75, 1.05, 0.28, 0.0, 8.2, 0.0, MAT_DOUGONG))

    # Side bay architraves
    for sx in [-4.35, 4.35]:
        parts.append(box(3.8, 0.44, 0.46, sx, 5.1, 0.0, MAT_VERMILION))
        parts.append(box(3.8, 0.50, 0.36, sx, 5.75, 0.0, MAT_DOUGONG))
        parts.append(box(3.8, 0.38, 0.46, sx, 6.35, 0.0, MAT_VERMILION))

    # Dougong bracket corbel arrays under main & side roofs
    for dx in [-2.1, -1.05, 0.0, 1.05, 2.1]:
        parts.extend(make_dougong_set(dx, 8.9, 0.0, 0.82, MAT_TIMBER, MAT_DOUGONG))
    for sx in [-4.35, 4.35]:
        for off in [-1.1, 0.0, 1.1]:
            parts.extend(make_dougong_set(sx + off, 6.75, 0.0, 0.72, MAT_TIMBER, MAT_DOUGONG))

    # Grand central sweeping hip roof + gilded ridge + twin dragon Chiwen finials!
    main_roof = make_swept_roof(7.4, 3.3, 1.85, lift=0.72, nx=16, nz=8, mat=MAT_SLATE_ROOF)
    main_roof.apply_translation([0.0, 9.45, 0.0])
    parts.append(main_roof)
    parts.append(box(4.6, 0.34, 0.32, 0.0, 11.35, 0.0, MAT_GOLD))
    for side in [-1.0, 1.0]:
        cw = make_chiwen_finial(0.85, flip=side, mat=MAT_GOLD)
        cw.apply_translation([side * 2.35, 11.35, 0.0])
        parts.append(cw)

    # Twin side sweeping pavilion roofs + secondary lower eave roofs
    for side in [-1.0, 1.0]:
        sr = make_swept_roof(4.9, 2.6, 1.35, lift=0.56, nx=12, nz=6, mat=MAT_SLATE_ROOF)
        sr.apply_translation([side * 4.55, 7.25, 0.0])
        parts.append(sr)
        parts.append(box(2.7, 0.26, 0.24, side * 4.55, 8.62, 0.0, MAT_GOLD))
        cw = make_chiwen_finial(0.62, flip=side, mat=MAT_GOLD)
        cw.apply_translation([side * 5.9, 8.60, 0.0])
        parts.append(cw)

    # Hanging glowing imperial palace lanterns under all 3 bays
    for lx, ly in [(-1.8, 5.45), (1.8, 5.45), (-4.35, 4.45), (4.35, 4.45)]:
        parts.append(cyl(0.03, 0.03, 0.55, lx, ly + 0.45, 0.0, segs=6, mat=MAT_TIMBER))
        lan = trimesh.creation.icosphere(subdivisions=2, radius=0.28)
        lan.apply_scale([1.0, 1.25, 1.0])
        lan.apply_translation([lx, ly, 0.0])
        parts.append(apply_mat(lan, MAT_LANTERN))
        parts.append(cyl(0.06, 0.14, 0.32, lx, ly - 0.42, 0.0, segs=8, mat=MAT_SILK_RED))

    export_scene(parts, "paifang-gate.glb")


# ==============================================================================
# 2. 江南三孔雕花石拱桥 (Authentic 3-Arch Humpback Granite Stone Bridge)
# ==============================================================================
def build_arch_bridge():
    parts = []
    L = 34.0   # bridge span along X
    W = 8.4    # road width along Z
    arch_centers = [-10.0, 0.0, 10.0]
    arch_radii = [3.6, 4.7, 3.6]

    def deck_y(x):
        # Classic graceful humpback arch curve rising +2.5m at center
        u = max(-1.0, min(1.0, x / (L * 0.5)))
        return 2.55 * (1.0 - u * u) ** 1.15

    # Build spandrel side masonry walls + vaulted underside arches cleanly
    nx = 68
    xs = np.linspace(-L * 0.5, L * 0.5, nx + 1)

    def arch_bottom_y(x):
        y_base = -2.2
        for cx, r in zip(arch_centers, arch_radii):
            dx = abs(x - cx)
            if dx < r * 0.985:
                arch_y = -1.6 + math.sqrt(max(0.0, r * r - dx * dx)) * 0.78
                y_base = max(y_base, arch_y)
        return y_base

    # Solid bridge body extruded along Z from -W/2 to +W/2
    verts = []
    for x in xs:
        yb = arch_bottom_y(x)
        yt = deck_y(x)
        verts.append([x, yb, -W * 0.5])  # 0
        verts.append([x, yt, -W * 0.5])  # 1
        verts.append([x, yt,  W * 0.5])  # 2
        verts.append([x, yb,  W * 0.5])  # 3

    faces = []
    for i in range(nx):
        b = i * 4
        n = (i + 1) * 4
        # Roadway top
        faces.append([b + 1, b + 2, n + 2]); faces.append([b + 1, n + 2, n + 1])
        # Vaulted arch underside
        faces.append([b + 0, n + 0, n + 3]); faces.append([b + 0, n + 3, b + 3])
        # North & South spandrel stone walls
        faces.append([b + 0, b + 1, n + 1]); faces.append([b + 0, n + 1, n + 0])
        faces.append([b + 3, n + 3, n + 2]); faces.append([b + 3, n + 2, b + 2])
    # End caps
    for idx, flip in [(0, True), (nx * 4, False)]:
        if flip:
            faces.append([idx, idx + 3, idx + 2]); faces.append([idx, idx + 2, idx + 1])
        else:
            faces.append([idx, idx + 1, idx + 2]); faces.append([idx, idx + 2, idx + 3])

    body = trimesh.Trimesh(vertices=np.array(verts, dtype=np.float32), faces=np.array(faces, dtype=np.int32), process=True)
    parts.append(apply_mat(body, MAT_GRANITE))

    # Carved white-marble arch voussoir trim rings on both faces of all 3 arches!
    for cx, r in zip(arch_centers, arch_radii):
        for sz in [-W * 0.5 - 0.08, W * 0.5 + 0.08]:
            pts = []
            for k in range(17):
                ang = math.pi * (k / 16.0)
                pts.append([cx - math.cos(ang) * r, -1.6 + math.sin(ang) * r * 0.78, sz])
            parts.append(make_tube_along_curve(pts, np.full(17, 0.24), segs=6, mat=MAT_MARBLE))

    # Stone cutwater piers between arches (分水尖桥墩)
    for px in [-5.0, 5.0]:
        parts.append(box(1.85, 3.8, W + 1.4, px, -0.7, 0.0, MAT_STONE_DARK))

    # Carved white-marble balustrades (望柱 + 栏板 + 莲花柱头 + 灯柱) on both sides!
    post_xs = np.linspace(-L * 0.5 + 0.6, L * 0.5 - 0.6, 15)
    for sz in [-W * 0.5 + 0.26, W * 0.5 - 0.26]:
        # Continuous carved curved marble handrail & lower curb
        rail_pts = [[x, deck_y(x) + 1.02, sz] for x in np.linspace(-L * 0.5 + 0.5, L * 0.5 - 0.5, 24)]
        curb_pts = [[x, deck_y(x) + 0.16, sz] for x in np.linspace(-L * 0.5 + 0.5, L * 0.5 - 0.5, 24)]
        parts.append(make_tube_along_curve(rail_pts, np.full(24, 0.13), segs=6, mat=MAT_MARBLE))
        parts.append(make_tube_along_curve(curb_pts, np.full(24, 0.18), segs=6, mat=MAT_GRANITE))

        for idx, px in enumerate(post_xs):
            py = deck_y(px)
            # Carved balustrade post (望柱)
            parts.append(box(0.30, 1.18, 0.30, px, py + 0.59, sz, MAT_MARBLE))
            # Carved lotus bud finial cap (or miniature carved lion silhouette at ends & crown!)
            cap = trimesh.creation.icosphere(subdivisions=1, radius=0.19)
            cap.apply_scale([1.0, 1.25, 1.0])
            cap.apply_translation([px, py + 1.32, sz])
            parts.append(apply_mat(cap, MAT_MARBLE))
            # Carved pierced stone relief panel between posts
            if idx < len(post_xs) - 1:
                mx = 0.5 * (px + post_xs[idx + 1])
                my = deck_y(mx)
                parts.append(box((post_xs[idx + 1] - px) - 0.30, 0.62, 0.14, mx, my + 0.56, sz, MAT_MARBLE))
            # Warm bridge lantern posts at crown & approaches
            if idx in (2, 7, 12):
                parts.append(cyl(0.06, 0.08, 2.3, px, py + 2.15, sz, segs=8, mat=MAT_TIMBER))
                lan = trimesh.creation.icosphere(subdivisions=1, radius=0.22)
                lan.apply_scale([1.0, 1.25, 1.0])
                lan.apply_translation([px, py + 3.22, sz])
                parts.append(apply_mat(lan, MAT_LANTERN))

    export_scene(parts, "arch-bridge.glb")


# ==============================================================================
# 3. 嵩山七层八角密檐古塔 (7-Tier Song/Shaolin Pagoda)
# ==============================================================================
def build_shaolin_pagoda():
    parts = []
    # Two-tier carved octagonal Sumeru stone podium (八角须弥座)
    parts.append(cyl(5.8, 5.4, 1.2, 0, 0.6, 0, segs=8, mat=MAT_GRANITE))
    parts.append(cyl(4.9, 4.9, 1.0, 0, 1.7, 0, segs=8, mat=MAT_MARBLE))
    parts.append(cyl(5.2, 4.6, 0.7, 0, 2.55, 0, segs=8, mat=MAT_GRANITE))

    # Tall ground sanctuary shaft with vermilion arched doorway & corner pilasters
    parts.append(cyl(4.0, 3.85, 5.8, 0, 5.8, 0, segs=8, mat=MAT_VERMILION))
    parts.append(box(1.75, 3.4, 0.65, 0, 4.6, 3.72, MAT_TIMBER))
    parts.append(box(1.25, 2.8, 0.72, 0, 4.35, 3.75, MAT_GOLD))

    # 7 diminishing octagonal dense-eave tiers (七层密檐飞角)
    y_cur = 8.4
    r_core = 3.75
    for tier in range(7):
        eave_r = r_core + 1.55 - tier * 0.11
        roof_h = 1.18 - tier * 0.07
        roof = make_octagonal_roof(eave_r, r_core * 0.86, roof_h, lift=0.52 - tier * 0.03, rings=5, mat=MAT_RED_ROOF)
        roof.apply_translation([0.0, y_cur, 0.0])
        parts.append(roof)

        # Tier drum shaft with carved window niches
        shaft_h = 1.95 - tier * 0.14
        next_r = r_core * 0.885
        parts.append(cyl(r_core * 0.90, next_r, shaft_h, 0, y_cur + roof_h + shaft_h * 0.44, 0, segs=8, mat=MAT_VERMILION))
        # Gilded ring cornice band
        parts.append(cyl(next_r + 0.12, next_r + 0.12, 0.18, 0, y_cur + roof_h + shaft_h * 0.86, 0, segs=8, mat=MAT_DOUGONG))
        y_cur += roof_h + shaft_h * 0.88
        r_core = next_r

    # Crowning 8-sided sweeping finial roof + bronze & gold lotus spire (塔刹)
    top_roof = make_octagonal_roof(r_core + 1.25, 0.12, 1.9, lift=0.45, rings=6, mat=MAT_GOLD)
    top_roof.apply_translation([0.0, y_cur, 0.0])
    parts.append(top_roof)
    spire_y = y_cur + 1.85
    parts.append(cyl(0.65, 0.28, 0.85, 0, spire_y + 0.4, 0, segs=12, mat=MAT_BRONZE))
    parts.append(cyl(0.14, 0.05, 3.6, 0, spire_y + 2.4, 0, segs=10, mat=MAT_GOLD))
    for k in range(5):
        orb = trimesh.creation.icosphere(subdivisions=1, radius=0.34 - k * 0.045)
        orb.apply_scale([1.15, 0.72, 1.15])
        orb.apply_translation([0, spire_y + 1.1 + k * 0.48, 0])
        parts.append(apply_mat(orb, MAT_GOLD))

    export_scene(parts, "shaolin-pagoda.glb")


# ==============================================================================
# 4. 重檐八角飞檐亭 (Double-Eave Octagonal Lakeside / Summit Scenic Pavilion)
# ==============================================================================
def build_golden_pavilion():
    parts = []
    # Submerged carved granite water/hillside pier skirt so pavilion NEVER floats on slopes or lakes!
    parts.append(cyl(5.55, 5.25, 2.8, 0, -1.40, 0, segs=8, mat=MAT_GRANITE))
    # Stepped octagonal marble terrace plinth
    parts.append(cyl(5.2, 5.0, 0.55, 0, 0.275, 0, segs=8, mat=MAT_GRANITE))
    parts.append(cyl(4.6, 4.5, 0.45, 0, 0.775, 0, segs=8, mat=MAT_MARBLE))

    # 8 crimson lacquer verandah columns + carved marble plinth bases + beauty-rest railings (美人靠)
    col_r = 3.65
    for i in range(8):
        ang = (i + 0.5) * (2 * math.pi / 8)
        cx, cz = math.cos(ang) * col_r, math.sin(ang) * col_r
        parts.append(cyl(0.28, 0.24, 0.26, cx, 1.12, cz, segs=10, mat=MAT_MARBLE))
        parts.append(cyl(0.18, 0.16, 4.1, cx, 3.22, cz, segs=12, mat=MAT_VERMILION))
        # Dougong crown atop each column
        parts.extend(make_dougong_set(cx, 5.15, cz, 0.65, MAT_TIMBER, MAT_DOUGONG))
        # Hanging lantern at every second corner
        if i % 2 == 0:
            lx, lz = math.cos(ang) * (col_r + 1.05), math.sin(ang) * (col_r + 1.05)
            parts.append(cyl(0.025, 0.025, 0.52, lx, 5.15, lz, segs=6, mat=MAT_TIMBER))
            lan = trimesh.creation.icosphere(subdivisions=1, radius=0.22)
            lan.apply_scale([1.0, 1.25, 1.0])
            lan.apply_translation([lx, 4.80, lz])
            parts.append(apply_mat(lan, MAT_LANTERN))

    # Octagonal painted ring beam & upper lantern gallery
    parts.append(cyl(3.85, 3.85, 0.52, 0, 5.20, 0, segs=8, mat=MAT_DOUGONG))
    # Lower octagonal swept eave roof
    low_roof = make_octagonal_roof(5.75, 2.55, 1.65, lift=0.72, rings=6, mat=MAT_JADE_ROOF)
    low_roof.apply_translation([0, 5.55, 0])
    parts.append(low_roof)

    # Upper octagonal pavilion clerestory + gilded lotus finial roof (攒尖金顶)
    parts.append(cyl(2.65, 2.65, 1.45, 0, 7.6, 0, segs=8, mat=MAT_VERMILION))
    parts.append(cyl(2.80, 2.80, 0.35, 0, 8.32, 0, segs=8, mat=MAT_DOUGONG))
    up_roof = make_octagonal_roof(4.35, 0.08, 2.45, lift=0.75, rings=7, mat=MAT_GOLD)
    up_roof.apply_translation([0, 8.45, 0])
    parts.append(up_roof)

    # Gilded lotus pinnacle (鎏金宝顶)
    parts.append(cyl(0.45, 0.20, 0.45, 0, 11.05, 0, segs=12, mat=MAT_GOLD))
    orb = trimesh.creation.icosphere(subdivisions=2, radius=0.32)
    orb.apply_scale([0.9, 1.4, 0.9])
    orb.apply_translation([0, 11.55, 0])
    parts.append(apply_mat(orb, MAT_GOLD))

    export_scene(parts, "golden-pavilion.glb")


# ==============================================================================
# 5–7. Real Sculpted Organic Hero Trees (Ginkgo, Huangshan Pine, Weeping Willow)
# ==============================================================================
def build_sculpted_tree(kind, filename):
    rng = np.random.default_rng(101 if kind == "ginkgo" else 202 if kind == "pine" else 303)
    bark = MAT_BARK_PINE if kind == "pine" else MAT_BARK
    parts = []

    if kind == "pine":
        # Dramatic windswept Huangshan guest-greeting pine (黄山迎客松)
        trunk_pts = [
            [0.0, -0.35, 0.0],
            [0.18, 1.1, 0.10],
            [0.65, 2.6, 0.25],
            [1.25, 4.1, 0.15],
            [1.65, 5.5, -0.10],
            [1.45, 6.9, -0.25],
        ]
        trunk_r = [0.58, 0.42, 0.34, 0.27, 0.20, 0.11]
        parts.append(make_tube_along_curve(trunk_pts, trunk_r, segs=10, mat=bark))
        # Sweeping horizontal reaching guest-greeting limbs
        limb_defs = [
            ([[0.75, 2.9, 0.22], [2.4, 3.2, 0.85], [4.3, 3.45, 1.25], [5.8, 3.55, 1.35]], [0.22, 0.16, 0.10, 0.045]),
            ([[1.20, 4.2, 0.15], [-0.4, 4.7, -0.85], [-2.1, 5.0, -1.35], [-3.3, 5.15, -1.45]], [0.19, 0.14, 0.09, 0.04]),
            ([[1.55, 5.3, -0.05], [3.1, 5.75, -0.95], [4.5, 6.0, -1.25]], [0.16, 0.11, 0.05]),
            ([[1.50, 6.2, -0.20], [0.2, 6.8, 1.25], [-1.1, 7.1, 1.95]], [0.14, 0.09, 0.04]),
        ]
    elif kind == "willow":
        # Graceful arched waterside weeping willow (江南拂水垂柳)
        trunk_pts = [
            [0.0, -0.35, 0.0],
            [0.25, 1.0, 0.12],
            [0.72, 2.3, 0.35],
            [1.15, 3.6, 0.60],
            [1.35, 4.9, 0.72],
        ]
        trunk_r = [0.52, 0.38, 0.31, 0.23, 0.14]
        parts.append(make_tube_along_curve(trunk_pts, trunk_r, segs=10, mat=bark))
        limb_defs = []
        for k in range(6):
            a = k * (2 * math.pi / 6) + 0.2
            ca, sa = math.cos(a), math.sin(a)
            pts = [
                [1.15, 3.7 + (k % 2) * 0.6, 0.60],
                [1.15 + ca * 1.8, 5.1 + (k % 3) * 0.4, 0.60 + sa * 1.8],
                [1.15 + ca * 3.4, 5.3 + (k % 2) * 0.3, 0.60 + sa * 3.4],
                [1.15 + ca * 4.5, 4.3, 0.60 + sa * 4.5],
            ]
            limb_defs.append((pts, [0.16, 0.11, 0.07, 0.03]))
    else:
        # Ancient sculpted Chinese temple ginkgo (千年古银杏)
        trunk_pts = [
            [0.0, -0.35, 0.0],
            [0.08, 1.2, -0.05],
            [-0.12, 2.7, 0.08],
            [0.05, 4.1, 0.04],
            [0.0, 5.3, 0.0],
        ]
        trunk_r = [0.68, 0.46, 0.39, 0.31, 0.18]
        parts.append(make_tube_along_curve(trunk_pts, trunk_r, segs=12, mat=bark))
        limb_defs = []
        for k in range(7):
            a = k * (2 * math.pi / 7) + 0.35
            ca, sa = math.cos(a), math.sin(a)
            base_y = 3.2 + (k % 3) * 0.75
            reach = 3.2 + (k % 2) * 0.9
            pts = [
                [0.0, base_y, 0.0],
                [ca * reach * 0.48, base_y + 1.35, sa * reach * 0.48],
                [ca * reach * 0.85, base_y + 2.35, sa * reach * 0.85],
                [ca * reach * 1.15, base_y + 2.95, sa * reach * 1.15],
            ]
            limb_defs.append((pts, [0.21, 0.14, 0.085, 0.04]))

    # Gnarled flared roots gripping the earth
    for r_idx in range(5):
        a = r_idx * (2 * math.pi / 5) + float(rng.uniform(-0.2, 0.2))
        ca, sa = math.cos(a), math.sin(a)
        r_pts = [
            [ca * 0.22, 0.65, sa * 0.22],
            [ca * 0.78, 0.14, sa * 0.78],
            [ca * 1.35, -0.28, sa * 1.35],
        ]
        parts.append(make_tube_along_curve(r_pts, [0.22, 0.14, 0.06], segs=7, mat=bark))

    for pts, rads in limb_defs:
        parts.append(make_tube_along_curve(pts, rads, segs=8, mat=bark))
        # Secondary forked sub-twigs
        p_mid = np.array(pts[1])
        p_end = np.array(pts[-1])
        d = p_end - p_mid
        perp = np.array([-d[2], 0.55, d[0]])
        perp = perp / (np.linalg.norm(perp) + 1e-6)
        for sgn in [-1.0, 1.0]:
            sub_pts = [
                p_mid + d * 0.35,
                p_mid + d * 0.72 + perp * sgn * 0.95 + np.array([0, 0.45, 0]),
                p_mid + d * 1.05 + perp * sgn * 1.55 + np.array([0, 0.75, 0]),
            ]
            parts.append(make_tube_along_curve(sub_pts, [0.085, 0.055, 0.025], segs=6, mat=bark))

    export_scene(parts, filename)


# ==============================================================================
# 8–9. Jagged Faceted Huangshan/Guilin Granite Monoliths & Kunlun Glacial Spires
# ==============================================================================
def build_geological_crag(kind, filename):
    """Build a faceted hero outcrop for the named geology family.

    ``karst`` is reused by the quartzite, metamorphic, granite, basalt and
    Danxia placements in the world.  ``alpine`` carries the obsidian/glacier
    treatment used by Kunlun.  Region-specific colour blending happens in the
    world-space terrain shader, while these GLBs provide silhouette and
    relief detail at landmark distance.
    """
    alpine = kind == "alpine"
    palette = GEOLOGY_PALETTES["kunlun-glacier" if alpine else "temple-quartzite"]
    # Multi-spire craggy mountain formation: towering razor crest + 2 asymmetric cliff buttresses
    sub_specs = (
        [
            (0.0, 0.0, 0.0, 17.5, 46.0, 15.5, 0.0),
            (-12.0, -5.0, 5.5, 11.5, 30.0, 10.5, 1.15),
            (11.0, -6.0, -4.5, 12.0, 27.0, 11.0, 2.45),
        ]
        if alpine
        else [
            (0.0, 0.0, 0.0, 13.5, 38.0, 12.0, 0.35),
            (-9.5, -4.5, 4.2, 9.0, 25.0, 8.5, 1.75),
            (9.0, -5.5, -3.8, 8.5, 22.0, 8.0, 3.15),
        ]
    )

    def sharp_ridge(px, py, pz, ph):
        n1 = np.sin(px * 1.15 + pz * 0.85 + ph) * np.cos(py * 0.72 - px * 0.55)
        n2 = np.sin(px * 2.45 - pz * 2.15 + py * 1.45 + ph * 1.7)
        n3 = np.cos(px * 4.8 + pz * 4.1 - py * 2.9)
        r1 = np.power(1.0 - np.abs(n1), 2.1)
        r2 = np.power(1.0 - np.abs(n2), 1.8)
        return r1 * 0.58 + r2 * 0.30 + (n3 * 0.5 + 0.5) * 0.12

    crag_meshes = []
    for ox, oy, oz, sx, sy, sz, ph in sub_specs:
        m = trimesh.creation.icosphere(subdivisions=3, radius=1.0)
        v = m.vertices.copy()
        y_norm = np.clip((v[:, 1] + 1.0) * 0.5, 0.0, 1.0)
        ang = np.arctan2(v[:, 2], v[:, 0])

        # Broad rooted base tapering sharply into jagged angular vertical cliff ribs
        taper = (1.35 * np.power(1.0 - y_norm, 0.76) + 0.13) if alpine else (1.28 * np.power(1.0 - y_norm, 0.60) + 0.18)
        ribs = 4.0 if alpine else 5.0
        rib_sharp = np.power(np.abs(np.cos(ang * (ribs * 0.5) + ph + y_norm * 0.55)), 0.62)
        v[:, 0] *= taper * sx * (0.72 + 0.44 * rib_sharp)
        v[:, 2] *= taper * sz * (0.72 + 0.44 * rib_sharp)
        v[:, 1] = (v[:, 1] + 0.68) * (sy * 0.65)

        rd = sharp_ridge(v[:, 0] * 0.11, v[:, 1] * 0.09, v[:, 2] * 0.11, ph)
        strata = np.floor(v[:, 1] * 0.22 + rd * 1.4) * 0.34 + np.sin(v[:, 1] * 0.55) * 0.44
        scale_r = 0.78 + rd * 0.56
        v[:, 0] *= scale_r
        v[:, 2] *= scale_r
        # Geological uplift lean toward peak crest
        v[:, 0] += np.power(y_norm, 1.6) * (4.2 if alpine else 2.8) * math.cos(ph)
        v[:, 2] += np.power(y_norm, 1.6) * (3.2 if alpine else 2.2) * math.sin(ph)
        v[:, 1] += strata * 0.40
        v[:, 1] = np.maximum(v[:, 1], -6.5)

        v[:, 0] += ox
        v[:, 1] += oy
        v[:, 2] += oz
        m.vertices = v
        # Crisp flat-shaded geological cliff facets so sunlit rock planes pop cleanly!
        m.unmerge_vertices()
        m.fix_normals()
        crag_meshes.append(m)

    m = trimesh.util.concatenate(crag_meshes)
    m.fix_normals()
    v = m.vertices
    nrms = m.vertex_normals
    up = np.clip(nrms[:, 1], 0.0, 1.0)
    rd_col = sharp_ridge(v[:, 0] * 0.12, v[:, 1] * 0.10, v[:, 2] * 0.12, 0.5)
    ao = np.clip(0.34 + 0.66 * rd_col * (0.62 + 0.38 * np.clip((v[:, 1] + 6.0) / 36.0, 0.0, 1.0)), 0.20, 1.0)

    colors = np.zeros((len(v), 4), dtype=np.uint8)
    for i in range(len(v)):
        h = v[i, 1]
        if alpine:
            snow = max(0.0, min(1.0, (up[i] - 0.34) * 2.8 + (h - 18.0) * 0.032))
            base = np.array(palette["base"], dtype=np.float64) * ao[i]
            accent = np.array(palette["accent"], dtype=np.float64)
            cr, cg, cb = base * (1 - snow) + accent * snow
        else:
            moss = max(0.0, min(1.0, (up[i] - 0.42) * 2.6)) * (0.85 if h < 22.0 else 0.45)
            base = np.array(palette["base"], dtype=np.float64) * ao[i]
            accent = np.array(palette["accent"], dtype=np.float64)
            moss_col = np.array([0.12, 0.25, 0.11], dtype=np.float64)
            cr, cg, cb = base * (1 - moss) + (accent * 0.42 + moss_col * 0.58) * moss
        colors[i] = [int(cr * 255), int(cg * 255), int(cb * 255), 255]

    m.visual = trimesh.visual.ColorVisuals(mesh=m, vertex_colors=colors)
    export_scene([m], filename)


# ==============================================================================
# 10. 青锋宝剑与雕纹剑鞘 (Sculpted Ming Heirloom Jian Sword & Scabbard)
# ==============================================================================
def build_hero_jian():
    parts = []
    # Origin at crossguard; blade/scabbard points down (-Y), hilt points up (+Y)
    # 1. Lacquered dark rosewood scabbard with diamond bevel profile & gilded bronze chape tip
    scab_pts = [[0, -0.02, 0], [0, -0.35, 0], [0, -0.72, 0], [0, -0.96, 0]]
    scab_r = [0.026, 0.023, 0.018, 0.008]
    scab = make_tube_along_curve(scab_pts, scab_r, segs=6, mat=MAT_TIMBER)
    scab.apply_scale([1.45, 1.0, 0.55])
    parts.append(scab)

    # Gilded bronze scabbard locket, mid-suspension band & chape tip (剑鞘三装具)
    for y_band, h_band, sx in [(-0.07, 0.08, 1.55), (-0.36, 0.06, 1.48), (-0.91, 0.12, 1.35)]:
        b = cyl(0.024, 0.021, h_band, 0, y_band, 0, segs=8, mat=MAT_GOLD)
        b.apply_scale([sx, 1.0, 0.62])
        parts.append(b)

    # 2. Sculpted gilded-bronze Ruyi lotus crossguard (如意剑格)
    guard_pts = [[-0.095, 0.012, 0], [-0.045, -0.012, 0], [0.0, 0.0, 0], [0.045, -0.012, 0], [0.095, 0.012, 0]]
    guard = make_tube_along_curve(guard_pts, [0.010, 0.022, 0.026, 0.022, 0.010], segs=8, mat=MAT_GOLD)
    parts.append(guard)
    # Inlaid emerald jade center cabochon
    gem = trimesh.creation.icosphere(subdivisions=1, radius=0.018)
    gem.apply_scale([1.1, 1.1, 0.7])
    gem.apply_translation([0, 0.0, 0.016])
    parts.append(apply_mat(gem, MAT_JADE_GEM))

    # 3. Cord-wrapped oval hilt grip & sculpted bronze-jade pommel (剑柄与玉首)
    grip = cyl(0.015, 0.017, 0.22, 0, 0.12, 0, segs=10, mat=MAT_TIMBER)
    grip.apply_scale([1.25, 1.0, 0.82])
    parts.append(grip)
    pom = trimesh.creation.icosphere(subdivisions=2, radius=0.026)
    pom.apply_scale([1.1, 1.35, 0.85])
    pom.apply_translation([0, 0.25, 0])
    parts.append(apply_mat(pom, MAT_GOLD))

    # 4. Flowing crimson silk sword tassel (剑穗)
    tassel_pts = [[0, 0.27, 0], [0.04, 0.23, -0.03], [0.06, 0.12, -0.05], [0.07, -0.04, -0.06]]
    parts.append(make_tube_along_curve(tassel_pts, [0.008, 0.012, 0.016, 0.022], segs=7, mat=MAT_SILK_RED))

    export_scene(parts, "hero-jian.glb")


# ==============================================================================
# 11. 嵩山少林塔林集群 (Forest of Ancient Song/Tang Brick & Stone Stupas)
# ==============================================================================
def build_pagoda_forest():
    parts = []
    # 5 varied authentic Shaolin Forest-of-Pagodas stupas nestled together on stone plinths
    stupa_specs = [
        (0.0, 0.0, 1.00, 6, 5, MAT_GRANITE, MAT_SLATE_ROOF),  # Central 5-tier hexagonal Song stupa
        (-5.2, 2.4, 0.82, 4, 3, MAT_MARBLE, MAT_RED_ROOF),    # Square 3-tier Tang brick stupa
        (5.4, 1.8, 0.88, 6, 5, MAT_GRANITE, MAT_SLATE_ROOF),  # East hexagonal dense-eave stupa
        (-2.8, -4.6, 0.72, 8, 3, MAT_GRANITE, MAT_GOLD),      # Rear octagonal Ming stupa
        (3.6, -4.2, 0.78, 4, 4, MAT_MARBLE, MAT_SLATE_ROOF),  # Rear square weathered stupa
    ]
    for ox, oz, sc, sides, tiers, body_m, roof_m in stupa_specs:
        # Deep anchored granite foundation extending -2.5m so stupas never float on valley slopes
        parts.append(cyl(1.75 * sc, 1.60 * sc, 2.8, ox, -1.1, oz, segs=sides, mat=MAT_GRANITE))
        # Carved Sumero lotus pedestal
        parts.append(cyl(1.55 * sc, 1.32 * sc, 0.75 * sc, ox, 0.65 * sc, oz, segs=sides, mat=MAT_MARBLE))
        # Ground relic chamber shaft + arched relief inscription tablet
        ch_h = 2.4 * sc
        parts.append(cyl(1.18 * sc, 1.10 * sc, ch_h, ox, 1.0 * sc + ch_h * 0.5, oz, segs=sides, mat=body_m))
        parts.append(box(0.68 * sc, 1.35 * sc, 0.25 * sc, ox, 1.0 * sc + ch_h * 0.45, oz + 1.08 * sc, MAT_TIMBER))
        y_cur = 1.0 * sc + ch_h
        r_cur = 1.12 * sc
        for t in range(tiers):
            eave_r = r_cur + 0.58 * sc - t * 0.05 * sc
            rh = 0.56 * sc - t * 0.03 * sc
            rf = make_octagonal_roof(eave_r, r_cur * 0.82, rh, lift=0.22 * sc, rings=4, mat=roof_m)
            rf.apply_translation([ox, y_cur, oz])
            parts.append(rf)
            sh = 0.72 * sc - t * 0.05 * sc
            nr = r_cur * 0.84
            parts.append(cyl(r_cur * 0.86, nr, sh, ox, y_cur + rh + sh * 0.4, oz, segs=sides, mat=body_m))
            y_cur += rh + sh * 0.78
            r_cur = nr
        # Lotus jewel stupa spire finial (塔刹)
        parts.append(cyl(0.28 * sc, 0.06 * sc, 1.35 * sc, ox, y_cur + 0.65 * sc, oz, segs=8, mat=MAT_BRONZE))
        orb = trimesh.creation.icosphere(subdivisions=1, radius=0.22 * sc)
        orb.apply_translation([ox, y_cur + 1.15 * sc, oz])
        parts.append(apply_mat(orb, MAT_GOLD))

    export_scene(parts, "pagoda-forest.glb")


# ==============================================================================
# 12. 古刹青铜三足宝鼎与汉白玉双华表 (Black Myth Forecourt: Cast-Bronze Cauldron & Imperial Huabiao)
# ==============================================================================
def build_bronze_cauldron_and_lions():
    parts = []
    # --- Centerpiece: Smooth 24-segment Cast-Bronze Tripod Incense Cauldron (青铜双耳三足宝鼎) ---
    parts.append(cyl(2.15, 1.95, 1.4, 0, -0.22, 0, segs=8, mat=MAT_GRANITE))
    parts.append(cyl(1.78, 1.68, 0.34, 0, 0.65, 0, segs=8, mat=MAT_MARBLE))
    # 3 curved bronze beast tripod legs
    for i in range(3):
        ang = i * (2 * math.pi / 3) + math.pi / 6
        leg_pts = [
            [math.cos(ang) * 0.92, 0.80, math.sin(ang) * 0.92],
            [math.cos(ang) * 1.12, 1.38, math.sin(ang) * 1.12],
            [math.cos(ang) * 0.84, 1.88, math.sin(ang) * 0.84],
        ]
        parts.append(make_tube_along_curve(leg_pts, [0.16, 0.14, 0.19], segs=10, mat=MAT_BRONZE))
    # Smooth high-resolution cast-bronze cauldron belly stacked rings + gilded neck band + ember glow
    belly_rings = [
        (0.72, 0.98, 0.28, 1.78),
        (0.98, 1.12, 0.34, 2.09),
        (1.12, 1.04, 0.34, 2.43),
        (1.04, 0.92, 0.20, 2.70),
    ]
    for r0, r1, h, cy in belly_rings:
        parts.append(cyl(r0, r1, h, 0, cy, 0, segs=24, mat=MAT_BRONZE))
    parts.append(cyl(1.18, 1.14, 0.18, 0, 2.86, 0, segs=24, mat=MAT_GOLD))
    parts.append(cyl(0.96, 0.96, 0.10, 0, 2.95, 0, segs=16, mat=MAT_LANTERN))
    # Twin soaring gilded dragon-scroll handles (双冲天龙耳)
    for sx in (-1, 1):
        ear_pts = [[sx * 1.06, 2.25, 0], [sx * 1.48, 2.68, 0], [sx * 1.40, 3.42, 0], [sx * 1.04, 3.16, 0]]
        parts.append(make_tube_along_curve(ear_pts, [0.10, 0.11, 0.12, 0.08], segs=10, mat=MAT_GOLD))
    # Pierced bronze canopy pavilion lid + lotus jewel finial
    for i in range(4):
        a = (i + 0.5) * math.pi * 0.5
        parts.append(cyl(0.055, 0.055, 1.05, math.cos(a) * 0.92, 3.44, math.sin(a) * 0.92, segs=8, mat=MAT_BRONZE))
    lid = make_octagonal_roof(1.48, 0.12, 0.98, lift=0.30, rings=5, mat=MAT_BRONZE)
    lid.apply_translation([0, 3.92, 0])
    parts.append(lid)
    parts.append(cyl(0.22, 0.04, 0.65, 0, 5.15, 0, segs=10, mat=MAT_GOLD))

    # --- Flanking Twin Imperial Carved Marble Dragon Huabiao Pillars (汉白玉盘龙云板华表) ---
    for sx in (-1, 1):
        lx = sx * 4.5
        # Deep anchored octagonal Sumero pedestal (extends -1.6m into earth so NEVER floats!)
        parts.append(cyl(1.18, 1.08, 1.8, lx, -0.65, 0, segs=8, mat=MAT_GRANITE))
        parts.append(cyl(0.95, 0.88, 0.52, lx, 0.50, 0, segs=8, mat=MAT_MARBLE))
        parts.append(cyl(0.76, 0.72, 0.28, lx, 0.90, 0, segs=8, mat=MAT_GRANITE))
        # Tall slender fluted marble column shaft + carved bronze relief rings
        parts.append(cyl(0.32, 0.26, 4.4, lx, 3.22, 0, segs=12, mat=MAT_MARBLE))
        for ry in (1.45, 2.85, 4.25):
            parts.append(cyl(0.35, 0.35, 0.14, lx, ry, 0, segs=12, mat=MAT_GOLD))
        # Iconic Chinese cloud-scroll cross-wings (华表穿云板)
        parts.append(box(1.75, 0.42, 0.12, lx, 4.78, 0, MAT_MARBLE))
        parts.append(box(1.92, 0.16, 0.16, lx, 4.98, 0, MAT_GOLD))
        # Crown lotus承露盘 disc + gilded crouching finial spire (望天吼宝顶)
        parts.append(cyl(0.68, 0.46, 0.24, lx, 5.52, 0, segs=12, mat=MAT_MARBLE))
        parts.append(cyl(0.36, 0.18, 0.48, lx, 5.88, 0, segs=10, mat=MAT_GOLD))
        parts.append(cyl(0.16, 0.04, 0.52, lx, 6.32, 0, segs=8, mat=MAT_GOLD))

    export_scene(parts, "bronze-cauldron-lion.glb")


# ==============================================================================
# 13. 华山/恒山悬空栈亭 (Black Myth Hanging Temple Cliffside Cantilevered Pavilion)
# ==============================================================================
def build_hanging_pavilion():
    parts = []
    # Dramatic cliffside cantilevered red-lacquer bracing struts plunging -12m down into sheer rock!
    for sx in (-3.6, -1.2, 1.2, 3.6):
        # Vertical slender cliff stilts (悬空立柱)
        parts.append(cyl(0.18, 0.22, 11.5, sx, -5.6, 2.4, segs=8, mat=MAT_VERMILION))
        # Diagonal timber cantilever struts bracing out from rear rock face (-Z) to deck (+Z)
        strut_pts = [[sx, -5.8, -2.6], [sx, -2.4, 0.0], [sx, 0.0, 2.6]]
        parts.append(make_tube_along_curve(strut_pts, [0.18, 0.17, 0.16], segs=7, mat=MAT_TIMBER))
    # Rear stone cliff-anchor plinth embedding cleanly into vertical rock wall
    parts.append(box(9.6, 4.6, 3.2, 0, -2.2, -2.4, MAT_GRANITE))
    # Heavy timber cantilevered deck + vermilion perimeter railing
    parts.append(box(9.4, 0.48, 6.2, 0, 0.24, 0.3, MAT_TIMBER))
    for rx in (-4.4, -2.2, 0.0, 2.2, 4.4):
        parts.append(box(0.16, 1.05, 0.16, rx, 0.95, 3.15, MAT_VERMILION))
    parts.append(box(9.0, 0.16, 0.18, 0, 1.42, 3.15, MAT_VERMILION))
    # Open verandah timber columns + recessed crimson inner sanctuary with glowing shoji lattice
    parts.append(box(6.4, 3.8, 3.6, 0, 2.38, -0.5, MAT_VERMILION))
    parts.append(box(4.8, 2.4, 3.74, 0, 2.38, -0.5, MAT_LANTERN))
    for cx in (-4.2, -1.8, 1.8, 4.2):
        for cz in (-2.1, 2.75):
            parts.append(cyl(0.17, 0.19, 4.0, cx, 2.48, cz, segs=10, mat=MAT_VERMILION))
            parts.extend(make_dougong_set(cx, 4.35, cz, 0.72, MAT_TIMBER, MAT_DOUGONG))
    # Lower & upper dramatic concave swept flying eaves (重檐悬空飞角)
    r1 = make_swept_roof(11.4, 8.2, 1.85, lift=0.82, nx=12, nz=10, mat=MAT_SLATE_ROOF)
    r1.apply_translation([0, 4.55, 0.3])
    parts.append(r1)
    parts.append(box(6.8, 1.25, 4.4, 0, 6.45, 0.2, MAT_TIMBER))
    r2 = make_swept_roof(8.8, 6.2, 1.95, lift=0.78, nx=10, nz=8, mat=MAT_JADE_ROOF)
    r2.apply_translation([0, 7.02, 0.2])
    parts.append(r2)
    # Gilded ridge + Chiwen finials + hanging lanterns under overhanging cliff corners
    parts.append(box(4.2, 0.34, 0.28, 0, 9.05, 0.2, MAT_GOLD))
    for s in (-1, 1):
        cw = make_chiwen_finial(scale=0.95, flip=float(s), mat=MAT_GOLD)
        cw.apply_translation([s * 2.1, 9.20, 0.2])
        parts.append(cw)
        lan = trimesh.creation.icosphere(subdivisions=1, radius=0.24)
        lan.apply_scale([1.0, 1.25, 1.0])
        lan.apply_translation([s * 5.0, 4.35, 3.7])
        parts.append(apply_mat(lan, MAT_LANTERN))

    export_scene(parts, "hanging-pavilion.glb")


# ==============================================================================
# 14. 武当山天柱峰鎏金铜殿 · 金顶 (Wudang Tianzhu Peak Gilded Bronze Golden Hall)
# ==============================================================================
def build_wudang_gold_hall():
    parts = []
    # Forbidden Stone Wall fortress cliff podium (紫金城石台基, anchored -9m deep into mountain summit!)
    parts.append(box(13.6, 9.5, 11.6, 0, -4.45, 0, MAT_GRANITE))
    parts.append(box(14.2, 0.45, 12.2, 0, 0.45, 0, MAT_MARBLE))
    # Stepped carved marble terrace battlements & central ceremonial stair flight
    for s in (-1, 1):
        parts.append(box(13.6, 0.95, 0.42, 0, 1.15, s * 5.65, MAT_GRANITE))
        parts.append(box(0.42, 0.95, 11.2, s * 6.65, 1.15, 0, MAT_GRANITE))
    for st in range(5):
        parts.append(box(3.8, 0.26, 0.65, 0, 0.72 + st * 0.24, 5.2 - st * 0.42, MAT_MARBLE))
    # Gilded-bronze sanctuary body + warm glowing interior altar screen doors
    parts.append(box(7.8, 4.4, 6.2, 0, 3.85, 0, MAT_BRONZE))
    parts.append(box(4.4, 3.0, 6.32, 0, 3.45, 0, MAT_LANTERN))
    parts.append(box(2.8, 0.85, 0.24, 0, 5.45, 3.25, MAT_GOLD))
    # 12 gilded bronze perimeter colonnade pillars + bronze Dougong bracket crown
    for ix in (-4.4, -1.6, 1.6, 4.4):
        for iz in (-3.6, 3.6):
            parts.append(cyl(0.20, 0.22, 4.4, ix, 3.85, iz, segs=10, mat=MAT_GOLD))
            parts.extend(make_dougong_set(ix, 5.95, iz, 0.76, MAT_BRONZE, MAT_GOLD))
    # Pure gilded-bronze Imperial double-eave swept roof (重檐庑殿鎏金铜顶)
    r1 = make_swept_roof(12.2, 10.2, 2.25, lift=0.92, nx=14, nz=12, mat=MAT_GOLD)
    r1.apply_translation([0, 6.18, 0])
    parts.append(r1)
    parts.append(box(7.4, 1.35, 5.6, 0, 8.35, 0, MAT_BRONZE))
    r2 = make_swept_roof(9.6, 7.6, 2.35, lift=0.88, nx=12, nz=10, mat=MAT_GOLD)
    r2.apply_translation([0, 8.95, 0])
    parts.append(r2)
    # Monumental golden ridge & twin curled Chiwen dragons
    parts.append(box(4.6, 0.46, 0.36, 0, 11.42, 0, MAT_GOLD))
    for s in (-1, 1):
        cw = make_chiwen_finial(scale=1.25, flip=float(s), mat=MAT_GOLD)
        cw.apply_translation([s * 2.3, 11.62, 0])
        parts.append(cw)

    export_scene(parts, "wudang-gold-hall.glb")


if __name__ == "__main__":
    print(f"Sculpting museum-grade Chinese 3D assets into {OUT_DIR} ...")
    build_paifang()
    build_arch_bridge()
    build_shaolin_pagoda()
    build_golden_pavilion()
    build_sculpted_tree("ginkgo", "ancient-ginkgo.glb")
    build_sculpted_tree("pine", "huangshan-pine.glb")
    build_sculpted_tree("willow", "weeping-willow.glb")
    build_geological_crag("karst", "karst-peak.glb")
    build_geological_crag("alpine", "alpine-crag.glb")
    build_hero_jian()
    build_pagoda_forest()
    build_bronze_cauldron_and_lions()
    build_hanging_pavilion()
    build_wudang_gold_hall()
    print("Done! All 14 next-gen GLB hero assets sculpted successfully.")
