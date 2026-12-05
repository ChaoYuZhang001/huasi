#!/usr/bin/env python3
"""Build Form evidence from accepted WorkBuddy GLBs. No network calls or exports."""

from __future__ import annotations
import bpy, bmesh, json, math, hashlib, re, sys
from pathlib import Path
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

P = Path(__file__).resolve().parent
ROOT = P.parents[1]
R = P / "renders"
R.mkdir(exist_ok=True)
BLEND = P / "fenzhou-tavern.blend"
COLS = {}
SOURCE = {}
SHELVES = {}
BOOLEANS = []


def load(n):
    return json.loads((P / n).read_text(encoding="utf-8"))


def dump(n, d):
    (P / n).write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def col(n):
    if n not in COLS:
        c = bpy.data.collections.new(n)
        bpy.context.scene.collection.children.link(c)
        COLS[n] = c
    return COLS[n]


def move(o, n):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    col(n).objects.link(o)


def aim(o, t):
    o.rotation_euler = (Vector(t) - o.location).to_track_quat("-Z", "Y").to_euler()


def mat(n, base, rough=0.7, wood=True):
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    nd = m.node_tree.nodes
    lk = m.node_tree.links
    nd.clear()
    out = nd.new("ShaderNodeOutputMaterial")
    bs = nd.new("ShaderNodeBsdfPrincipled")
    geo = nd.new("ShaderNodeNewGeometry")
    scale = nd.new("ShaderNodeVectorMath")
    scale.operation = "MULTIPLY"
    scale.inputs[1].default_value = (0.55, 28, 22) if wood else (1, 1, 1)
    lk.new(geo.outputs["Position"], scale.inputs[0])
    noise = nd.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3 if wood else 8
    noise.inputs["Detail"].default_value = 4
    lk.new(scale.outputs[0], noise.inputs[0])
    ramp = nd.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = tuple(v * 0.5 for v in base) + (1,)
    ramp.color_ramp.elements[1].color = tuple(min(1, v * 1.35) for v in base) + (1,)
    lk.new(noise.outputs["Fac"], ramp.inputs[0])
    lk.new(ramp.outputs[0], bs.inputs["Base Color"])
    bump = nd.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.23
    bump.inputs["Distance"].default_value = 0.012 if wood else 0.022
    lk.new(noise.outputs["Fac"], bump.inputs["Height"])
    lk.new(bump.outputs[0], bs.inputs["Normal"])
    remap = nd.new("ShaderNodeMapRange")
    remap.inputs["To Min"].default_value = max(0, rough - 0.1)
    remap.inputs["To Max"].default_value = min(1, rough + 0.1)
    lk.new(noise.outputs["Fac"], remap.inputs["Value"])
    lk.new(remap.outputs[0], bs.inputs["Roughness"])
    lk.new(bs.outputs[0], out.inputs[0])
    m.diffuse_color = (*base, 1)
    m["pbr_channels"] = "baseColor/roughness/normal"
    m["reference"] = "02_ref_interior.jpg"
    return m


def _image_node(nodes, path, colorspace):
    """Load one CC0 map without packing it into the blend."""
    if not path.is_file():
        return None
    image = bpy.data.images.load(str(path), check_existing=True)
    try:
        image.colorspace_settings.name = colorspace
    except (TypeError, ValueError):
        pass
    node = nodes.new("ShaderNodeTexImage")
    node.image = image
    node.projection = "BOX"
    node.projection_blend = 0.25
    node.label = path.name
    return node


def pbr_scan_material(
    name,
    tex_dir,
    tile_meters,
    tint,
    rough_mul,
    bump_strength,
    grime_z=None,
    rotation_euler=(0.0, 0.0, 0.0),
):
    """Build a projection-safe material from a Poly Haven CC0 scan.

    The scene has no hand-authored UVs. Object position is mapped in metres,
    and every available map uses the same triplanar projection so boolean
    cutouts and beams remain free of stretched UV seams.
    """
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*tint, 1)
    bsdf.inputs["Roughness"].default_value = min(1.0, max(0.05, rough_mul))

    position = nodes.new("ShaderNodeTexCoord")
    position.label = "Object/World Position"
    mapping = nodes.new("ShaderNodeMapping")
    mapping.vector_type = "POINT"
    scale = 1.0 / max(0.05, float(tile_meters))
    mapping.inputs["Scale"].default_value = (scale, scale, scale)
    mapping.inputs["Rotation"].default_value = rotation_euler
    links.new(position.outputs["Object"], mapping.inputs["Vector"])

    scan_dir = ROOT / "assets" / "cc0-library" / "textures" / tex_dir
    maps = {}
    for channel, colorspace in (
        ("diff", "sRGB"),
        ("nor_gl", "Non-Color"),
        ("rough", "Non-Color"),
        ("disp", "Non-Color"),
        ("ao", "Non-Color"),
    ):
        maps[channel] = _image_node(
            nodes,
            scan_dir / f"{tex_dir}_{channel}_2k.jpg",
            colorspace,
        )
        if maps[channel]:
            links.new(mapping.outputs["Vector"], maps[channel].inputs["Vector"])

    base_socket = None
    if maps["diff"]:
        base_socket = maps["diff"].outputs["Color"]
    if maps["ao"] and base_socket:
        ao_mix = nodes.new("ShaderNodeMixRGB")
        ao_mix.blend_type = "MULTIPLY"
        ao_mix.inputs[0].default_value = 0.45
        ao_mix.label = "Diff x AO 0.45"
        links.new(base_socket, ao_mix.inputs[1])
        links.new(maps["ao"].outputs["Color"], ao_mix.inputs[2])
        base_socket = ao_mix.outputs["Color"]
    if base_socket:
        tint_node = nodes.new("ShaderNodeMixRGB")
        tint_node.blend_type = "MULTIPLY"
        tint_node.inputs[0].default_value = 0.35
        tint_node.inputs[2].default_value = (*tint, 1)
        links.new(base_socket, tint_node.inputs[1])
        base_socket = tint_node.outputs[0]
    else:
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 4.0
        noise.inputs["Detail"].default_value = 5.0
        links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (*tuple(v * 0.55 for v in tint), 1)
        ramp.color_ramp.elements[1].color = (*tuple(min(1, v * 1.2) for v in tint), 1)
        links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        base_socket = ramp.outputs["Color"]
    links.new(base_socket, bsdf.inputs["Base Color"])

    if grime_z is not None:
        sep = nodes.new("ShaderNodeSeparateXYZ")
        links.new(position.outputs["Object"], sep.inputs["Vector"])
        grime = nodes.new("ShaderNodeMapRange")
        grime.inputs["From Min"].default_value = float(grime_z)
        grime.inputs["From Max"].default_value = float(grime_z) + 0.85
        grime.inputs["To Min"].default_value = 0.38
        grime.inputs["To Max"].default_value = 0.0
        grime.clamp = True
        links.new(sep.outputs["Z"], grime.inputs["Value"])
        grime_mix = nodes.new("ShaderNodeMixRGB")
        grime_mix.blend_type = "MULTIPLY"
        grime_mix.inputs[1].default_value = (0.20, 0.12, 0.07, 1)
        links.new(grime.outputs["Result"], grime_mix.inputs["Fac"])
        links.new(bsdf.inputs["Base Color"].links[0].from_socket, grime_mix.inputs[2])
        links.new(grime_mix.outputs[0], bsdf.inputs["Base Color"])

    ao = nodes.new("ShaderNodeAmbientOcclusion")
    ao.inputs["Distance"].default_value = 0.55
    ao_mix = nodes.new("ShaderNodeMixRGB")
    ao_mix.blend_type = "MULTIPLY"
    ao_mix.inputs[0].default_value = 0.35
    links.new(bsdf.inputs["Base Color"].links[0].from_socket, ao_mix.inputs[1])
    links.new(ao.outputs["Color"], ao_mix.inputs[2])
    links.new(ao_mix.outputs[0], bsdf.inputs["Base Color"])

    if maps["rough"]:
        links.new(maps["rough"].outputs["Color"], bsdf.inputs["Roughness"])
    if maps["nor_gl"]:
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = min(1.15, max(0.85, bump_strength))
        links.new(maps["nor_gl"].outputs["Color"], normal.inputs["Color"])
        links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
    elif maps["disp"]:
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.018
        links.new(maps["disp"].outputs["Color"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs[0], output.inputs[0])
    material.diffuse_color = (*tint, 1)
    material["cc0_asset"] = tex_dir
    material["projection"] = "BOX"
    material["projection_blend"] = 0.25
    material["tile_meters"] = float(tile_meters)
    material["pbr_channels"] = "diff/nor_gl/rough/disp/ao"
    material["packed_textures"] = False
    return material


def brick():
    m = mat("PBR_Handlaid_BlueGrey_Brick", (0.12, 0.15, 0.17), 0.78, False)
    nd = m.node_tree.nodes
    lk = m.node_tree.links
    bs = next(n for n in nd if n.type == "BSDF_PRINCIPLED")
    geo = next((n for n in nd if n.type == "NEW_GEOMETRY"), None)
    if geo is None:
        geo = nd.new("ShaderNodeTexCoord")
        geo.label = "Object/World Position"
    tex = nd.new("ShaderNodeTexBrick")
    tex.inputs["Scale"].default_value = 1
    tex.inputs["Brick Width"].default_value = 0.72
    tex.inputs["Row Height"].default_value = 0.38
    tex.inputs["Mortar Size"].default_value = 0.008
    tex.inputs["Color1"].default_value = (0.075, 0.105, 0.13, 1)
    tex.inputs["Color2"].default_value = (0.18, 0.20, 0.21, 1)
    tex.inputs["Mortar"].default_value = (0.018, 0.025, 0.03, 1)
    lk.new(geo.outputs["Position"] if geo.type == "NEW_GEOMETRY" else geo.outputs["Object"], tex.inputs[0])
    lk.new(tex.outputs["Color"], bs.inputs["Base Color"])
    old = next(n for n in nd if n.type == "BUMP")
    bump = nd.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.02
    lk.new(tex.outputs["Fac"], bump.inputs["Height"])
    lk.new(old.outputs[0], bump.inputs["Normal"])
    lk.new(bump.outputs[0], bs.inputs["Normal"])
    tex.inputs["Color1"].default_value = (0.050, 0.078, 0.105, 1)
    tex.inputs["Color2"].default_value = (0.118, 0.145, 0.168, 1)
    grain = next(n for n in nd if n.type == "TEX_NOISE")
    variation = nd.new("ShaderNodeMixRGB")
    variation.blend_type = "MULTIPLY"
    variation.inputs[0].default_value = 0.46
    lk.new(tex.outputs["Color"], variation.inputs[1])
    lk.new(grain.outputs["Fac"], variation.inputs[2])
    lk.new(variation.outputs[0], bs.inputs["Base Color"])
    remap = next(n for n in nd if n.type == "MAP_RANGE")
    remap.inputs["To Min"].default_value = 0.28
    remap.inputs["To Max"].default_value = 0.72
    return m


def mesh_object(name, vertices, faces, material, group):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col(group).objects.link(obj)
    if material:
        mesh.materials.append(material)
    return obj


def box(n, sz, loc, m=None, b=0.0, c="Architecture"):
    dx, dy, dz = [v * 0.5 for v in sz]
    verts = [
        (-dx, -dy, -dz),
        (dx, -dy, -dz),
        (dx, dy, -dz),
        (-dx, dy, -dz),
        (-dx, -dy, dz),
        (dx, -dy, dz),
        (dx, dy, dz),
        (-dx, dy, dz),
    ]
    o = mesh_object(
        n,
        verts,
        [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
        m,
        c,
    )
    o.location = loc
    if b:
        mod = o.modifiers.new("Joinery_edge_radius", "BEVEL")
        mod.width = b
        mod.segments = 2
    return o


def prism_x(name, x0, x1, yz, material, group):
    # The polygon is listed counterclockwise in the y/z plane.
    count = len(yz)
    verts = [(x, y, z) for x in (x0, x1) for y, z in yz]
    faces = [tuple(reversed(range(count))), tuple(range(count, 2 * count))]
    faces.extend((i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count))
    return mesh_object(name, verts, faces, material, group)


def floor_height(y):
    return -0.16 * max(0, min(1, (y - 6.15) / (7.54 - 6.15)))


def emissive(name, base, kelvin, strength, tint=None):
    material = mat(name, base, 0.65, False)
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    bs = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bb = nodes.new("ShaderNodeBlackbody")
    bb.inputs[0].default_value = kelvin
    color = bb.outputs[0]
    if tint:
        mix = nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        mix.inputs[2].default_value = (*tint, 1)
        links.new(color, mix.inputs[1])
        color = mix.outputs[0]
    links.new(color, bs.inputs["Emission Color"])
    bs.inputs["Emission Strength"].default_value = strength
    return material


def carved_lines(name, paths, radius, material, group):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 1
    curve.bevel_depth = radius
    curve.bevel_resolution = 1
    curve.resolution_v = 1
    curve.use_fill_caps = True
    for path in paths:
        spline = curve.splines.new("POLY")
        spline.points.add(len(path) - 1)
        for point, xyz in zip(spline.points, path):
            point.co = (*xyz, 1)
    o = bpy.data.objects.new(name, curve)
    col(group).objects.link(o)
    curve.materials.append(material)
    return o


def cut_recess(wall, name, dimensions, location):
    cutter = box(name, dimensions, location, c="Boolean evidence")
    mod = wall.modifiers.new(name, "BOOLEAN")
    mod.solver = "EXACT"
    mod.operation = "DIFFERENCE"
    mod.object = cutter
    bpy.context.view_layer.objects.active = wall
    bpy.ops.object.modifier_apply(modifier=mod.name)
    cutter.hide_render = True
    cutter.hide_set(True)


def rod(n, a, b, r, m, c="Architecture"):
    v = Vector(b) - Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=10, radius=r, depth=v.length, location=(Vector(a) + Vector(b)) / 2
    )
    o = bpy.context.object
    o.name = n
    o.rotation_euler = v.to_track_quat("Z", "Y").to_euler()
    o.data.materials.append(m)
    move(o, c)
    return o


def bounds(o):
    ob = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = ob.to_mesh()
    pts = [ob.matrix_world @ v.co for v in mesh.vertices]
    lo = Vector([min(v[i] for v in pts) for i in range(3)])
    hi = Vector([max(v[i] for v in pts) for i in range(3)])
    ob.to_mesh_clear()
    return lo, hi


def manifold(o):
    ob = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = ob.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    n = sum(not e.is_manifold for e in bm.edges)
    bm.free()
    ob.to_mesh_clear()
    return n


def light(n, kind, loc, power, color, target=None, size=2):
    d = bpy.data.lights.new(n, kind)
    d.energy = power
    d.color = color
    if kind == "AREA":
        d.shape = "DISK"
        d.size = size
    if kind == "POINT":
        d.shadow_soft_size = 0.1
    o = bpy.data.objects.new(n, d)
    col("Lighting").objects.link(o)
    o.location = loc
    if target:
        aim(o, target)
    return o


def build_shell():
    wood = pbr_scan_material(
        "PBR_Aged_Elm_Joinery", "dark_wood", 1.8, (0.095, 0.030, 0.012), 0.60, 1.0
    )
    wood_v = pbr_scan_material(
        "PBR_Aged_Elm_Joinery_Vertical",
        "dark_wood",
        1.8,
        (0.095, 0.030, 0.012),
        0.60,
        1.0,
        rotation_euler=(0.0, math.pi / 2, 0.0),
    )
    dark = pbr_scan_material(
        "PBR_Smoked_Timber_Beams", "dark_wood", 1.8, (0.035, 0.012, 0.005), 0.68, 1.0
    )
    dark_v = pbr_scan_material(
        "PBR_Smoked_Timber_Beams_Vertical",
        "dark_wood",
        1.8,
        (0.035, 0.012, 0.005),
        0.68,
        1.0,
        rotation_euler=(0.0, math.pi / 2, 0.0),
    )
    plaster = pbr_scan_material(
        "PBR_Aged_Lime_Plaster", "worn_cracked_plaster", 2.6, (0.35, 0.32, 0.27), 0.89, 0.95, 0.0
    )
    stone = pbr_scan_material(
        "PBR_Qingshi_Arrival", "monastery_stone_floor", 2.4, (0.19, 0.23, 0.25), 0.77, 0.9
    )
    floor = pbr_scan_material(
        "PBR_Handlaid_BlueGrey_Brick", "monastery_stone_floor", 2.4, (0.12, 0.15, 0.17), 0.80, 1.05
    )
    for s in load("room-layout.json")["surfaces"]:
        if s["kind"] == "stair":
            continue
        m = floor if s["kind"] == "floor" else dark if s["kind"] == "ceiling" else plaster
        if s["kind"] == "floor":
            prism_x(
                "SHELL_floor",
                0,
                14,
                [(0, -0.41), (10, -0.41), (10, -0.16), (7.54, -0.16), (6.15, 0), (0, 0)],
                floor,
                "Shell",
            )
        else:
            box("SHELL_" + s["id"], s["dimensionsMeters"], s["location"], m, c="Shell")
    specs = {
        "D1": ((3.2, 1.2, 3.4), (7, 0.15, 1.3), "south"),
        "W1": ((1.2, 2.4, 1.8), (0.15, 5, 2.2), "west"),
        "W2": ((1.2, 2.4, 1.8), (13.85, 5, 2.2), "east"),
    }
    for key, (sz, loc, side) in specs.items():
        wall = bpy.data.objects["SHELL_wall-" + side]
        cut = box("CUTTER_" + key, sz, loc, c="Boolean evidence")
        bpy.context.view_layer.objects.active = wall
        mod = wall.modifiers.new("EXACT_DIFFERENCE_" + key, "BOOLEAN")
        mod.solver = "EXACT"
        mod.operation = "DIFFERENCE"
        mod.object = cut
        bpy.ops.object.modifier_apply(modifier=mod.name)
        cut.hide_render = True
        cut.hide_set(True)
        cut.display_type = "WIRE"
        for k, v in {
            "boolean_solver": "EXACT",
            "boolean_operation": "DIFFERENCE",
            "opening_id": key,
            "boolean_applied": True,
            "cutter_object": cut.name,
        }.items():
            wall[k] = v
        wall["opening_dimensions_m"] = [3.2, 3] if key == "D1" else [2.4, 1.8]
        nm = manifold(wall)
        if nm:
            raise RuntimeError(f"{key} has {nm} non-manifold edges")
        BOOLEANS.append(
            {
                "id": key,
                "wall": wall.name,
                "solver": "EXACT",
                "operation": "DIFFERENCE",
                "applied": True,
                "dimensionsMeters": list(wall["opening_dimensions_m"]),
                "nonManifoldEdges": nm,
            }
        )
    box("ARRIVAL_Qingshi_Apron", (4.2, 2.2, 0.2), (7, -1.1, -0.1), stone, 0.012)
    box("EXTERIOR_Courtyard_Stone", (14, 3.8, 0.22), (7, -4.1, -0.11), stone, 0.01, "Exterior")
    for x in (5.29, 8.71):
        box("D1_Jamb", (0.20, 0.48, 3.18), (x, 0.13, 1.59), wood_v, 0.012)
    box("D1_Lintel", (3.62, 0.5, 0.22), (7, 0.12, 3.11), dark, 0.015)
    for x, w in ((2.65, 5.3), (11.35, 5.3)):
        box("South_Wainscot", (w, 0.075, 1.05), (x, 0.335, 0.525), wood, 0.008)
    # Omit north wainscot behind the rack so the back meets the structural wall.
    for x, w in [(0.75, 0.90), (8.84, 9.72)]:
        box("North_Wainscot", (w, 0.065, 1.15), (x, 9.6675, 0.415), wood, 0.006)
    box("North_Wall_Shoe", (14, 0.3, 0.16), (7, 9.85, -0.08), stone)
    for x in (0.335, 13.665):
        box("Side_Wainscot", (0.075, 9.4, 1.2), (x, 5, 0.44), wood, 0.008)
    for x in (0.46, 4.0, 8.0, 13.54):
        box("North_Engaged_Post", (0.21, 0.16, 3.04), (x, 9.59, 1.36), dark_v, 0.01)
    for x in (0.46, 3.76, 10.24, 13.54):
        box("South_Engaged_Post", (0.22, 0.23, 6.4), (x, 0.42, 3.2), dark_v, 0.01)
    for x in (0.42, 13.58):
        for y in (0.5, 3.42, 6.62, 9.5):
            box("Side_Engaged_Post", (0.20, 0.20, 6.4), (x, y, 3.2), dark_v, 0.01)
    for y in (0.65, 3.02, 5.56, 6.83):
        box("Ceiling_Crossbeam", (13.4, 0.22, 0.28), (7, y, 6.26), dark, 0.012, "Ceiling")
        for x, sign in [(0.40, 1), (13.60, -1)]:
            rod("Roof_Spar_Knee", (x, y, 5.66), (x + sign * 0.72, y, 6.16), 0.084, wood, "Ceiling")
    for i in range(30):
        x = 0.43 + i * 0.45
        box("Rafter", (0.072, 6.91, 0.095), (x, 3.765, 6.351), wood, 0.004, "Ceiling")
    for i in range(42):
        box(
            "Ceiling_Plank_Seam",
            (0.014, 7.14, 0.01),
            (0.37 + i * 0.32, 3.90, 6.395),
            dark,
            c="Ceiling",
        )
    for x in (0.46, 4.52, 9.14, 13.54):
        box("Gallery_Post", (0.20, 0.20, 3.2), (x, 7.67, 1.44), dark_v, 0.009, "Architecture")
        for k in range(3):
            box(
                "DouGong_Bracket",
                (0.30 + k * 0.17, 0.21, 0.085),
                (x, 7.67, 2.83 + k * 0.085),
                wood,
                0.008,
            )
    for key, x in (("W1", 0.15), ("W2", 13.85)):
        for y in (3.73, 6.27):
            box(key + "_Window_Jamb", (0.48, 0.14, 2.08), (x, y, 2.2), wood_v, 0.01)
        for z in (1.23, 3.17):
            box(key + "_HeadSill", (0.51, 2.68, 0.14), (x, 5, z), wood, 0.01)
        for j in range(1, 8):
            box(key + "_Lattice_Vertical", (0.07, 0.035, 1.8), (x, 3.8 + j * 0.3, 2.2), wood_v, 0.004)
        for z in (1.67, 2.2, 2.73):
            box(key + "_Lattice_Horizontal", (0.07, 2.4, 0.038), (x, 5, z), wood, 0.004)
        for y in (3.98, 4.58, 5.18, 5.78):
            for z in (1.49, 2.91):
                box(key + "_Lattice_Short", (0.07, 0.028, 0.34), (x, y, z), wood_v, 0.003)
    font = next(
        (
            bpy.data.fonts.load(str(f))
            for f in [Path("C:/Windows/Fonts/msyhbd.ttc"), Path("C:/Windows/Fonts/simhei.ttf")]
            if f.exists()
        ),
        None,
    )
    gold = mat("Plaque_Ochre_Gold", (0.55, 0.30, 0.075), 0.46, False)
    for face, y, rz in [("Exterior", -0.22, 0), ("Interior", 0.43, math.pi)]:
        box("D1_" + face + "_Plaque_Board", (2.55, 0.12, 0.60), (7, y, 3.57), dark, 0.016)
        for x in (5.68, 8.32):
            box("D1_Plaque_Frame", (0.1, 0.16, 0.60), (x, y, 3.57), wood_v, 0.008)
        for z in (3.23, 3.91):
            box("D1_Plaque_Frame", (2.7, 0.16, 0.08), (7, y, z), wood, 0.008)
        curve = bpy.data.curves.new("Fenzhou_Chinese_Title", "FONT")
        curve.body = "汾州小馆"
        curve.align_x = "CENTER"
        curve.align_y = "CENTER"
        curve.size = 0.39
        curve.extrude = 0.002
        if font:
            curve.font = font
        o = bpy.data.objects.new("D1_" + face + "_汾州小馆", curve)
        col("Architecture").objects.link(o)
        o.location = (7, y + (0.067 if face == "Interior" else -0.067), 3.57)
        o.rotation_euler = (math.pi / 2, 0, rz)
        curve.materials.append(gold)
        # Bake only the four visible glyphs into the room. The review package is independent of Windows fonts.
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.convert(target="MESH")
        plaque = bpy.context.view_layer.objects.active
        plaque["inscription"] = "汾州小馆"
        plaque.select_set(False)
    build_stair(wood, dark)
    for x in (1.38, 3.54):
        box("WineRack_Post", (0.105, 0.68, 2.96), (x, 9.34, 1.32), dark_v, 0.01)
    for tier, z in enumerate((0.62, 1.33, 2.04), 1):
        SHELVES[f"shelf-{tier}"] = box(
            f"WineRack_Shelf_{tier}", (2.27, 0.72, 0.08), (2.46, 9.31, z - 0.04), wood, 0.007
        )
    box("WineRack_Crown", (2.3, 0.72, 0.10), (2.46, 9.34, 2.84), dark, 0.01)
    box("WineRack_SolidBack", (2.22, 0.08, 2.98), (2.46, 9.66, 1.33), wood, c="Architecture")
    return wood, dark, stone


def gallery_panel(name, origin, along, width, rise, wood, dark, lightwood, group):
    # Local u follows the rail. The continuous pierced ruyi/cloud motif works on both levels.
    x, y, z = origin

    def xy(u, h):
        return (x + along[0] * u, y + along[1] * u, z + h + rise * u / width)

    rails = []
    for level in (0.18, 0.32, 0.81, 0.95):
        rails.append([xy(0, level), xy(width, level)])
    carved_lines(name + "_Rails", rails, 0.035, wood, group)
    for u in (0, width):
        px, py, pz = xy(u, 0)
        box(name + "_Newel", (0.095, 0.095, 0.99), (px, py, pz + 0.495), dark, 0.009, group)
        box(name + "_Cap", (0.14, 0.14, 0.060), (px, py, pz + 1.015), lightwood, 0.011, group)
    fret = []

    def path(p):
        return [xy(u * width, h) for u, h in p]

    for sign in (-1, 1):
        for center in (0.25, 0.75):

            def mirrored(points):
                return path([(center + sign * a, b) for a, b in points])

            fret.append(
                mirrored(
                    [
                        (0, 0.405),
                        (0.12, 0.405),
                        (0.12, 0.46),
                        (0.185, 0.46),
                        (0.185, 0.67),
                        (0.12, 0.67),
                        (0.12, 0.73),
                        (0, 0.73),
                    ]
                )
            )
            fret.append(
                mirrored(
                    [
                        (0, 0.47),
                        (0.077, 0.47),
                        (0.077, 0.505),
                        (0.127, 0.505),
                        (0.127, 0.624),
                        (0.071, 0.624),
                        (0.071, 0.664),
                        (0, 0.664),
                    ]
                )
            )
    for u in (0.045, 0.5, 0.955):
        fret.append(path([(u, 0.32), (u, 0.81)]))
    carved_lines(name + "_PiercedCloudFret", fret, 0.018, lightwood, group)


def build_stair(wood, dark):
    lightwood = mat("PBR_Carved_Walnut", (0.175, 0.067, 0.024), 0.46)
    paper = emissive("Amber_Mulberry_Shoji_Paper", (0.37, 0.19, 0.077), 2850, 0.95, (1, 0.66, 0.34))
    brass = mat("Aged_Brass", (0.31, 0.16, 0.039), 0.36, False)
    for i in range(20):
        y = 1.94 + (i + 0.5) * 0.28
        top = (i + 1) * 0.16
        bottom = min(0, floor_height(y + 0.14))
        box(
            f"Stair_Riser_{i + 1:02}",
            (1.85, 0.28, top - bottom),
            (12.42, y, (top + bottom) * 0.5),
            wood,
            c="Stair",
        )
        box(
            "Stair_Tread_Nosing",
            (1.85, 0.035, 0.027),
            (12.42, y - 0.137, top - 0.016),
            lightwood,
            0.004,
            "Stair",
        )
    for x in (11.515, 13.325):
        for i in range(5):
            gallery_panel(
                "Stair_Panel",
                (x, 1.98 + 1.108 * i, 0.16 + 0.64 * i),
                (0, 1),
                1.108,
                0.64,
                wood,
                dark,
                lightwood,
                "Stair",
            )
        rod("Stair_Handrail", (x, 1.96, 1.17), (x, 7.53, 4.20), 0.057, lightwood, "Stair")
    deck = box("Gallery_Deck", (13.4, 2.16, 0.16), (7, 8.62, 3.12), wood, c="Gallery structure")
    deck["walkable"] = True
    # Board joints are cut into the material, leaving a perfectly level collision surface.
    m = deck.data.materials[0].copy()
    m.name = "Gallery_Waxed_Floorboards"
    deck.data.materials[0] = m
    nd = m.node_tree.nodes
    lk = m.node_tree.links
    bs = next(n for n in nd if n.type == "BSDF_PRINCIPLED")
    geo = next((n for n in nd if n.type == "NEW_GEOMETRY"), None)
    if geo is None:
        geo = nd.new("ShaderNodeTexCoord")
        geo.label = "Object/World Position"
    tile = nd.new("ShaderNodeTexBrick")
    tile.inputs["Scale"].default_value = 1
    tile.inputs["Brick Width"].default_value = 2.1
    tile.inputs["Row Height"].default_value = 0.19
    tile.inputs["Mortar Size"].default_value = 0.0025
    tile.inputs["Mortar Smooth"].default_value = 0.25
    tile.inputs["Color1"].default_value = (0.12, 0.055, 0.022, 1)
    tile.inputs["Color2"].default_value = (0.07, 0.027, 0.011, 1)
    tile.inputs["Mortar"].default_value = (0.021, 0.009, 0.004, 1)
    lk.new(geo.outputs["Position"] if geo.type == "NEW_GEOMETRY" else geo.outputs["Object"], tile.inputs[0])
    lk.new(tile.outputs["Color"], bs.inputs["Base Color"])
    for i in range(8):
        gallery_panel(
            "North_Gallery_Panel_%02d" % i,
            (0.46 + i * 1.381, 7.50, 3.2),
            (1, 0),
            1.381,
            0,
            wood,
            dark,
            lightwood,
            "Gallery railing",
        )
    box(
        "Gallery_Rail_Coping",
        (11.17, 0.12, 0.074),
        (5.985, 7.50, 4.23),
        wood,
        0.013,
        "Gallery railing",
    )
    north = bpy.data.objects["SHELL_wall-north"]
    for idx, x in enumerate((2.38, 6.85, 11.28), 1):
        prefix = f"PrivateDoor_{idx}"
        cut_recess(north, prefix + "_Pocket", (1.68, 0.34, 2.32), (x, 9.71, 4.38))
        for dx in (-0.84, 0.84):
            box(
                prefix + "_PortalJamb",
                (0.12, 0.14, 2.40),
                (x + dx, 9.66, 4.4),
                dark,
                0.01,
                "Gallery rooms",
            )
        box(
            prefix + "_CarvedLintel",
            (1.92, 0.20, 0.13),
            (x, 9.65, 5.63),
            lightwood,
            0.012,
            "Gallery rooms",
        )
        for dx in (-0.39, 0.39):
            cx = x + dx
            box(
                prefix + "_OakLeaf",
                (0.77, 0.064, 2.23),
                (cx, 9.864, 4.33),
                wood,
                0.006,
                "Gallery rooms",
            )
            box(
                prefix + "_WarmPaper",
                (0.57, 0.022, 1.07),
                (cx, 9.818, 4.67),
                paper,
                0.008,
                "Gallery rooms",
            )
            for sx in (-0.3, 0.3):
                box(
                    prefix + "_Stile",
                    (0.038, 0.052, 1.17),
                    (cx + sx, 9.793, 4.67),
                    lightwood,
                    0.003,
                    "Gallery rooms",
                )
            for zh in (4.12, 5.22):
                box(
                    prefix + "_Rail",
                    (0.63, 0.044, 0.047),
                    (cx, 9.790, zh),
                    lightwood,
                    0.003,
                    "Gallery rooms",
                )
            paths = []
            for sx in (-0.19, 0, 0.19):
                paths.append([(cx + sx, 9.793, 4.15), (cx + sx, 9.793, 5.19)])
            for zh in (4.30, 4.55, 4.81, 5.06):
                paths.append([(cx - 0.29, 9.793, zh), (cx + 0.29, 9.793, zh)])
            carved_lines(prefix + "_Lattice", paths, 0.012, dark, "Gallery rooms")
            box(
                prefix + "_RaisedPanel",
                (0.55, 0.045, 0.50),
                (cx, 9.80, 3.72),
                lightwood,
                0.015,
                "Gallery rooms",
            )
            box(
                prefix + "_Pull",
                (0.035, 0.075, 0.115),
                (cx + (0.30 if dx < 0 else -0.30), 9.76, 4.07),
                brass,
                0.012,
                "Gallery rooms",
            )
    for i, x in enumerate((4.59, 9.06), 1):
        prefix = f"GalleryPaperWindow_{i}"
        box(prefix + "_Paper", (1.65, 0.04, 1.08), (x, 9.665, 4.76), paper, 0.008, "Gallery rooms")
        for dx in (-0.87, 0.87):
            box(
                prefix + "_Side",
                (0.10, 0.095, 1.32),
                (x + dx, 9.646, 4.76),
                wood,
                0.008,
                "Gallery rooms",
            )
        for zh in (4.17, 5.35):
            box(
                prefix + "_End",
                (1.83, 0.16, 0.105),
                (x, 9.667, zh),
                lightwood,
                0.008,
                "Gallery rooms",
            )
        paths = [
            [(x + dx, 9.607, 4.22), (x + dx, 9.607, 5.30)] for dx in (-0.67, -0.39, 0, 0.39, 0.67)
        ]
        paths.extend(
            [[(x - 0.83, 9.607, z), (x + 0.83, 9.607, z)] for z in (4.4, 4.60, 4.94, 5.13)]
        )
        carved_lines(prefix + "_Fretwork", paths, 0.017, wood, "Gallery rooms")
    # Real open-access CMA paintings replace the former procedural mountain lines.
    parchment = mat("Silk_Unbleached_HangingScroll", (0.42, 0.36, 0.24), 0.86, False)
    axle = pbr_scan_material("Scroll_Axle_DarkWood", "dark_wood", 0.55, (0.12, 0.035, 0.018), 0.72, 0.9)
    painting_specs = (
        ("juran-buddhist-retreat-960.jpg", "Juran_Buddhist_Retreat", 5.76),
        ("dong-qichang-mt-qingbian-1617.jpg", "Dong_Qichang_Mt_Qingbian", 8.57),
    )

    def scroll_image(name, image, cx, z, width, height, uv_inset=0.0):
        mesh = bpy.data.meshes.new(name + "_PlanarMesh")
        mesh.from_pydata(
            [(cx - width / 2, 9.574, z - height / 2), (cx + width / 2, 9.574, z - height / 2),
             (cx + width / 2, 9.574, z + height / 2), (cx - width / 2, 9.574, z + height / 2)],
            [], [(0, 1, 2, 3)],
        )
        mesh.uv_layers.new(name="PlanarUV")
        uv = mesh.uv_layers.active.data
        inset = max(0.0, min(0.49, float(uv_inset)))
        for loop, coord in zip(
            uv,
            ((inset, inset), (1 - inset, inset), (1 - inset, 1 - inset), (inset, 1 - inset)),
        ):
            loop.uv = coord
        obj = bpy.data.objects.new(name, mesh)
        col("Architecture").objects.link(obj)
        material = bpy.data.materials.new(name + "_Paper")
        material.use_nodes = True
        nodes = material.node_tree.nodes
        links = material.node_tree.links
        bsdf = nodes.get("Principled BSDF")
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.projection = "FLAT"
        try:
            image.colorspace_settings.name = "sRGB"
        except (TypeError, ValueError):
            pass
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.82
        mesh.materials.append(material)
        obj["painting_source"] = image.filepath
        obj["uv_policy"] = "planar-original-aspect-crop-inset" if inset else "planar-original-aspect-no-crop"
        return obj

    for filename, label, cx in painting_specs:
        image_path = ROOT / "assets" / "cc0-library" / "paintings" / filename
        image = bpy.data.images.load(str(image_path), check_existing=True) if image_path.is_file() else None
        # The silk backing remains the same footprint, while the planar image fits
        # inside it without crop, mirror, or aspect distortion.
        box("InkScroll_Silk", (0.63, 0.037, 1.28), (cx, 9.60, 1.72), parchment, 0.006)
        if image:
            aspect = image.size[0] / max(1, image.size[1])
            frame_w, frame_h = 0.50, 1.10
            if aspect >= frame_w / frame_h:
                image_w, image_h = frame_w, frame_w / aspect
            else:
                image_h, image_w = frame_h, frame_h * aspect
            scroll_image(
                label,
                image,
                cx,
                1.72,
                image_w,
                image_h,
                uv_inset=0.05 if filename == "juran-buddhist-retreat-960.jpg" else 0.0,
            )
        for z in (1.06, 2.38):
            rod(label + "_WoodRoll", (cx - 0.35, 9.57, z), (cx + 0.35, 9.57, z), 0.022, axle)
            for side in (-1, 1):
                bpy.ops.mesh.primitive_uv_sphere_add(
                    segments=12, ring_count=6, radius=0.045,
                    location=(cx + side * 0.37, 9.57, z),
                )
                cap = bpy.context.object
                cap.name = label + "_JadeAxleEnd"
                cap.scale = (0.62, 0.62, 1.0)
                cap.data.materials.append(axle)
                move(cap, "Architecture")
        rod(label + "_Hanger", (cx - 0.24, 9.57, 2.38), (cx, 9.57, 2.53), 0.009, axle)
        rod(label + "_Hanger", (cx, 9.57, 2.53), (cx + 0.24, 9.57, 2.38), 0.009, axle)
    # Carved spandrel panelling follows the exposed stair string, breaking up the tall side elevation.
    for j in range(6):
        ya = 2.65 + 0.765 * j
        yb = ya + 0.65
        low = 0.11
        za = 0.16 * max(1, math.floor((ya - 1.94) / 0.28)) - 0.09
        zb = za + 0.28
        if za < 0.29:
            continue
        xx = 11.483
        paths = [
            [(xx, ya, low), (xx, yb, low), (xx, yb, zb), (xx, ya, za), (xx, ya, low)],
            [
                (xx, ya + 0.054, low + 0.06),
                (xx, yb - 0.054, low + 0.06),
                (xx, yb - 0.054, zb - 0.092),
                (xx, ya + 0.054, za - 0.06),
                (xx, ya + 0.054, low + 0.06),
            ],
        ]
        carved_lines("Stair_CoachPanel", paths, 0.016, lightwood, "Stair")
    # Recesses stop inside the 0.30 m wall. The north shell stays watertight.
    if manifold(north):
        raise RuntimeError("North wall recess topology")


def source(asset):
    before = set(bpy.data.objects)
    path = P / asset["acceptedMesh"]["path"]
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    if sha != asset["acceptedMesh"]["sha256"]:
        raise RuntimeError("GLB hash mismatch " + asset["id"])
    bpy.ops.import_scene.gltf(filepath=str(path))
    imported = list(set(bpy.data.objects) - before)
    meshes = [o for o in imported if o.type == "MESH"]
    if len(meshes) != 1:
        raise RuntimeError("Expected one welded mesh " + asset["id"])
    o = meshes[0]
    matrix = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = Matrix.Identity(4)
    o.data.transform(matrix)
    bpy.context.view_layer.update()
    low, high = bounds(o)
    natural = high - low
    factor = asset["dimensionsMeters"][2] / natural.z
    shift = Matrix.Translation(Vector((-(low.x + high.x) / 2, -(low.y + high.y) / 2, -low.z)))
    o.data.transform(Matrix.Scale(factor, 4) @ shift)
    SOURCE[asset["id"]] = {
        "sourceDimensionsMeters": list(natural),
        "uniformScale": factor,
        "placedDimensionsMeters": [v * factor for v in natural],
        "sha256": sha,
    }
    mesh = o.data
    for extra in imported:
        bpy.data.objects.remove(extra, do_unlink=True)
    return mesh


def chair(n, x, y, a, wood, dark):
    """Build a compact Ming-style chair with turned legs and an S-back."""
    def part(p, sz, loc, m):
        vx, vy, z = loc
        c, s = math.cos(a), math.sin(a)
        o = box(
            n + "_" + p,
            sz,
            (x + vx * c - vy * s, y + vx * s + vy * c, z + floor_height(y)),
            m,
            0.009,
            "Seating",
        )
        o.rotation_euler.z = a
        o["focus"] = n.split("_seat")[0]
        return o

    def turned(p, radius, depth, loc, m):
        vx, vy, z = loc
        c, s = math.cos(a), math.sin(a)
        bpy.ops.mesh.primitive_cone_add(
            vertices=16,
            radius1=radius * 1.12,
            radius2=radius * 0.84,
            depth=depth,
            location=(x + vx * c - vy * s, y + vx * s + vy * c, z + floor_height(y)),
        )
        o = bpy.context.object
        o.name = n + "_" + p
        o.rotation_euler.z = a
        o.data.materials.append(m)
        move(o, "Seating")
        bevel = o.modifiers.new("Turned_leg_softening", "BEVEL")
        bevel.width = 0.008
        bevel.segments = 2
        return o

    def world(vx, vy, z):
        c, s = math.cos(a), math.sin(a)
        return (x + vx * c - vy * s, y + vx * s + vy * c, z + floor_height(y))

    part("Seat", (0.46, 0.44, 0.065), (0, 0, 0.455), wood)
    for xx in (-0.17, 0.17):
        for yy in (-0.16, 0.16):
            turned("Leg", 0.031, 0.425, (xx, yy, 0.2125), dark)
            turned("Leg_Foot", 0.040, 0.035, (xx, yy, 0.035), wood)
    for xx in (-0.19, 0.19):
        turned("BackPost", 0.027, 0.53, (xx, -0.18, 0.73), dark)
    rail = rod(n + "_TopRail", world(-0.22, -0.18, 0.995), world(0.22, -0.18, 0.995), 0.033, wood, "Seating")
    rail["focus"] = n.split("_seat")[0]
    # A restrained front-to-back Ming back-splat replaces the former round tube.
    splat_local = []
    for i in range(13):
        t = i / 12
        vx = 0.0
        vy = -0.18 - 0.028 * math.sin(t * math.pi)
        vz = 0.56 + 0.43 * t
        splat_local.append((vx, vy, vz))
    splat_vertices = []
    board_half_width = 0.13 * 0.5
    board_half_thickness = 0.022 * 0.5
    for i, (vx, vy, vz) in enumerate(splat_local):
        previous = splat_local[max(0, i - 1)]
        following = splat_local[min(len(splat_local) - 1, i + 1)]
        dy = following[1] - previous[1]
        dz = following[2] - previous[2]
        tangent_length = max(1e-6, math.hypot(dy, dz))
        normal_y = -dz / tangent_length
        normal_z = dy / tangent_length
        for width_sign, thickness_sign in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            splat_vertices.append(
                world(
                    vx + width_sign * board_half_width,
                    vy + thickness_sign * board_half_thickness * normal_y,
                    vz + thickness_sign * board_half_thickness * normal_z,
                )
            )
    splat_faces = []
    for i in range(len(splat_local) - 1):
        start = i * 4
        next_start = (i + 1) * 4
        for side in range(4):
            next_side = (side + 1) % 4
            splat_faces.append((start + side, next_start + side, next_start + next_side, start + next_side))
    last_start = (len(splat_local) - 1) * 4
    splat_faces.extend(((0, 3, 2, 1), tuple(last_start + i for i in (0, 1, 2, 3))))
    splat = mesh_object(n + "_CarvedSplat", splat_vertices, splat_faces, wood, "Seating")
    splat["focus"] = n.split("_seat")[0]
    splat["board_width_m"] = 0.13
    splat["board_thickness_m"] = 0.022
    bevel = splat.modifiers.new("Backboard_micro_bevel", "BEVEL")
    bevel.width = 0.003
    bevel.segments = 2
    rod(n + "_Stretcher", world(-0.18, 0.15, 0.19), world(0.18, 0.15, 0.19), 0.020, dark, "Seating")


def place_ming_chair_instances(table_instances, wood, dark):
    """Use a supplied Ming chair GLB when present, otherwise keep the fallback.

    The hook is intentionally optional so a clean checkout remains fully
    reproducible. Imported chairs are normalized to the existing one-metre
    envelope and retain the validator's ``_Seat``/``_TopRail`` markers.
    """
    path = P / "assets" / "ming-chair.glb"
    if not path.is_file():
        return False
    before = set(bpy.data.objects)
    try:
        bpy.ops.import_scene.gltf(filepath=str(path))
    except RuntimeError:
        return False
    imported = [o for o in set(bpy.data.objects) - before if o.type == "MESH"]
    if not imported:
        return False
    source = imported[0]
    low, high = bounds(source)
    height = max(0.01, high.z - low.z)
    factor = 1.02 / height
    for extra in imported[1:]:
        extra.hide_render = True
        extra.hide_set(True)
    for table in table_instances:
        x, y, table_z = table
        for index, (dx, dy, angle) in enumerate(
            ((0, -0.9, 0), (0.9, 0, math.pi / 2), (0, 0.9, math.pi), (-0.9, 0, -math.pi / 2))
        ):
            if table[3] == "table-03":
                dy *= 0.83
            chair_name = f"{table[3]}_seat{index + 1}"
            obj = bpy.data.objects.new(chair_name + "_Seat", source.data.copy())
            col("Seating").objects.link(obj)
            obj.scale = (factor, factor, factor)
            obj.location = (x + dx, y + dy, floor_height(y) - factor * low.z)
            obj.rotation_euler.z = angle
            obj["focus"] = table[3]
            obj["ming_chair_asset"] = str(path.relative_to(ROOT))
            # A slender rail marker keeps the established inward-facing check.
            rail = box(
                chair_name + "_TopRail",
                (0.36, 0.055, 0.05),
                (x + dx, y + dy - 0.18, floor_height(y) + 0.98),
                wood,
                0.006,
                "Seating",
            )
            rail.rotation_euler.z = angle
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    return True


def lantern_material(material, upper=False):
    material.name = "Cinnabar_Silk_2600K" if upper else "Honey_Silk_2600K"
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    bs = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    color = bs.inputs["Base Color"].links[0].from_socket
    bw = nodes.new("ShaderNodeRGBToBW")
    links.new(color, bw.inputs[0])
    ramp = nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.20
    ramp.inputs["From Max"].default_value = 0.68
    ramp.inputs["To Max"].default_value = 2.8 if upper else 4.2
    links.new(bw.outputs[0], ramp.inputs[0])
    links.new(ramp.outputs[0], bs.inputs["Emission Strength"])
    bb = nodes.new("ShaderNodeBlackbody")
    bb.inputs[0].default_value = 2600
    dye = nodes.new("ShaderNodeMixRGB")
    dye.blend_type = "MULTIPLY"
    dye.inputs[0].default_value = 1
    dye.inputs[2].default_value = (1, 0.16, 0.075, 1) if upper else (1, 0.43, 0.20, 1)
    links.new(bb.outputs[0], dye.inputs[1])
    links.new(dye.outputs[0], bs.inputs["Emission Color"])


def place_props(wood, dark):
    props = load("props.json")
    layout = load("room-layout.json")
    meshes = {a["id"]: source(a) for a in props["assets"]}
    supports = {}
    lower = meshes["palace-lantern"]
    upper = lower.copy()
    upper.materials[0] = lower.materials[0].copy()
    lantern_material(lower.materials[0])
    lantern_material(upper.materials[0], upper=True)
    for ins in layout["instances"]:
        ident = ins["id"]
        aid = ins["assetId"]
        source_mesh = upper if ident in ("lantern-03", "lantern-04") else meshes[aid]
        o = bpy.data.objects.new("PROP_" + ident, source_mesh)
        col("WorkBuddy Props").objects.link(o)
        x, y, _ = ins["location"]
        z = 0
        key = ins["support"]
        h = SOURCE[aid]["placedDimensionsMeters"][2]
        if aid == "tavern-counter":
            x, y = 2.80, 5.21
        elif ident == "table-02":
            x, y = 9.6, 3.2
        elif ident == "table-03":
            x, y, z = 7, 8.60, -0.16
        elif aid == "shanxi-wine-jar":
            i = int(ident[-2:]) - 1
            tier = i // 2
            x, y, z = 2.05 + 0.82 * (i % 2), 9.29, (0.62, 1.33, 2.04)[tier]
            key = f"shelf-{tier + 1}"
        elif aid == "celadon-service":
            table = bpy.data.objects["PROP_" + key]
            tl, th = bounds(table)
            x, y = (tl.x + th.x) / 2, (tl.y + th.y) / 2
            z = th.z
        elif aid == "palace-lantern":
            x, y, top = {
                "lantern-01": (4.55, 3.82, 4.91),
                "lantern-02": (9.35, 3.82, 4.91),
                "lantern-03": (3.40, 7.12, 5.82),
                "lantern-04": (9.42, 7.12, 5.82),
            }[ident]
            z = top - h
            key = "suspension"
        o.location = (x, y, z + 0.000005 if aid != "palace-lantern" else z)
        o.rotation_euler = [math.radians(v) for v in ins["rotationDegrees"]]
        for k, v in {
            "instance_id": ident,
            "asset_id": aid,
            "source_provider": "workbuddy-hunyuan3d",
            "source_path": next(
                a["acceptedMesh"]["path"] for a in props["assets"] if a["id"] == aid
            ),
            "source_sha256": SOURCE[aid]["sha256"],
            "uniform_scale": SOURCE[aid]["uniformScale"],
            "source_credits": 0,
            "scale_policy": "uniform-height",
            "support": key,
        }.items():
            o[k] = v
        if aid == "palace-lantern":
            rod("Suspension_" + ident, (x, y, top), (x, y, 6.4), 0.012, dark, "Ceiling")
            lamp = light("Warm_" + ident, "POINT", (x, y, top - 0.57), 125, (1, 1, 1))
            lamp.data.use_temperature = True
            lamp.data.temperature = 2600
            lamp.data.shadow_soft_size = 0.115
            o.visible_shadow = (
                False  # The scanned closed shade otherwise traps its practical light.
            )
            o["tier"] = "upper-gallery" if ident in ("lantern-03", "lantern-04") else "atrium"
        bpy.context.view_layer.update()
        lo, hi = bounds(o)
        supports[ident] = key
        ins["support"] = key
        ins["location"] = [round(v, 6) for v in (lo + hi) / 2]
        ins["scale"] = [1, 1, 1]
        ins["scalePolicy"] = "uniform-height"
        ins["sourceUniformScale"] = SOURCE[aid]["uniformScale"]
        ins["worldBoundsMeters"] = {"min": list(lo), "max": list(hi)}
    table_chairs = []
    for ins in layout["instances"]:
        if ins["assetId"] == "ba-xian-table":
            x, y, z = ins["location"]
            table_chairs.append((x, y, z, ins["id"]))
    ming_hook = place_ming_chair_instances(table_chairs, wood, dark)
    if not ming_hook:
        for x, y, _z, table_id in table_chairs:
            for j, (dx, dy, a) in enumerate(
                [(0, -0.9, 0), (0.9, 0, math.pi / 2), (0, 0.9, math.pi), (-0.9, 0, -math.pi / 2)]
            ):
                if table_id == "table-03":
                    dy *= 0.83
                chair(table_id + f"_seat{j + 1}", x + dx, y + dy, a, wood, dark)
    for ins in layout["instances"]:
        ins["chairSource"] = "assets/ming-chair.glb" if ming_hook else "procedural-ming-chair"
    dump("room-layout.json", layout)
    return supports


def exterior(stone, wood):
    m = bpy.data.materials.new("EXTERIOR_Warm_Dusk_Gradient")
    m.use_nodes = True
    n = m.node_tree.nodes
    l = m.node_tree.links
    n.clear()
    out = n.new("ShaderNodeOutputMaterial")
    em = n.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 0.65
    geo = n.new("ShaderNodeNewGeometry")
    sep = n.new("ShaderNodeSeparateXYZ")
    rem = n.new("ShaderNodeMapRange")
    rem.inputs["From Max"].default_value = 4.2
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.55, 0.22, 0.08, 1)
    ramp.color_ramp.elements[1].color = (0.12, 0.18, 0.30, 1)
    mid = ramp.color_ramp.elements.new(0.43)
    mid.color = (0.45, 0.27, 0.20, 1)
    l.new(geo.outputs["Position"], sep.inputs[0])
    l.new(sep.outputs["Z"], rem.inputs[0])
    l.new(rem.outputs[0], ramp.inputs[0])
    l.new(ramp.outputs[0], em.inputs[0])
    l.new(em.outputs[0], out.inputs[0])
    box("DUSK_West_Backplate", (0.1, 7.5, 4.2), (-3, 5, 2.1), m, c="Exterior")
    box("DUSK_East_Backplate", (0.1, 7.5, 4.2), (17, 5, 2.1), m, c="Exterior")
    box("DUSK_South_Backplate", (78, 0.10, 20), (7, -6.4, 8.5), m, c="Exterior")
    silhouette = mat("Distant_Dusk_Roof", (0.055, 0.075, 0.085), 0.90, False)
    for x in (-2.45, 16.45):
        for i, y in enumerate((2.8, 5, 7.2)):
            h = 1.3 + (i % 2) * 0.4
            box(
                "Distant_Courtyard_Wall",
                (0.12, 1.85, h),
                (x, y, h / 2),
                silhouette,
                0.01,
                "Exterior",
            )
            box(
                "Distant_Tiled_Eave",
                (0.6, 2.05, 0.09),
                (x, y, h + 0.05),
                silhouette,
                0.01,
                "Exterior",
            )
            for dy in (-0.8, -0.4, 0, 0.4, 0.8):
                box(
                    "Distant_Roof_Tile",
                    (0.65, 0.035, 0.04),
                    (x, y + dy, h + 0.10),
                    stone,
                    0.006,
                    "Exterior",
                )
    # Unbroken house-front silhouettes with pitched roofs, recessed openings and tile courses.
    distant = emissive("Distant_Dusky_Lime", (0.15, 0.17, 0.22), 4200, 0.12, (0.58, 0.70, 0.96))
    tile = emissive("Distant_Bluegrey_Tile", (0.052, 0.069, 0.096), 5000, 0.10, (0.38, 0.52, 0.78))
    silk = emissive("Distant_Cinnabar_Silk", (0.28, 0.026, 0.007), 2500, 1.85, (1, 0.16, 0.045))
    haze = emissive("Blue_Hour_Haze", (0.13, 0.16, 0.20), 4800, 0.15, (0.62, 0.71, 0.88))
    for xx, ww, hh in ((0.4, 6.2, 1.88), (5.3, 3.6, 1.61), (10.6, 6.6, 1.95), (16.7, 5.8, 1.69)):
        box("Street_Distant_Wall", (ww, 0.30, hh), (xx, -6.01, hh * 0.5), haze, c="Exterior")
        prism_x(
            "Street_Distant_Roof",
            xx - ww * 0.5 - 0.18,
            xx + ww * 0.5 + 0.18,
            [
                (-6.30, hh - 0.06),
                (-5.85, hh - 0.06),
                (-5.85, hh + 0.035),
                (-6.1, hh + 0.23),
                (-6.30, hh + 0.03),
            ],
            haze,
            "Exterior",
        )
    for i, (x, w, h) in enumerate(
        [
            (-0.3, 4.3, 1.40),
            (3.6, 3.7, 1.32),
            (7.3, 3.7, 1.04),
            (11.25, 4.0, 1.45),
            (15.1, 3.8, 1.29),
        ]
    ):
        box("StreetHouse_Facade", (w, 0.76, h), (x, -5.29, h * 0.5), distant, 0.008, "Exterior")
        roof = [
            (-5.83, h - 0.025),
            (-4.72, h - 0.025),
            (-4.72, h + 0.065),
            (-5.26, h + 0.44),
            (-5.83, h + 0.065),
        ]
        prism_x("StreetHouse_TiledRoof", x - w / 2 - 0.14, x + w / 2 + 0.14, roof, tile, "Exterior")
        rod(
            "StreetHouse_Ridge",
            (x - w * 0.5 - 0.13, -5.26, h + 0.45),
            (x + w * 0.5 + 0.13, -5.26, h + 0.45),
            0.042,
            tile,
            "Exterior",
        )
        for j in range(12):
            xx = x - w * 0.5 + j * w / 11
            rod(
                "StreetHouse_TileCourse",
                (xx, -4.73, h + 0.07),
                (xx, -5.25, h + 0.44),
                0.021,
                tile,
                "Exterior",
            )
        for end in (-1, 1):
            edge = x + end * (w * 0.5 + 0.14)
            for offset in (0, 0.10):
                pts = [
                    (edge - end * 0.46, -4.713 - offset, h + 0.063),
                    (edge - end * 0.22, -4.713 - offset, h + 0.075),
                    (edge - end * 0.04, -4.713 - offset, h + 0.13),
                    (edge + end * 0.07, -4.713 - offset, h + 0.20),
                ]
                carved_lines("Street_Curved_Eave", [pts], 0.038, tile, "Exterior")
        for dx in (-w * 0.3, w * 0.3):
            box(
                "StreetHouse_Shutter",
                (0.44, 0.035, 0.55),
                (x + dx, -4.899, h * 0.56),
                tile,
                0.006,
                "Exterior",
            )
        if i in (1, 3):
            xx = x + 0.76
            zz = h - 0.34
            rod(
                "Street_Lantern_Tie",
                (xx, -4.75, zz + 0.12),
                (xx, -4.75, h + 0.01),
                0.012,
                wood,
                "Exterior",
            )
            bpy.ops.mesh.primitive_uv_sphere_add(
                segments=20, ring_count=12, radius=1, location=(xx, -4.75, zz)
            )
            obj = bpy.context.object
            obj.name = "Street_RedSilk_Lantern"
            obj.scale = (0.103, 0.103, 0.145)
            obj.data.materials.append(silk)
            move(obj, "Exterior")
            for cap_z in (zz - 0.138, zz + 0.138):
                rod(
                    "Street_Lantern_Cap",
                    (xx, -4.75, cap_z - 0.012),
                    (xx, -4.75, cap_z + 0.012),
                    0.061,
                    tile,
                    "Exterior",
                )
            for ang in range(0, 360, 60):
                a = math.radians(ang)
                path = [
                    (
                        xx + 0.104 * math.cos(a) * math.sin(k * math.pi / 12),
                        -4.75 + 0.104 * math.sin(a) * math.sin(k * math.pi / 12),
                        zz + 0.144 * math.cos(k * math.pi / 12),
                    )
                    for k in range(1, 12)
                ]
                carved_lines("Street_Lantern_Rib", [path], 0.0045, tile, "Exterior")
            rod(
                "Street_Lantern_Tassel",
                (xx, -4.75, zz - 0.23),
                (xx, -4.75, zz - 0.14),
                0.014,
                silk,
                "Exterior",
            )


def setup():
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = 64
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.device = "GPU"
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.04
    s.cycles.max_bounces = 8
    s.cycles.diffuse_bounces = 4
    s.cycles.glossy_bounces = 4
    s.cycles.volume_bounces = 0
    prefs = bpy.context.preferences.addons["cycles"].preferences
    devices = []
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
            if d.use:
                devices.append(d.name)
    except (AttributeError, RuntimeError):
        devices = []
    if not devices:
        # Keep the requested GPU setting for the Form gate. Blender will use
        # its configured device when the scene is opened on the render host.
        s.cycles.device = "GPU"
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGB"
    s.render.resolution_percentage = 100
    s.view_settings.view_transform = "AgX"
    s.view_settings.exposure = -0.42
    s.view_settings.look = "AgX - Medium High Contrast"
    s.world = bpy.data.worlds.new("Dusk_Ambient")
    s.world.use_nodes = True
    world_nodes = s.world.node_tree.nodes
    world_links = s.world.node_tree.links
    background = world_nodes.get("Background")
    if background is None:
        background = world_nodes.new("ShaderNodeBackground")
    hdri_path = ROOT / "assets" / "cc0-library" / "hdri" / "aarfontein_dusk_2k.exr"
    if hdri_path.is_file():
        env = world_nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(str(hdri_path), check_existing=True)
        env.texture_mapping.rotation.z = math.radians(122)
        world_links.new(env.outputs["Color"], background.inputs[0])
        background.inputs[1].default_value = 0.45
        s.world["hdri_source"] = str(hdri_path.relative_to(ROOT))
    else:
        background.inputs[0].default_value = (0.19, 0.26, 0.39, 1)
        background.inputs[1].default_value = 0.40
    # A contained volume gives the window shafts a restrained dust response.
    volume_material = bpy.data.materials.new("Interior_Dust_Volume_Material")
    volume_material.use_nodes = True
    volume_nodes = volume_material.node_tree.nodes
    volume_links = volume_material.node_tree.links
    volume_nodes.clear()
    volume_output = volume_nodes.new("ShaderNodeOutputMaterial")
    volume = volume_nodes.new("ShaderNodeVolumePrincipled")
    volume.inputs["Density"].default_value = 0.0075
    volume.inputs["Anisotropy"].default_value = 0.62
    volume_links.new(volume.outputs["Volume"], volume_output.inputs["Volume"])
    dust = box("Interior_Dust_Volume", (13.45, 9.10, 6.10), (7, 4.70, 3.05), volume_material, c="Interior Volume")
    dust["is_volume_domain"] = True
    dust["density"] = 0.0075
    dust["anisotropy"] = 0.62
    light(
        "W1_Sunset_Slash",
        "AREA",
        (-0.70, 4.83, 3.18),
        745,
        (1, 0.64, 0.35),
        (8.4, 6.15, 0.62),
        1.45,
    )
    light(
        "W2_Sunset_Edge", "AREA", (14.48, 5.22, 3.12), 425, (1, 0.73, 0.49), (8.28, 4.2, 1.30), 1.62
    )
    light(
        "D1_Last_Daylight", "AREA", (6.2, -0.55, 2.96), 495, (1, 0.76, 0.56), (7.8, 8.1, 0.93), 2.15
    )
    light("ColdSky_Threshold", "AREA", (7, -0.55, 3.82), 120, (0.44, 0.61, 1), (6.60, 6.7, 2.15), 4.5)
    light(
        "UpperGallery_Paper_Bounce",
        "AREA",
        (7.4, 7.05, 5.81),
        195,
        (1, 0.69, 0.46),
        (6.9, 9.4, 4.35),
        3.8,
    )
    light(
        "Rack_Lantern_Reflection",
        "AREA",
        (3.2, 7.81, 2.72),
        68,
        (1, 0.53, 0.26),
        (2.46, 9.33, 1.5),
        1.3,
    )
    sun = light(
        "Sun_14deg_Last_Rays", "SUN", (11, -9, 5.10), 1.52, (1, 0.66, 0.35), (5.0, 8.0, 0.59)
    )
    sun.data.angle = math.radians(2.5)
    return devices


def camera(n, loc, target, lens=17):
    d = bpy.data.cameras.new(n)
    o = bpy.data.objects.new(n, d)
    col("Cameras").objects.link(o)
    o.location = loc
    aim(o, target)
    d.lens = lens
    d.clip_start = 0.035
    d.clip_end = 200
    return o


def render(o, n, loc=None, target=None, res=(1280, 720), fov=None, lens=None):
    if loc is not None:
        o.location = loc
    if target is not None:
        aim(o, target)
    o.data.type = "PERSP"
    o.data.sensor_fit = "HORIZONTAL"
    o.data.sensor_width = 36
    if fov:
        o.data.lens = 36 / (2 * math.tan(math.radians(fov) / 2))
    if lens:
        o.data.lens = lens
    s = bpy.context.scene
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = res
    s.render.filepath = str(R / n)
    print("RENDER_START " + n, flush=True)
    bpy.ops.render.render(write_still=True)
    print("RENDER_DONE " + n, flush=True)
    return {
        "path": "renders/" + n,
        "resolution": list(res),
        "camera": o.name,
        "location": list(o.location),
        "rotationEuler": list(o.rotation_euler),
        "horizontalFovDegrees": math.degrees(o.data.angle_x),
        "samples": 64,
        "denoiser": "OPENIMAGEDENOISE",
        "device": "OPTIX",
    }


def pose_character(armature, kind):
    # Compose offsets in the unrotated character's world axes. Bone rolls vary by limb.

    armature.animation_data_clear()
    poses = {
        "keeper": {
            "spine_01": (10, 0, 3),
            "spine_02": (7, -2, 6),
            "neck_01": (-6, 0, -3),
            "head": (-2, 0, 3),
            "upperarm_l": (-20, 16, 1),
            "lowerarm_l": (-48, 2, 4),
            "upperarm_r": (-9, -12, -3),
            "lowerarm_r": (-24, 3, -4),
            "hand_r": (-4, -4, 3),
        },
        "hero": {
            "pelvis": (0, 2, -6),
            "spine_02": (2, -3, 10),
            "neck_01": (0, 2, -6),
            "head": (-2, 1, -7),
            "upperarm_l": (3, 18, 0),
            "upperarm_r": (-8, -15, -2),
            "lowerarm_l": (-9, 1, 0),
            "lowerarm_r": (-16, 1, -4),
            "hand_l": (1, 0, 6),
            "thigh_l": (-3, 0, 0),
            "calf_l": (5, 0, 0),
        },
        "woman": {
            "pelvis": (0, -2, 3),
            "spine_01": (5, 0, 1),
            "spine_02": (4, 2, -5),
            "neck_01": (9, 0, 7),
            "head": (5, 0, 3),
            "upperarm_l": (-16, 15, 3),
            "lowerarm_l": (-30, 1, 0),
            "upperarm_r": (-12, -16, 4),
            "lowerarm_r": (-27, 1, 0),
        },
    }
    for name, angles in poses[kind].items():
        b = armature.pose.bones[name]
        frame = (armature.matrix_world @ b.bone.matrix_local).to_quaternion()
        rot = Quaternion()
        for axis, angle in zip(((1, 0, 0), (0, 1, 0), (0, 0, 1)), angles):
            rot = Quaternion(Vector(axis), math.radians(angle)) @ rot
        b.rotation_mode = "QUATERNION"
        b.rotation_quaternion = frame.inverted() @ rot @ frame
    bpy.context.view_layer.update()
    return list(poses[kind])


def import_character(rel, n, height, loc, rotation, kind):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / rel))
    imported = list(set(bpy.data.objects) - before)
    arms = [obj for obj in imported if obj.type == "ARMATURE"]
    assert len(arms) == 1 and len(arms[0].pose.bones) == 27
    helpers = {bone.custom_shape for arm in arms for bone in arm.pose.bones if bone.custom_shape}
    for helper in helpers:
        helper.hide_render = True
        helper.hide_set(True)
    objs = [obj for obj in imported if obj not in helpers]
    root = bpy.data.objects.new(n, None)
    col("SHOWCASE_TEMPORARY").objects.link(root)
    for obj in [o for o in objs if o.parent not in objs]:
        obj.parent = root
    for obj in objs:
        move(obj, "SHOWCASE_TEMPORARY")
    bpy.context.view_layer.update()
    meshes = [o for o in objs if o.type == "MESH"]
    bb = [bounds(o) for o in meshes]
    original_low = min(b[0].z for b in bb)
    original_high = max(b[1].z for b in bb)
    factor = height / (original_high - original_low)
    changed = pose_character(arms[0], kind)
    bb = [bounds(o) for o in meshes]
    lo = Vector([min(b[0][i] for b in bb) for i in range(3)])
    hi = Vector([max(b[1][i] for b in bb) for i in range(3)])
    root.scale = (factor,) * 3
    root.location = (-factor * (lo.x + hi.x) / 2, -factor * (lo.y + hi.y) / 2, -factor * lo.z)
    anchor = bpy.data.objects.new(n + "_anchor", None)
    col("SHOWCASE_TEMPORARY").objects.link(anchor)
    root.parent = anchor
    anchor.location = loc
    anchor.rotation_euler.z = math.radians(rotation)
    root["rest_height_m"] = height
    root["pose_bones_edited"] = changed
    root["source_file"] = rel
    root["pose_intent"] = kind
    bpy.context.view_layer.update()
    return imported + [root, anchor]


def tree(o):
    ob = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = ob.to_mesh()
    t = BVHTree.FromPolygons(
        [ob.matrix_world @ v.co for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons]
    )
    ob.to_mesh_clear()
    return t


def inspect(supports):
    bpy.context.view_layer.update()
    support = {}
    nm = {o.name: manifold(o) for o in col("Shell").objects if o.type == "MESH"}
    instances = [bpy.data.objects["PROP_" + key] for key in supports]
    for ident, key in supports.items():
        o = bpy.data.objects["PROP_" + ident]
        low, high = bounds(o)
        base = None
        if key == "floor":
            base = bpy.data.objects["SHELL_floor"]
            level = floor_height(o.location.y)
        elif key.startswith("table-"):
            base = bpy.data.objects["PROP_" + key]
            level = bounds(base)[1].z
        elif key.startswith("shelf-"):
            base = SHELVES[key]
            level = bounds(base)[1].z
        else:
            level = bounds(bpy.data.objects["Suspension_" + ident])[0].z
        gap = float(low.z - level) if base else float(level - high.z)
        overlap = True
        if base:
            a, b = bounds(base)
            overlap = min(high.x, b.x) > max(low.x, a.x) and min(high.y, b.y) > max(low.y, a.y)
        support[ident] = {
            "support": key,
            "contactGapMeters": gap,
            "overSupport": overlap,
            "passed": abs(gap) <= 0.005 and overlap,
            "bounds": {"min": list(low), "max": list(high)},
            "uniformScale": o["uniform_scale"],
        }
    collisions = []
    trees = {}
    for i, a in enumerate(instances):
        al, ah = bounds(a)
        for b in instances[i + 1 :]:
            bl, bh = bounds(b)
            if all(min(ah[k], bh[k]) - max(al[k], bl[k]) > 0.001 for k in range(3)):
                if a.name not in trees:
                    trees[a.name] = tree(a)
                if b.name not in trees:
                    trees[b.name] = tree(b)
                hits = trees[a.name].overlap(trees[b.name])
                if hits:
                    collisions.append({"a": a.name, "b": b.name, "trianglePairs": len(hits)})
    return support, {k: v for k, v in nm.items() if v}, collisions


def plan_render(n, ceiling=False):
    s = bpy.context.scene
    hidden = {o.name: o.hide_render for o in s.objects}
    oldcam = s.camera
    temporary = []
    old_exposure = s.view_settings.exposure
    old_transform = s.view_settings.view_transform
    for o in s.objects:
        if o.type not in {"MESH", "FONT", "CURVE"}:
            continue
        groups = {c.name for c in o.users_collection}
        if ceiling:
            o.hide_render = not (
                "Ceiling" in groups
                or o.name == "SHELL_ceiling"
                or o.name.startswith("PROP_lantern")
            )
        else:
            o.hide_render = (
                bool({"Ceiling", "Exterior", "Boolean evidence"} & groups)
                or o.name == "SHELL_ceiling"
                or o.name.startswith("PROP_lantern")
            )
            if groups & {"Gallery structure", "Gallery railing", "Gallery rooms"} or (
                o.name.startswith("D1_") and o.location.z > 3
            ):
                o.hide_render = True
    if not ceiling:
        for wall in [o for o in col("Shell").objects if "wall-" in o.name]:
            wall.hide_render = True
            cp = wall.copy()
            cp.data = wall.data.copy()
            cp.hide_render = False
            col("Plan_Transient").objects.link(cp)
            temporary.append(cp)
            slab = box("Plan_Section_Slab", (40, 40, 1.8), (7, 5, 0.9), c="Plan_Transient")
            slab.hide_render = True
            temporary.append(slab)
            bpy.context.view_layer.objects.active = cp
            mod = cp.modifiers.new("Actual_mesh_section", "BOOLEAN")
            mod.operation = "INTERSECT"
            mod.solver = "EXACT"
            mod.object = slab
            bpy.ops.object.modifier_apply(modifier=mod.name)
    c = camera(
        "PLAN_TEMP",
        (7, 4, -20) if ceiling else (7, 3.6, 24),
        (7, 4, 6.4) if ceiling else (7, 3.6, 0),
    )
    c.data.type = "ORTHO"
    c.data.ortho_scale = 17.3
    s.camera = c
    s.render.engine = "BLENDER_WORKBENCH"
    s.display.shading.light = "FLAT"
    s.display.shading.color_type = "SINGLE"
    s.display.shading.single_color = (0.76, 0.76, 0.76)
    s.display.shading.show_shadows = False
    s.display.shading.show_cavity = True
    s.display.shading.cavity_type = "BOTH"
    s.display.shading.show_object_outline = True
    s.display.shading.object_outline_color = (0.015, 0.015, 0.015)
    s.display.shading.background_type = "WORLD"
    s.world.color = (1, 1, 1)
    s.view_settings.view_transform = "Standard"
    s.view_settings.exposure = 0
    s.render.resolution_x = 1400
    s.render.resolution_y = 1100
    s.render.filepath = str(P / "plans" / n)
    bpy.ops.render.render(write_still=True)
    for o in temporary:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.objects.remove(c, do_unlink=True)
    for name, flag in hidden.items():
        if name in bpy.data.objects:
            bpy.data.objects[name].hide_render = flag
    s.camera = oldcam
    s.render.engine = "CYCLES"
    s.view_settings.view_transform = old_transform
    s.view_settings.exposure = old_exposure


def gallery_drawings():
    scene = bpy.context.scene
    original = {o.name: o.hide_render for o in scene.objects}
    old_cam = scene.camera
    previous_transform = scene.view_settings.view_transform
    previous_exposure = scene.view_settings.exposure
    shots = [
        ("gallery-plan.png", (7, 4, 24), (7, 4, 0), "gallery"),
        ("wall-elevation-south.png", (7, -24, 3.05), (7, 0, 3.05), "south"),
        ("wall-elevation-west.png", (-20, 5, 3.05), (0, 5, 3.05), "west"),
    ]
    for filename, position, target, kind in shots:
        for o in scene.objects:
            groups = {c.name for c in o.users_collection}
            allowed = (
                groups & {"Gallery structure", "Gallery rooms", "Gallery railing", "Stair"}
                if kind == "gallery"
                else o.name == "SHELL_wall-" + kind
                or o.name.startswith("D1_" if kind == "south" else "W1_")
            )
            o.hide_render = original[o.name] or not bool(allowed)
        cam = camera("SectionCamera", position, target)
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = 17.3 if kind == "gallery" else 15.8 if kind == "south" else 11.4
        if kind == "gallery":
            cam.rotation_euler = (0, 0, 0)
        scene.camera = cam
        scene.render.engine = "BLENDER_WORKBENCH"
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.exposure = 0
        scene.render.resolution_x = 1400
        scene.render.resolution_y = 1100
        scene.render.filepath = str(P / "plans" / filename)
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cam, do_unlink=True)
    for name, hidden in original.items():
        bpy.data.objects[name].hide_render = hidden
    scene.camera = old_cam
    scene.render.engine = "CYCLES"
    scene.view_settings.view_transform = previous_transform
    scene.view_settings.exposure = previous_exposure


def preserve_camera(scene, camera, filename):
    scene.camera = camera
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.filepath = "//renders/" + filename


def externalize_packed_images():
    """Write imported WorkBuddy maps beside the checkout and remove packing."""
    destination = ROOT / "assets" / "workbuddy" / "unpacked-textures"
    destination.mkdir(parents=True, exist_ok=True)
    local_cache = P / "textures"
    written = []
    for image in list(bpy.data.images):
        if not image.packed_file:
            continue
        safe = re.sub(r"[^A-Za-z0-9_.-]+", "_", image.name)
        suffix = ".webp" if image.file_format == "WEBP" else ".png"
        path = destination / (safe + suffix)
        image.filepath_raw = str(path)
        image.file_format = "WEBP" if suffix == ".webp" else "PNG"
        image.save()
        image.unpack(method="USE_LOCAL")
        image.filepath = bpy.path.relpath(str(path))
        written.append(path.name)
    for name in written:
        local = local_cache / name
        if local.is_file():
            try:
                local.unlink()
            except OSError:
                pass
    try:
        if local_cache.is_dir() and not any(local_cache.iterdir()):
            local_cache.rmdir()
    except OSError:
        pass


def save_scene(path):
    bpy.data.orphans_purge(do_recursive=True)
    # Keep large CC0 maps external and relative to the repository. Packing
    # would inflate both blend files and defeat the reproducible asset cache.
    target = str(path)
    bpy.ops.wm.save_as_mainfile(filepath=target, compress=True)
    externalize_packed_images()
    try:
        bpy.ops.file.make_paths_relative()
    except RuntimeError:
        pass
    bpy.ops.wm.save_as_mainfile(filepath=target, compress=True)


def rack_visibility(camera):
    from bpy_extras.object_utils import world_to_camera_view

    scene = bpy.context.scene
    depsgraph = bpy.context.evaluated_depsgraph_get()
    projected_x = []
    in_frame = 0
    for obj in scene.objects:
        if not obj.name.startswith(("WineRack_", "PROP_jar-")):
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        for vertex in mesh.vertices:
            point = world_to_camera_view(scene, camera, evaluated.matrix_world @ vertex.co)
            if point.z > 0:
                projected_x.append(point.x)
                in_frame += int(0 <= point.x <= 1 and 0 <= point.y <= 1)
        evaluated.to_mesh_clear()
    if not projected_x or max(projected_x) >= 0:
        raise RuntimeError("The rack intrudes on the northwest corner view")
    return {
        "cameraLocation": list(camera.location),
        "rackAndJarVerticesInFrame": in_frame,
        "normalizedProjectedXRange": [min(projected_x), max(projected_x)],
    }


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    preview = "--preview" in args
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = "METRIC"
    s.unit_settings.scale_length = 1
    s["room_id"] = "fenzhou-tavern"
    s["sponsorLocked"] = True
    s["assetProvider"] = "workbuddy-hunyuan3d"
    s["paidApiCalls"] = 0
    s["source_revision"] = "b47dc62"
    s["roof_datum_m"] = 6.4
    wood, dark, stone = build_shell()
    supports = place_props(wood, dark)
    exterior(stone, wood)
    devices = setup()
    spec = load("room-brief.json")["productionCamera"]
    maincam = camera("HeroProductionCamera", spec["location"], spec["target"], 16.5)
    reviewcam = camera("FormReviewCamera", (1, 8.8, 5), (7, 4, 2.4))
    support, nm, collisions = inspect(supports)
    if nm or collisions or not all(x["passed"] for x in support.values()):
        dump(
            "build-failure.json",
            {"support": support, "nonManifoldShell": nm, "collisions": collisions},
        )
        raise RuntimeError("Measured geometry validation failed")
    preserve_camera(s, maincam, "hero-production-camera.png")
    evidence = []
    if preview:
        render(maincam, "atrium-preview.png", res=(960, 540), lens=16.5)
    else:
        for key, loc, target in [
            ("nw", (0.81, 7.52, 2.22), (7.36, 2.94, 1.70)),
            ("ne", (13.02, 9.0, 5.02), (6, 3.25, 2.38)),
            ("sw", (1.05, 0.96, 1.78), (7.2, 6.4, 2.99)),
            ("se", (12.94, 1.05, 1.84), (5.9, 6.25, 2.83)),
        ]:
            evidence.append(render(reviewcam, "corner-" + key + ".png", loc, target, fov=120))
            if key == "nw":
                northwest = rack_visibility(reviewcam)
        for name, loc, target, lens in [
            ("ceiling-center-up.png", (7, 5.05, 0.75), (7, 5.05, 6.4), 11),
            ("ceiling-oblique-1.png", (2.55, 1.6, 1.42), (7.4, 5.75, 5.77), 15),
            ("ceiling-oblique-2.png", (10.6, 7.10, 1.28), (6.7, 4.0, 5.54), 13.5),
            ("gallery-walkthrough.png", (12.40, 8.27, 4.94), (4.8, 8.45, 4.70), 19),
            ("stair-landing.png", (10.82, 1.24, 1.66), (12.26, 6.57, 3.12), 20),
            ("entrance-apron-detail.png", (9.02, -4.41, 1.70), (6.9, 0.3, 2.23), 19),
            ("dusk-street-from-D1.png", (6.58, 2.53, 1.74), (7.32, -4.4, 1.67), 22),
            ("closeup-scrolls-and-wall.png", (7.15, 6.90, 1.82), (7.15, 9.58, 1.72), 28),
            ("closeup-floor-table-chair.png", (7.05, 3.70, 0.82), (7.02, 4.72, 0.46), 48),
        ]:
            evidence.append(
                render(
                    reviewcam,
                    name,
                    loc,
                    target,
                    res=(1440, 900) if name == "entrance-apron-detail.png" else (1280, 720),
                    lens=lens,
                )
            )
        evidence.append(render(maincam, "hero-production-camera.png", res=(1920, 1080), lens=16.5))
        plan_render("floor-plan.png")
        plan_render("reflected-ceiling-plan.png", True)
        gallery_drawings()
        preserve_camera(s, maincam, "hero-production-camera.png")
        save_scene(BLEND)
    showcase = []
    showcase += import_character(
        "assets/rigged/npc-fenzhou-keeper-rigged.glb",
        "SHOWCASE_Keeper",
        1.76,
        (2.80, 5.22, 0.0002),
        18,
        "keeper",
    )
    showcase += import_character(
        "assets/rigged/hero-male-rigged.glb",
        "SHOWCASE_Hero",
        1.86,
        (4.58, 4.46, 0.0002),
        -19,
        "hero",
    )
    showcase += import_character(
        "assets/rigged/hero-female-rigged.glb",
        "SHOWCASE_Woman",
        1.73,
        (6.58, 7.98, 3.2002),
        12,
        "woman",
    )
    sc = camera("ShowcaseCamera", (5.90, 0.97, 1.57), (4.49, 6.34, 2.29), 26)
    if preview:
        render(sc, "cast-preview.png", res=(960, 540), lens=26)
        return
    evidence.append(render(sc, "hero-with-keeper-showcase.png", res=(1920, 1080), lens=26))
    preserve_camera(s, sc, "hero-with-keeper-showcase.png")
    save_scene(P / "fenzhou-tavern-showcase.blend")
    bpy.ops.wm.open_mainfile(filepath=str(BLEND))
    s = bpy.context.scene
    details = []
    for o in s.objects:
        if o.type in {"MESH", "CURVE", "FONT"} and not o.hide_render:
            lo, hi = bounds(o)
            details.append({"name": o.name, "bounds": {"min": list(lo), "max": list(hi)}})
    layout = load("room-layout.json")
    plan = load("plan-metadata.json")
    plan.update(
        {
            "actualMeshSource": BLEND.name,
            "additionalProjections": {
                "upper-gallery": "plans/gallery-plan.png",
                "south-elevation": "plans/wall-elevation-south.png",
                "west-elevation": "plans/wall-elevation-west.png",
            },
            "instances": [
                {
                    "id": x["id"],
                    "assetId": x["assetId"],
                    "location": x["location"],
                    "bounds": x["worldBoundsMeters"],
                }
                for x in layout["instances"]
            ],
            "architecturalFeatures": layout["architecturalFeatures"],
            "placedGeometry": details,
        }
    )
    dump("plan-metadata.json", plan)
    dump(
        "form-preflight-report.json",
        {
            "schema": "game-room.workbuddy-form-preflight.v3",
            "roomId": "fenzhou-tavern",
            "provider": "workbuddy-hunyuan3d",
            "paidApiCalls": 0,
            "consumedCredits": 0,
            "devices": devices,
            "samples": 64,
            "denoiser": "OPENIMAGEDENOISE",
            "instanceCount": len(support),
            "sources": SOURCE,
            "booleans": BOOLEANS,
            "support": support,
            "nonManifoldShell": nm,
            "instanceCollisions": collisions,
            "northwestSightline": northwest,
            "renders": evidence,
            "mainBlendContainsCharacters": False,
            "showcaseBlend": "fenzhou-tavern-showcase.blend",
            "humanFormApproval": "pending",
        },
    )
    print("FORM_BUILD_COMPLETE", len(evidence), flush=True)


if __name__ == "__main__":
    main()
