"""Bake resident scalp textures from the two existing local visitor GLBs."""
import json
import struct
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image


def read_face(path):
    data = path.read_bytes()
    json_size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + json_size])
    binary = data[28 + json_size:]
    skin = next(node for node in doc["nodes"] if node["name"] == "skin")
    primitive = doc["meshes"][skin["mesh"]]["primitives"][0]

    def accessor(index):
        entry = doc["accessors"][index]
        view = doc["bufferViews"][entry["bufferView"]]
        offset = view.get("byteOffset", 0) + entry.get("byteOffset", 0)
        dtype = {5123: "<u2", 5125: "<u4", 5126: "<f4"}[entry["componentType"]]
        count = entry["count"]
        columns = {"VEC3": 3, "VEC2": 2, "SCALAR": 1}[entry["type"]]
        return np.frombuffer(binary, dtype, count * columns, offset).reshape(count, columns)

    attrs = primitive["attributes"]
    material = doc["materials"][primitive["material"]]["pbrMetallicRoughness"]
    texture = doc["textures"][material["baseColorTexture"]["index"]]
    image_view = doc["bufferViews"][doc["images"][texture["source"]]["bufferView"]]
    start = image_view.get("byteOffset", 0)
    image = Image.open(BytesIO(binary[start:start + image_view["byteLength"]])).convert("RGB")
    triangles = accessor(primitive["indices"]).reshape(-1, 3)
    return accessor(attrs["POSITION"]), accessor(attrs["TEXCOORD_0"]), triangles, image


def head_coordinates(points, uv, triangles, width, height):
    # glTF's image origin is at the top, matching PIL. A narrow overlap at
    # triangle edges fills subpixel gaps along UV islands.
    uv = uv * [width, height]
    ys, xs = np.indices((height, width))
    head = np.full((height, width, 3), np.nan, dtype=np.float32)
    for indices in triangles:
        a, b, c = uv[indices]
        x, y = np.maximum(0, np.floor(np.min([a, b, c], 0) - 1).astype(int))
        end_x, end_y = np.minimum([width, height], np.ceil(np.max([a, b, c], 0) + 1).astype(int))
        e, f = b - a, c - a
        determinant = e[0] * f[1] - e[1] * f[0]
        if abs(determinant) < 1e-5 or x >= end_x or y >= end_y:
            continue
        tile = np.s_[y:end_y, x:end_x]
        gx = xs[tile] + .5 - a[0]
        gy = ys[tile] + .5 - a[1]
        u = (gx*f[1] - gy*f[0])/determinant
        v = (e[0]*gy - e[1]*gx)/determinant
        mask = (u >= -.02) & (v >= -.02) & (u + v <= 1.02)
        pa, pb, pc = points[indices]
        head[tile][mask] = pa + u[mask, None]*(pb-pa) + v[mask, None]*(pc-pa)
    return head.transpose(2, 0, 1)


def smooth(low, high, value):
    weight = np.clip((value-low)/(high-low), 0, 1)
    return weight**2 * (3-2*weight)


def bake(sex):
    folder = Path(__file__).resolve().parents[1] / "characters"
    points, uv, triangles, image = read_face(folder / f"visitor-{sex}.glb")
    base = np.array(image)
    x, y, z = head_coordinates(points, uv, triangles, image.width, image.height)
    side = np.abs(x)
    # Clear the brow, follow the temples, preserve the outer ear, and return
    # to the nape. Head-space coordinates produce the same hairline at UV seams.
    edge = -.059 + .117*smooth(-.07, .094, z) + .021*smooth(.048, .087, side)*(1-smooth(.042, .085, z))
    ear = smooth(.064, .087, side)*(1-smooth(-.034, .014, y))*smooth(-.056, -.028, z)*(1-smooth(.008, .033, z))
    grain = np.random.default_rng(731).normal(size=(image.height, image.width))
    skin = np.array([188, 150, 130]) + (.9*grain + 3*np.sin(27*x) + 3*np.sin(25*z))[..., None]
    shaved = (1-.10*(1-smooth(.002, .038, y-edge)))[..., None]*skin
    angle = np.arctan2(x, z+.02)
    sweep = angle*79 + 19*y + 12*np.sin(angle) + 2*np.sin(3*angle+13*y)
    fibre = 2.1*grain + 4.2*np.cos(sweep) + 2*np.cos(sweep*1.6) + 3*np.sin(3*angle)
    tied_mask = smooth(-.002, .001, y-edge)*(1-ear)
    styles = [
        ("tonsure", shaved, smooth(-.011, .005, y-edge)*(1-ear)),
        ("tied", np.array([41, 32, 27]) + fibre[..., None], tied_mask),
        ("silver", np.array([80, 72, 65]) + 1.8*fibre[..., None], tied_mask),
    ]
    for name, colour, alpha in styles:
        alpha = np.nan_to_num(alpha)[..., None]
        final = base*(1-alpha) + np.nan_to_num(colour)*alpha
        output = Image.fromarray(np.rint(np.clip(final, 0, 255)).astype(np.uint8))
        output.save(folder / "cast" / f"{sex}-{name}.webp", quality=89, method=6)


if __name__ == "__main__":
    for sex in ("male", "female"):
        bake(sex)
