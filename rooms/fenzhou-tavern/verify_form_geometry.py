"""Read-only independent geometry verification of the saved production scene."""

import bpy, bmesh, json, math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

P = Path(__file__).resolve().parent
scene = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()


def read(n):
    return json.loads((P / n).read_text(encoding="utf-8"))


from functools import lru_cache


@lru_cache(maxsize=None)
def bbox(o):
    e = o.evaluated_get(dg)
    mesh = e.to_mesh()
    points = [e.matrix_world @ v.co for v in mesh.vertices]
    low = [min(v[k] for v in points) for k in range(3)]
    high = [max(v[k] for v in points) for k in range(3)]
    e.to_mesh_clear()
    return low, high


def meshinfo(o):
    e = o.evaluated_get(dg)
    mesh = e.to_mesh()
    mesh.calc_loop_triangles()
    triangles = len(mesh.loop_triangles)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    nonmanifold = sum(not x.is_manifold for x in bm.edges)
    bm.free()
    e.to_mesh_clear()
    return {"triangles": triangles, "nonManifoldEdges": nonmanifold}


def ray(o, start, direction, length=1.5):
    inv = o.matrix_world.inverted()
    origin = inv @ Vector(start)
    vector = (inv.to_3x3() @ Vector(direction)).normalized()
    return bool(o.ray_cast(origin, vector, distance=length)[0])


openings = []
for ident, wallname in [("D1", "south"), ("W1", "west"), ("W2", "east")]:
    o = bpy.data.objects["SHELL_wall-" + wallname]
    misses = []
    probes = 0
    if ident == "D1":
        for i in range(25):
            x = 5.401 + (3.198 * i / 24)
            for z in (0.001, 0.005, 0.025, 0.15, 0.75, 1.5, 2.5, 2.999):
                probes += 1
                if ray(o, (x, -0.5, z), (0, 1, 0)):
                    misses.append([x, z])
        border = [ray(o, (x, -0.5, 1.5), (0, 1, 0)) for x in (5.399, 8.601)]
        border.append(ray(o, (7, -0.5, 3.001), (0, 1, 0)))
    else:
        start = -0.5 if ident == "W1" else 14.5
        direction = (1, 0, 0) if ident == "W1" else (-1, 0, 0)
        for i in range(17):
            y = 3.801 + (2.398 * i / 16)
            for z in (1.301, 1.5, 2.2, 2.9, 3.099):
                probes += 1
                if ray(o, (start, y, z), direction):
                    misses.append([y, z])
        border = [ray(o, (start, y, 2.2), direction) for y in (3.799, 6.201)]
        border += [ray(o, (start, 5, z), direction) for z in (1.299, 3.101)]
    info = meshinfo(o)
    openings.append(
        {
            "id": ident,
            "wall": o.name,
            "clearProbes": probes - len(misses),
            "totalProbes": probes,
            "blockedSamples": misses,
            "outsideBordersSolid": all(border),
            "solver": o.get("boolean_solver"),
            "operation": o.get("boolean_operation"),
            "applied": o.get("boolean_applied"),
            "nonManifoldEdges": info["nonManifoldEdges"],
            "dimensionsMeters": list(o.get("opening_dimensions_m", [])),
            "passed": not misses
            and all(border)
            and info["nonManifoldEdges"] == 0
            and o.get("boolean_solver") == "EXACT"
            and o.get("boolean_operation") == "DIFFERENCE",
        }
    )
layout = read("room-layout.json")
props = {a["id"]: a for a in read("props.json")["assets"]}
support = []
parity = []
scales = []
for ins in layout["instances"]:
    ident = ins["id"]
    o = bpy.data.objects["PROP_" + ident]
    low, high = bbox(o)
    key = ins["support"]
    if key == "floor":
        base = bpy.data.objects["SHELL_floor"]
        center = Vector(((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, 0.5))
        hit, pos, *_ = base.ray_cast(
            base.matrix_world.inverted() @ center, (0, 0, -1), distance=1.2
        )
        assert hit
        level = (base.matrix_world @ pos).z
        gap = low[2] - level
    elif key.startswith("shelf-"):
        base = bpy.data.objects["WineRack_Shelf_" + key[-1]]
        level = bbox(base)[1][2]
        gap = low[2] - level
    elif key.startswith("table-"):
        base = bpy.data.objects["PROP_" + key]
        level = bbox(base)[1][2]
        gap = low[2] - level
    else:
        base = bpy.data.objects["Suspension_" + ident]
        level = bbox(base)[0][2]
        gap = level - high[2]
    a, b = bbox(base)
    overlaps = (
        min(high[0], b[0]) >= max(low[0], a[0]) - 0.001
        and min(high[1], b[1]) >= max(low[1], a[1]) - 0.001
    )
    support.append(
        {
            "instanceId": ident,
            "support": key,
            "gapMeters": gap,
            "passed": abs(gap) <= 0.005 and overlaps,
        }
    )
    expected = ins["worldBoundsMeters"]
    delta = max(abs(low[k] - expected["min"][k]) for k in range(3))
    delta = max(delta, max(abs(high[k] - expected["max"][k]) for k in range(3)))
    parity.append(
        {"instanceId": ident, "maximumBoundsDifferenceMeters": delta, "passed": delta < 0.00002}
    )
    actual = [high[k] - low[k] for k in range(3)]
    target = props[ins["assetId"]]["dimensionsMeters"]
    err = max(abs(actual[k] - target[k]) for k in range(3))
    scales.append(
        {
            "instanceId": ident,
            "dimensionsMeters": actual,
            "declaredDimensionsMeters": target,
            "maximumErrorMeters": err,
            "uniformScale": o.get("uniform_scale"),
            "passed": err < 0.00005 and o.get("scale_policy") == "uniform-height",
        }
    )
mesh_objects = [o for o in scene.objects if o.type == "MESH" and not o.hide_render]
shell = [
    {"object": o.name, **meshinfo(o)}
    for o in bpy.data.collections["Shell"].objects
    if o.type == "MESH"
]
# Measure a 1.2 m circulation corridor against actual prop and chair bounds.
obstacles = []
for o in scene.objects:
    if (
        o.type == "MESH"
        and not o.hide_render
        and (o.name.startswith("PROP_") or any(c.name == "Seating" for c in o.users_collection))
    ):
        lo, hi = bbox(o)
        if lo[2] < 1.85 and hi[2] > 0.05:
            obstacles.append((o.name, lo, hi))
path = layout["navigation"]["entryPolylineXY"]
clearance = 1e9
nearest = None
for a, b in zip(path, path[1:]):
    distance = math.dist(a, b)
    steps = max(2, int(distance / 0.04))
    for i in range(steps + 1):
        x = a[0] + (b[0] - a[0]) * i / steps
        y = a[1] + (b[1] - a[1]) * i / steps
        for name, lo, hi in obstacles:
            dx = max(lo[0] - x, 0, x - hi[0])
            dy = max(lo[1] - y, 0, y - hi[1])
            d = math.hypot(dx, dy)
            if d < clearance:
                clearance = d
                nearest = {"object": name, "at": [x, y]}
characters = [
    o.name for o in scene.objects if o.type == "ARMATURE" or o.name.startswith("SHOWCASE")
]
settings = {
    "engine": scene.render.engine,
    "device": scene.cycles.device,
    "samples": scene.cycles.samples,
    "denoiser": scene.cycles.denoiser,
    "resolution": [scene.render.resolution_x, scene.render.resolution_y],
    "camera": scene.camera.name,
    "mainSceneCharacterCount": len(characters),
    "sponsorLocked": scene.get("sponsorLocked"),
}
result = {
    "schema": "game-room.independent-form-geometry.v1",
    "blend": str(P / "fenzhou-tavern.blend"),
    "openings": openings,
    "support": support,
    "floorPlanParity": parity,
    "scale": scales,
    "shell": shell,
    "circulation": {
        "polyline": path,
        "minimumCenterlineToDressingMeters": clearance,
        "clearWidthMeters": clearance * 2,
        "nearest": nearest,
        "passed": clearance >= 0.60,
    },
    "settings": settings,
    "visibleMeshes": len(mesh_objects),
    "triangles": sum(meshinfo(o)["triangles"] for o in mesh_objects),
    "charactersInMainScene": characters,
}
result["passed"] = (
    all(o["passed"] for o in openings + support + parity + scales)
    and all(o["nonManifoldEdges"] == 0 for o in shell)
    and not characters
    and clearance >= 0.60
    and settings["engine"] == "CYCLES"
    and settings["device"] == "GPU"
    and settings["samples"] == 64
    and settings["denoiser"] == "OPENIMAGEDENOISE"
)
# Independently test imported props against all visible structural/dressing meshes.
props = [o for o in mesh_objects if o.name.startswith("PROP_")]
architectural = [
    o
    for o in scene.objects
    if o.type in {"MESH", "CURVE", "FONT"}
    and not o.hide_render
    and not o.name.startswith("PROP_")
    and not o.get("is_volume_domain")
]
trees = {}
collisions = []
tested = 0
for prop in props:
    a, b = bbox(prop)
    for other in architectural:
        c, d = bbox(other)
        if not all(min(b[k], d[k]) - max(a[k], c[k]) > 0.001 for k in range(3)):
            continue
        tested += 1
        for obj in (prop, other):
            if obj.name not in trees:
                ev = obj.evaluated_get(dg)
                me = ev.to_mesh()
                trees[obj.name] = BVHTree.FromPolygons(
                    [ev.matrix_world @ v.co for v in me.vertices],
                    [list(p.vertices) for p in me.polygons],
                )
                ev.to_mesh_clear()
        hits = trees[prop.name].overlap(trees[other.name])
        if hits:
            collisions.append(
                {"instance": prop.name, "other": other.name, "trianglePairs": len(hits)}
            )
lamps = []
for prop in props:
    if prop.get("asset_id") != "palace-lantern":
        continue
    low, high = bbox(prop)
    ident = prop.get("instance_id")
    suspension = bpy.data.objects["Suspension_" + ident]
    sl, sh = bbox(suspension)
    light = bpy.data.objects["Warm_" + ident]
    lamps.append(
        {
            "instanceId": ident,
            "suspensionGapMeters": sl[2] - high[2],
            "ceilingContactMeters": sh[2] - bbox(bpy.data.objects["SHELL_ceiling"])[0][2],
            "lightInsideBounds": all(low[k] <= light.location[k] <= high[k] for k in range(3)),
            "passed": abs(sl[2] - high[2]) <= 0.001
            and abs(sh[2] - bbox(bpy.data.objects["SHELL_ceiling"])[0][2]) <= 0.001
            and all(low[k] <= light.location[k] <= high[k] for k in range(3)),
        }
    )
seats = []
for seat in [o for o in mesh_objects if o.name.endswith("_Seat")]:
    prefix = seat.name[:-5]
    back = bpy.data.objects[prefix + "_TopRail"]
    table = bpy.data.objects["PROP_" + seat.name.split("_seat")[0]]
    a = Vector((seat.location.x - back.location.x, seat.location.y - back.location.y))
    b = Vector((table.location.x - seat.location.x, table.location.y - seat.location.y))
    dot = a.normalized().dot(b.normalized())
    seats.append({"seat": seat.name, "inwardDot": dot, "passed": dot > 0.99})
cam = scene.camera
result["structuralCollisionSweep"] = {
    "broadPhaseCandidatePairs": tested,
    "collisionPairs": collisions,
    "maximumIgnoredContactDepthMeters": 0.001,
    "passed": not collisions,
}
result["lanternMounts"] = lamps
result["seating"] = seats
result["settings"].update(
    {
        "cameraLensMm": cam.data.lens,
        "cameraHorizontalFovDegrees": math.degrees(cam.data.angle_x),
        "cameraSensorVerticalFovDegrees": math.degrees(cam.data.angle_y),
        "cameraVerticalFovDegrees": math.degrees(
            2
            * math.atan(
                math.tan(cam.data.angle_x / 2)
                * scene.render.resolution_y
                / scene.render.resolution_x
            )
        ),
        "exposure": scene.view_settings.exposure,
        "mainSceneArmatureDatablocks": len(bpy.data.armatures),
    }
)
result["passed"] = (
    result["passed"]
    and not collisions
    and all(x["passed"] for x in lamps + seats)
    and len(lamps) == 4
    and len(seats) == 12
    and len(bpy.data.armatures) == 0
    and abs(cam.data.lens - 16.5) < 0.001
)
result["schema"] = "game-room.independent-form-geometry.v2"
(P / "geometry-verification.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
print(
    "INDEPENDENT_GEOMETRY "
    + json.dumps(
        {
            "passed": result["passed"],
            "openings": [
                {
                    "id": x["id"],
                    "passed": x["passed"],
                    "clearProbes": x["clearProbes"],
                    "totalProbes": x["totalProbes"],
                }
                for x in openings
            ],
            "supportPassed": sum(x["passed"] for x in support),
            "planParityPassed": sum(x["passed"] for x in parity),
            "scalePassed": sum(x["passed"] for x in scales),
            "circulation": result["circulation"],
            "settings": settings,
            "triangles": result["triangles"],
        }
    )
)

if not result["passed"]:
    raise RuntimeError("Independent geometry failed, inspect geometry-verification.json")
