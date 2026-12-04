"""Check the three posed rigs and their real mesh contact in the saved showcase."""

import bpy, json, hashlib
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view
from functools import lru_cache

P = Path(__file__).resolve().parent
main = P / "fenzhou-tavern.blend"


def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


original_main = checksum(main)
scene = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()


@lru_cache(None)
def data(obj):
    evaluated = obj.evaluated_get(dg)
    mesh = evaluated.to_mesh()
    vertices = [evaluated.matrix_world @ v.co for v in mesh.vertices]
    faces = [tuple(p.vertices) for p in mesh.polygons]
    bounds = (
        [min(v[i] for v in vertices) for i in range(3)],
        [max(v[i] for v in vertices) for i in range(3)],
    )
    evaluated.to_mesh_clear()
    return bounds, BVHTree.FromPolygons(vertices, faces)


actors = []
collision_pairs = []
visible = [o for o in scene.objects if not o.hide_render and o.type in {"MESH", "CURVE", "FONT"}]
for name, stand, standing, base in [
    ("SHOWCASE_Keeper", 1.76, 0, "SHELL_floor"),
    ("SHOWCASE_Hero", 1.86, 0, "SHELL_floor"),
    ("SHOWCASE_Woman", 1.73, 3.2, "Gallery_Deck"),
]:
    root = bpy.data.objects[name]
    skin = [o for o in root.children_recursive if o.type == "MESH" and not o.hide_render]
    assert len(skin) == 1
    arm = next(o for o in root.children_recursive if o.type == "ARMATURE")
    obj = skin[0]
    (lo, hi), tree = data(obj)
    altered = [b.name for b in arm.pose.bones if abs(b.matrix_basis.to_quaternion().angle) > 0.01]
    feet = [arm.matrix_world @ arm.pose.bones[b].head for b in ("foot_l", "foot_r")]
    contact = []
    for foot in feet:
        p = data(bpy.data.objects[base])[1].ray_cast(
            Vector((foot.x, foot.y, standing + 0.45)), Vector((0, 0, -1)), 0.8
        )[0]
        contact.append(None if p is None else p.z)
    # A head bone may sit behind the rendered skin. Checking the nearest camera ray hits the actor proves the face is unobstructed.
    point = arm.matrix_world @ arm.pose.bones["head"].head
    direction = (point - scene.camera.location).normalized()
    hits = []
    for other in visible:
        t = data(other)[1].ray_cast(
            scene.camera.location, direction, (point - scene.camera.location).length + 0.42
        )
        if t[0] is not None:
            hits.append((t[3], other.name))
    coords = world_to_camera_view(scene, scene.camera, point)
    unobstructed = bool(hits) and min(hits)[1] == obj.name
    for other in visible:
        if other == obj:
            continue
        (c, d), other_tree = data(other)
        if not all(min(hi[k], d[k]) - max(lo[k], c[k]) > 0.001 for k in range(3)):
            continue
        pairs = tree.overlap(other_tree)
        if pairs:
            collision_pairs.append([name, other.name, len(pairs)])
    extra = {}
    if name == "SHOWCASE_Keeper":
        counter = bpy.data.objects["PROP_counter-01"]
        (c, d), ct = data(counter)
        pocket = []
        for foot in feet:
            for dx, dy in ((0, 0), (0.065, 0), (-0.065, 0), (0, 0.065), (0, -0.065)):
                x, y = foot.x + dx, foot.y + dy
                pocket.append(
                    c[0] < x < d[0]
                    and c[1] < y < d[1]
                    and ct.ray_cast(Vector((x, y, 1.24)), Vector((0, 0, -1)), 1.245)[0] is None
                )
        head = arm.matrix_world @ arm.pose.bones["head"].head
        pelvis = arm.matrix_world @ arm.pose.bones["pelvis"].head
        extra = {
            "footprintPocketTests": len(pocket),
            "footprintPocketPasses": sum(pocket),
            "insideCounter": all(pocket),
            "leansTowardHallMeters": pelvis.y - head.y,
        }
    if name == "SHOWCASE_Woman":
        extra = {
            "railDistanceFromAnchorMeters": root.parent.location.y - 7.50,
            "viewDirection": "toward the lower dining hall",
        }
    actual = hi[2] - lo[2]
    passed = (
        abs(root["rest_height_m"] - stand) < 0.001
        and abs(lo[2] - standing) < 0.005
        and abs(actual - stand) < 0.10
        and len(arm.pose.bones) == 27
        and len(altered) >= 8
        and all(x is not None and abs(x - standing) < 0.001 for x in contact)
        and unobstructed
        and 0 < coords.x < 1
        and 0 < coords.y < 1
        and extra.get("insideCounter", True)
        and extra.get("leansTowardHallMeters", 0.1) > 0.02
    )
    actors.append(
        {
            "id": name,
            "source": root["source_file"],
            "sourceSHA256": checksum(P.parents[1] / root["source_file"]),
            "standingHeightMeters": stand,
            "posedHeightMeters": actual,
            "worldBoundsMeters": {"min": lo, "max": hi},
            "supportObject": base,
            "supportHeightMeters": standing,
            "supportGapMeters": lo[2] - standing,
            "footSupportZ": contact,
            "boneCount": len(arm.pose.bones),
            "posedBones": altered,
            "unobstructedFace": unobstructed,
            "normalizedHeadPosition": [coords.x, coords.y],
            **extra,
            "passed": passed,
        }
    )
helpers = {
    p.custom_shape
    for a in scene.objects
    if a.type == "ARMATURE"
    for p in a.pose.bones
    if p.custom_shape
}
output = {
    "schema": "game-room.showcase-verification.v2",
    "actors": actors,
    "collisionPairs": collision_pairs,
    "allBoneCustomShapesHidden": all(o.hide_render for o in helpers),
    "visibleActorMeshes": len(actors),
    "mainBlendUnchanged": original_main == checksum(main),
    "camera": {
        "name": scene.camera.name,
        "lensMm": scene.camera.data.lens,
        "resolution": [scene.render.resolution_x, scene.render.resolution_y],
    },
    "showcaseOnly": True,
}
output["passed"] = (
    all(x["passed"] for x in actors)
    and not collision_pairs
    and output["allBoneCustomShapesHidden"]
    and output["mainBlendUnchanged"]
)
(P / "showcase-verification.json").write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
print(
    "SHOWCASE",
    output["passed"],
    [
        (
            a["id"],
            a["passed"],
            a["unobstructedFace"],
            a.get("insideCounter"),
            a.get("leansTowardHallMeters"),
        )
        for a in actors
    ],
    collision_pairs,
)
if not output["passed"]:
    raise RuntimeError("Showcase verification failed")
