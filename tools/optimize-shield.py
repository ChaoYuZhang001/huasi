"""Rebuild models/road/shield.glb with a clean low-poly woven rattan dome.

Preserves the exact embedded rattan texture, materials, node hierarchy, wood
rack/grip ('木托'), pivot and 65.8 cm diameter bounds while reducing the woven
face from 29,088 over-tessellated torus-coil triangles (~502 KB) down to
~1,700 triangles (< 50 KB), matching sabre/sword/staff asset budgets.
"""
import json
import math
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHIELD = ROOT / 'models/road/shield.glb'


def read_glb(path):
    raw = path.read_bytes()
    magic, ver, _ = struct.unpack_from('<4sII', raw, 0)
    assert magic == b'glTF' and ver == 2
    jlen, jtype = struct.unpack_from('<I4s', raw, 12)
    assert jtype == b'JSON'
    gltf = json.loads(raw[20:20 + jlen])
    boff = 20 + jlen
    blen, btype = struct.unpack_from('<I4s', raw, boff)
    assert btype == b'BIN\x00'
    return gltf, raw[boff + 8:boff + 8 + blen]


def extract_accessor_bytes(gltf, blob, acc_idx):
    acc = gltf['accessors'][acc_idx]
    bv = gltf['bufferViews'][acc['bufferView']]
    off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    return blob[off:off + bv['byteLength']]


def build_rattan_face():
    """Build concentric ribbed rattan shield dome + dark binding rings + boss."""
    cy = 0.47
    r_max = 0.329
    seg_a = 32

    def dome_z(r):
        # Smooth convex rattan dome matching original z in [0.056, 0.156].
        t = r / r_max
        return 0.156 - 0.092 * (t * t)

    verts = []
    uvs = []
    idx_dark = []
    idx_rattan = []

    def add_ring_strip(r0, z0, r1, z1, u_scale, v0, v1, target_idx):
        base = len(verts)
        for i in range(seg_a + 1):
            a = 2.0 * math.pi * i / seg_a
            ca, sa = math.cos(a), math.sin(a)
            verts.append((r0 * ca, cy + r0 * sa, z0))
            uvs.append((i / seg_a * u_scale, v0))
            verts.append((r1 * ca, cy + r1 * sa, z1))
            uvs.append((i / seg_a * u_scale, v1))
        for i in range(seg_a):
            k = base + i * 2
            target_idx.extend([k, k + 1, k + 2, k + 2, k + 1, k + 3])

    # 1. Ribbed front woven rattan shell (11 concentric ridges + rim lip).
    rings = [
        (0.042, 0.000), (0.068, 0.008), (0.095, 0.001), (0.124, 0.009),
        (0.152, 0.001), (0.181, 0.009), (0.210, 0.001), (0.239, 0.009),
        (0.268, 0.001), (0.296, 0.008), (0.318, 0.004), (0.329, -0.008),
        (0.324, -0.014), (0.300, -0.012)
    ]
    for j in range(len(rings) - 1):
        r0, dz0 = rings[j]
        r1, dz1 = rings[j + 1]
        z0 = dome_z(r0) + dz0
        z1 = dome_z(r1) + dz1
        add_ring_strip(r0, z0, r1, z1, 6.0, j / len(rings) * 3.0, (j + 1) / len(rings) * 3.0, idx_rattan)

    # Smooth recessed rear face so shield looks solid from behind when worn.
    rear_rings = [0.300, 0.210, 0.120, 0.030]
    for j in range(len(rear_rings) - 1):
        r0, r1 = rear_rings[j], rear_rings[j + 1]
        add_ring_strip(r0, dome_z(r0) - 0.014, r1, dome_z(r1) - 0.012, 4.0, 0.0, 1.0, idx_rattan)

    # 2. Dark rattan central boss + 3 concentric binding hoops (prim0 / mat 0).
    boss_profile = [
        (0.0001, 0.1785), (0.018, 0.176), (0.034, 0.168), (0.046, 0.156)
    ]
    for j in range(len(boss_profile) - 1):
        r0, z0 = boss_profile[j]
        r1, z1 = boss_profile[j + 1]
        add_ring_strip(r0, z0, r1, z1, 3.0, 0.0, 0.5, idx_dark)

    # Three raised dark binding coils matching original r in [0.09, 0.285].
    for r_mid in (0.105, 0.195, 0.282):
        half_w = 0.0085
        zm = dome_z(r_mid)
        profile = [
            (r_mid - half_w, zm + 0.002),
            (r_mid, zm + 0.0115),
            (r_mid + half_w, zm + 0.002),
        ]
        for j in range(len(profile) - 1):
            add_ring_strip(profile[j][0], profile[j][1], profile[j + 1][0], profile[j + 1][1],
                           6.0, 0.0, 0.5, idx_dark)

    return verts, uvs, idx_dark, idx_rattan


def write_optimized(path):
    gltf, blob = read_glb(path)

    # Extract embedded PNG image and mesh[1] ('木托') verbatim.
    img_bv = gltf['bufferViews'][gltf['images'][0]['bufferView']]
    img_bytes = blob[img_bv.get('byteOffset', 0):img_bv.get('byteOffset', 0) + img_bv['byteLength']]

    m1 = gltf['meshes'][1]
    m1_p0_idx = extract_accessor_bytes(gltf, blob, m1['primitives'][0]['indices'])
    m1_p1_idx = extract_accessor_bytes(gltf, blob, m1['primitives'][1]['indices'])
    m1_uv = extract_accessor_bytes(gltf, blob, m1['primitives'][0]['attributes']['TEXCOORD_0'])
    m1_pos = extract_accessor_bytes(gltf, blob, m1['primitives'][0]['attributes']['POSITION'])
    m1_pos_acc = gltf['accessors'][m1['primitives'][0]['attributes']['POSITION']]
    m1_uv_acc = gltf['accessors'][m1['primitives'][0]['attributes']['TEXCOORD_0']]
    m1_p0_acc = gltf['accessors'][m1['primitives'][0]['indices']]
    m1_p1_acc = gltf['accessors'][m1['primitives'][1]['indices']]

    verts, uvs, idx_dark, idx_rattan = build_rattan_face()
    assert len(verts) < 65535

    pos_bytes = b''.join(struct.pack('<3f', *v) for v in verts)
    uv_bytes = b''.join(struct.pack('<2f', *u) for u in uvs)
    dark_bytes = struct.pack(f'<{len(idx_dark)}H', *idx_dark)
    rattan_bytes = struct.pack(f'<{len(idx_rattan)}H', *idx_rattan)

    vmin = [min(v[k] for v in verts) for k in range(3)]
    vmax = [max(v[k] for v in verts) for k in range(3)]

    buf = bytearray()
    views = []

    def push_view(data, target=None):
        while len(buf) % 4:
            buf.append(0)
        v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(data)}
        if target:
            v['target'] = target
        views.append(v)
        buf.extend(data)
        return len(views) - 1

    bv_img = push_view(img_bytes)
    bv_m0_dark = push_view(dark_bytes, 34963)
    bv_m0_uv = push_view(uv_bytes, 34962)
    bv_m0_pos = push_view(pos_bytes, 34962)
    bv_m0_rat = push_view(rattan_bytes, 34963)
    bv_m1_p0 = push_view(m1_p0_idx, 34963)
    bv_m1_uv = push_view(m1_uv, 34962)
    bv_m1_pos = push_view(m1_pos, 34962)
    bv_m1_p1 = push_view(m1_p1_idx, 34963)
    while len(buf) % 4:
        buf.append(0)

    accessors = [
        {'bufferView': bv_m0_dark, 'componentType': 5123, 'count': len(idx_dark), 'type': 'SCALAR'},
        {'bufferView': bv_m0_uv, 'componentType': 5126, 'count': len(uvs), 'type': 'VEC2'},
        {'bufferView': bv_m0_pos, 'componentType': 5126, 'count': len(verts), 'type': 'VEC3', 'min': vmin, 'max': vmax},
        {'bufferView': bv_m0_rat, 'componentType': 5123, 'count': len(idx_rattan), 'type': 'SCALAR'},
        {'bufferView': bv_m1_p0, 'componentType': m1_p0_acc['componentType'], 'count': m1_p0_acc['count'], 'type': 'SCALAR'},
        {'bufferView': bv_m1_uv, 'componentType': m1_uv_acc['componentType'], 'count': m1_uv_acc['count'], 'type': 'VEC2'},
        {'bufferView': bv_m1_pos, 'componentType': m1_pos_acc['componentType'], 'count': m1_pos_acc['count'], 'type': 'VEC3', 'min': m1_pos_acc['min'], 'max': m1_pos_acc['max']},
        {'bufferView': bv_m1_p1, 'componentType': m1_p1_acc['componentType'], 'count': m1_p1_acc['count'], 'type': 'SCALAR'},
    ]

    out = {
        'asset': gltf['asset'],
        'scene': gltf.get('scene', 0),
        'scenes': gltf['scenes'],
        'nodes': gltf['nodes'],
        'materials': gltf['materials'],
        'textures': gltf['textures'],
        'samplers': gltf.get('samplers', []),
        'images': [{'bufferView': bv_img, 'mimeType': gltf['images'][0]['mimeType']}],
        'meshes': [
            {
                'name': gltf['meshes'][0]['name'],
                'primitives': [
                    {'attributes': {'POSITION': 2, 'TEXCOORD_0': 1}, 'indices': 0, 'material': 0},
                    {'attributes': {'POSITION': 2, 'TEXCOORD_0': 1}, 'indices': 3, 'material': 1},
                ],
            },
            {
                'name': m1['name'],
                'primitives': [
                    {'attributes': {'POSITION': 6, 'TEXCOORD_0': 5}, 'indices': 4, 'material': m1['primitives'][0]['material']},
                    {'attributes': {'POSITION': 6, 'TEXCOORD_0': 5}, 'indices': 7, 'material': m1['primitives'][1]['material']},
                ],
            },
        ],
        'accessors': accessors,
        'bufferViews': views,
        'buffers': [{'byteLength': len(buf)}],
    }

    jbytes = json.dumps(out, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    while len(jbytes) % 4:
        jbytes += b' '
    total = 12 + 8 + len(jbytes) + 8 + len(buf)
    header = struct.pack('<4sII', b'glTF', 2, total)
    jchunk = struct.pack('<I4s', len(jbytes), b'JSON') + jbytes
    bchunk = struct.pack('<I4s', len(buf), b'BIN\x00') + bytes(buf)
    path.write_bytes(header + jchunk + bchunk)

    tris = (len(idx_dark) + len(idx_rattan) + m1_p0_acc['count'] + m1_p1_acc['count']) // 3
    print(f'Optimized {path.name}: {tris} triangles, {path.stat().st_size} bytes')


if __name__ == '__main__':
    write_optimized(SHIELD)
