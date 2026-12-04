"""Measure the saved room with rays and a 1.86 m tall, 0.50 m wide walking envelope."""

import bpy, json, math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

P = Path(__file__).resolve().parent
scene = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()
layout = json.loads((P / "room-layout.json").read_text(encoding="utf-8"))
geometry = []
for obj in scene.objects:
    if obj.hide_render or obj.type not in {"MESH", "CURVE", "FONT"} or obj.get("is_volume_domain"):
        continue
    evaluated = obj.evaluated_get(dg)
    mesh = evaluated.to_mesh()
    vertices = [evaluated.matrix_world @ v.co for v in mesh.vertices]
    if vertices:
        lo = [min(v[i] for v in vertices) for i in range(3)]
        hi = [max(v[i] for v in vertices) for i in range(3)]
        tree = BVHTree.FromPolygons(vertices, [tuple(p.vertices) for p in mesh.polygons])
        geometry.append((obj.name, lo, hi, tree))
    evaluated.to_mesh_clear()


def intersect(name, origin, direction, limit):
    tree = next(row[3] for row in geometry if row[0] == name)
    return tree.ray_cast(Vector(origin), Vector(direction), limit)[0]


def within_xy(x, y, lo, hi, margin=0):
    return lo[0] - margin <= x <= hi[0] + margin and lo[1] - margin <= y <= hi[1] + margin


def walk_station(x, y, target_z, allow):
    # 9 longitudinal/side samples cover the avatar diameter. At steps, support may lie on adjacent treads.
    supports = []
    above = []
    blocked = []
    for dx, dy in [(0, 0)] + [
        (0.25 * math.cos(i * math.pi / 4), 0.25 * math.sin(i * math.pi / 4)) for i in range(8)
    ]:
        px, py = x + dx, y + dy
        ground = []
        for name, lo, hi, tree in geometry:
            if not within_xy(px, py, lo, hi) or not allow(name):
                continue
            p = tree.ray_cast(Vector((px, py, target_z + 0.39)), Vector((0, 0, -1)), 0.80)[0]
            if p is not None:
                ground.append((p.z, name))
        if not ground:
            blocked.append({"reason": "no walkable surface", "xy": [px, py]})
            continue
        z, surface = max(ground)
        supports.append(z)
        for name, lo, hi, tree in geometry:
            if not within_xy(px, py, lo, hi) or hi[2] < z + 0.016:
                continue
            p = tree.ray_cast(Vector((px, py, z + 0.014)), Vector((0, 0, 1)), 8)[0]
            if p is not None:
                above.append((p.z - z, name))
                if p.z - z < 1.86 - 0.001:
                    blocked.append({"reason": "head clearance", "object": name, "meters": p.z - z})
    # Intersect horizontal body radii with all visible triangles at leg, shoulder and head levels.
    for name, lo, hi, tree in geometry:
        if (
            not within_xy(x, y, lo, hi, 0.251)
            or hi[2] <= target_z + 0.22
            or lo[2] > target_z + 1.86
        ):
            continue
        for h in (0.25, 0.52, 0.80, 1.07, 1.31, 1.55, 1.82):
            if not lo[2] - 0.001 <= target_z + h <= hi[2] + 0.001:
                continue
            for ang in range(0, 360, 30):
                direction = Vector((math.cos(math.radians(ang)), math.sin(math.radians(ang)), 0))
                p = tree.ray_cast(Vector((x, y, target_z + h)), direction, 0.25)[0]
                if p is not None:
                    blocked.append({"reason": "body radius", "object": name, "height": h})
                    break
            if blocked:
                break
    return {
        "center": [round(x, 4), round(y, 4), round(target_z, 4)],
        "supportProbes": len(supports),
        "surfaceZ": round(supports[0], 5) if supports else None,
        "headroomMeters": round(min(above)[0], 5) if above else None,
        "nearestOverhead": min(above)[1] if above else None,
        "openSky": not above,
        "obstructions": blocked[:3],
        "passed": len(supports) == 9
        and abs(supports[0] - target_z) < 0.008
        and not blocked
        and (bool(above) or y < 0),
    }


def segment(a, b, step=0.12):
    count = max(1, math.ceil(math.dist(a, b) / step))
    for i in range(count):
        yield tuple(a[j] + (b[j] - a[j]) * i / count for j in range(2))


stairs = layout["navigation"]["stair"]
cx = stairs["centerX"]
start = stairs["startY"]
stair_support = lambda n: n.startswith("Stair_Riser_") or n in ("SHELL_floor", "Gallery_Deck")
walk = {}
entry = layout["navigation"]["entryPolylineXY"]
entry_points = [p for a, b in zip(entry, entry[1:]) for p in segment(a, b)]
walk["entry"] = [
    walk_station(
        x,
        y,
        0,
        lambda n: n in ("SHELL_floor", "ARRIVAL_Qingshi_Apron") or n.startswith("Stair_Riser_"),
    )
    for x, y in entry_points
    if y < start - 0.015
]
walk["stairs"] = [
    walk_station(cx, start + (i + 0.5) * 0.28, 0.16 * (i + 1), stair_support) for i in range(20)
]
walk["gallery"] = [
    walk_station(x, y, 3.2, stair_support)
    for a, b in [((cx, 7.59), (cx, 8.67)), ((cx, 8.67), (0.85, 8.67))]
    for x, y in segment(a, b)
]
walk["doorApproaches"] = [
    walk_station(x, y, 3.2, stair_support) for x in (2.38, 6.85, 11.28) for y in (8.90, 9.15, 9.36)
]
under = []
upper = []
for x in (1.1, 3.86, 5.24, 8.1, 10.74, 12.83):
    for y in (7.83, 8.65, 9.24):
        floor = intersect("SHELL_floor", (x, y, 0.3), (0, 0, -1), 1)
        soffit = intersect("Gallery_Deck", (x, y, 0.3), (0, 0, 1), 4)
        deck = intersect("Gallery_Deck", (x, y, 4), (0, 0, -1), 2)
        roof = intersect("SHELL_ceiling", (x, y, 4), (0, 0, 1), 4)
        under.append(soffit.z - floor.z)
        upper.append(roof.z - deck.z)
# Horizontal clear width measured between the inside of the parapet and the finishes opposite it.
widths = []
for x in (1.0, 2.38, 3.5, 4.59, 6.85, 8.2, 9.06, 10.6, 11.28):
    for z in (3.57, 4.13, 4.23):
        hits = []
        for sign in (-1, 1):
            gap = []
            for name, lo, hi, tree in geometry:
                if not lo[0] <= x <= hi[0] or not lo[2] <= z <= hi[2]:
                    continue
                p = tree.ray_cast(Vector((x, 8.63, z)), Vector((0, sign, 0)), 3)[0]
                if p is not None:
                    gap.append(abs(p.y - 8.63))
            if gap:
                hits.append(min(gap))
        if len(hits) == 2:
            widths.append(min(hits[0], 8.63 - 7.54) + min(hits[1], 9.70 - 8.63))
# Measure the rack back against the actual wall at several heights and positions.
contact = []
for x in (1.46, 2.46, 3.46):
    for z in (0.27, 1.19, 2.65):
        back = intersect("WineRack_SolidBack", (x, 9.8, z), (0, -1, 0), 0.35)
        wall = intersect("SHELL_wall-north", (x, 9.3, z), (0, 1, 0), 0.8)
        contact.append(wall.y - back.y)
recesses = []
for i, x in enumerate((2.38, 6.85, 11.28), 1):
    a = intersect("SHELL_wall-north", (x, 9.1, 4.25), (0, 1, 0), 1)
    b = intersect("SHELL_wall-north", (x + 1.1, 9.1, 4.25), (0, 1, 0), 1)
    recesses.append(round(a.y - b.y, 4))
lights = [o for o in scene.objects if o.type == "LIGHT" and o.name.startswith("Warm_lantern-")]
mat = bpy.data.objects["PROP_lantern-01"].data.materials[0]
bb = [n for n in mat.node_tree.nodes if n.type == "BLACKBODY"]
bs = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
result = {
    "schema": "game-room.atrium-navigation.v1",
    "avatarMeters": {"height": 1.86, "radius": 0.25},
    "walkingTests": {
        k: {
            "stations": len(v),
            "minimumHeadroomMeters": min(
                q["headroomMeters"] for q in v if q["headroomMeters"] is not None
            ),
            "failures": [q for q in v if not q["passed"]],
            "samples": v,
        }
        for k, v in walk.items()
    },
    "measuredStairRisesMeters": [
        round(walk["stairs"][i]["surfaceZ"] - (walk["stairs"][i - 1]["surfaceZ"] if i else 0), 5)
        for i in range(20)
    ],
    "clearUnderDeckMeters": min(under),
    "clearOverDeckMeters": min(upper),
    "galleryFinishedWidthMeters": [min(widths), max(widths)],
    "rackToNorthWallMaxGapMeters": max(abs(q) for q in contact),
    "rackContactProbes": len(contact),
    "privateDoorPocketDepthsMeters": recesses,
    "lanternKelvins": [o.data.temperature if o.data.use_temperature else None for o in lights],
    "shadeBlackbodyKelvins": [n.inputs[0].default_value for n in bb],
    "shadeEmissionLinked": bs.inputs["Emission Color"].is_linked
    and bs.inputs["Emission Strength"].is_linked,
    "streetHouses": sum(o.name.startswith("StreetHouse_Facade") for o in scene.objects),
    "distantLanterns": sum(o.name.startswith("Street_RedSilk_Lantern") for o in scene.objects),
    "legacyStreetPosts": sum(o.name.startswith("Arrival_Street_Post") for o in scene.objects),
}
result["passed"] = (
    all(not v["failures"] for v in result["walkingTests"].values())
    and all(abs(x - 0.16) < 0.001 for x in result["measuredStairRisesMeters"])
    and min(under + upper) >= 3.199
    and min(widths) >= 2.0
    and max(abs(q) for q in contact) < 0.0005
    and min(recesses) > 0.15
    and result["lanternKelvins"] == [2600] * 4
    and result["shadeBlackbodyKelvins"] == [2600]
    and result["shadeEmissionLinked"]
    and result["streetHouses"] >= 3
    and result["distantLanterns"] == 2
    and result["legacyStreetPosts"] == 0
)
result["lanternMaterials"] = {}
for index in range(1, 5):
    lamp_material = bpy.data.objects[f"PROP_lantern-{index:02d}"].data.materials[0]
    shader = next(n for n in lamp_material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    dye = shader.inputs["Emission Color"].links[0].from_node
    temperature = dye.inputs[1].links[0].from_node.inputs[0].default_value
    result["lanternMaterials"][str(index)] = {
        "material": lamp_material.name,
        "emissionTemperatureKelvin": temperature,
        "silkColorFilterRGB": list(dye.inputs[2].default_value)[:3],
    }
    result["passed"] &= temperature == 2600 and (index < 3 or dye.inputs[2].default_value[1] < 0.20)
(P / "atrium-navigation.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
print(
    "ATRIUM",
    result["passed"],
    {
        k: (v["stations"], v["minimumHeadroomMeters"], v["failures"][:2])
        for k, v in result["walkingTests"].items()
    },
    result["galleryFinishedWidthMeters"],
)
if not result["passed"]:
    raise RuntimeError("Atrium navigation failed")
