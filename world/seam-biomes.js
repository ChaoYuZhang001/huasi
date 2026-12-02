// Procedural wonder belts that stitch the authored mountain regions together.
// The paths are generated from C1 cubic centerlines and sampled against the
// same terrain callback used by the open-world builder.  Geometry is deliberately
// lightweight so the belts can be staged with the first playable chunk.

export const SEAM_BIOMES = Object.freeze([
  Object.freeze({
    id: 'mist-bridge-waterfall',
    title: '雾桥悬瀑 · 摩崖长廊',
    from: 'town',
    to: 'temple',
    width: 15,
    kind: 'waterfall',
    featureKeys: Object.freeze(['double-arch-aqueduct', 'waterfall', 'waterfall-pool', 'whitewater-foam', 'thousand-buddha-grotto', 'water-curtain-cave', 'tea-horse-steps']),
    controls: Object.freeze([[72, 13, 38], [168, 25, -235]])
  }),
  Object.freeze({
    id: 'red-cliff-ice-gate',
    title: '赤壁冰门 · 铁索云廊峡',
    from: 'huashan',
    to: 'kunlun',
    width: 13,
    kind: 'ice-chain',
    featureKeys: Object.freeze(['danxia-ice-transition', 'iron-chain-bridge', 'wind-carved-arch', 'cliff-tablet']),
    controls: Object.freeze([[-302, 30, -450], [-530, 58, -414]])
  })
]);

const FALLBACK_ANCHORS = Object.freeze({
  town: Object.freeze([0, 0, 220]),
  temple: Object.freeze([110, 25, -450]),
  huashan: Object.freeze([-120, 22, -390]),
  kunlun: Object.freeze([-720, 72, -430])
});

function anchorFor(id, settlementSpawns) {
  const a = settlementSpawns?.[id];
  if (Array.isArray(a) && a.length >= 3 && a.every(Number.isFinite)) return [a[0], a[1], a[2]];
  return [...(FALLBACK_ANCHORS[id] || [0, 0, 0])];
}

function cubic(a, b, c, d, t) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}

function cubicPoint(p0, p1, p2, p3, t) {
  return [
    cubic(p0[0], p1[0], p2[0], p3[0], t),
    cubic(p0[1], p1[1], p2[1], p3[1], t),
    cubic(p0[2], p1[2], p2[2], p3[2], t)
  ];
}

function finiteFloor(floorAt, x, z, fallback) {
  if (typeof floorAt !== 'function') return fallback;
  const y = floorAt(x, z, fallback + 24);
  return Number.isFinite(y) ? y : fallback;
}

/**
 * Return a smooth centerline sample for a seam.  This pure helper is useful to
 * tests and to streaming systems that need the seam's height before its mesh
 * has been created.
 */
export function sampleSeamPoint(seam, settlementSpawns, floorAt, t) {
  const def = typeof seam === 'string' ? SEAM_BIOMES.find(item => item.id === seam) : seam;
  if (!def) return null;
  const p0 = anchorFor(def.from, settlementSpawns);
  const p3 = anchorFor(def.to, settlementSpawns);
  const controls = def.controls || [p0, p3];
  const p1 = controls[0] || p0;
  const p2 = controls[1] || p3;
  const clamped = Math.max(0, Math.min(1, Number(t) || 0));
  const point = cubicPoint(p0, p1, p2, p3, clamped);
  point[1] = finiteFloor(floorAt, point[0], point[2], point[1]) + 0.22;
  return point;
}

function makeSmoothPath(def, settlementSpawns, floorAt, segments = 32) {
  const p0 = anchorFor(def.from, settlementSpawns);
  const p3 = anchorFor(def.to, settlementSpawns);
  const p1 = def.controls?.[0] || p0;
  const p2 = def.controls?.[1] || p3;
  const raw = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = cubicPoint(p0, p1, p2, p3, t);
    p[1] = finiteFloor(floorAt, p[0], p[2], p[1]);
    raw.push(p);
  }
  // A short weighted filter removes isolated terrain triangle steps while the
  // cubic controls preserve a continuous tangent at both ends.
  const points = raw.map((p, i) => {
    if (i === 0 || i === raw.length - 1) return [...p];
    const y = (raw[i - 1][1] + 2 * p[1] + raw[i + 1][1]) / 4;
    return [p[0], y, p[2]];
  });
  return points;
}

function material(THREE, color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.88,
    metalness: options.metalness ?? 0.02,
    transparent: Boolean(options.transparent),
    opacity: options.opacity ?? 1,
    side: THREE.DoubleSide,
    depthWrite: options.depthWrite ?? true
  });
}

function makeRibbon(THREE, points, width, mat, name, yOffset = 0.06) {
  const half = width * 0.5;
  const vertices = [];
  const indices = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dz = next[2] - prev[2];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const nx = -dz * half;
    const nz = dx * half;
    vertices.push(points[i][0] + nx, points[i][1] + yOffset, points[i][2] + nz);
    vertices.push(points[i][0] - nx, points[i][1] + yOffset, points[i][2] - nz);
    if (i < points.length - 1) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.userData.centerline = points;
  mesh.userData.width = width;
  mesh.userData.yOffset = yOffset;
  return mesh;
}

function pathCurve(THREE, points, offsetX = 0, offsetZ = 0, yOffset = 0) {
  const mapped = points.map(p => new THREE.Vector3(p[0] + offsetX, p[1] + yOffset, p[2] + offsetZ));
  return new THREE.CatmullRomCurve3(mapped, false, 'catmullrom', 0.45);
}

// Keep the exposed seam rockwork to a handful of draw calls.  The cliff is
// authored from irregular low-poly stones, then baked into one static mesh so
// it cannot read as a pair of smooth black towers in the distance.
function mergeRockGeometries(THREE, entries) {
  const positions = [];
  const normals = [];
  for (const {geometry, matrix} of entries) {
    const baked = geometry.clone().toNonIndexed();
    baked.applyMatrix4(matrix);
    const p = baked.attributes.position;
    const n = baked.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0);
    }
    baked.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return merged;
}

function lowPolyCliff(THREE, materialRef, rocks) {
  const entries = rocks.map(rock => {
    const geometry = new THREE.DodecahedronGeometry(rock.radius, 0);
    const matrix = new THREE.Matrix4()
      .makeTranslation(rock.x, rock.y, rock.z)
      .multiply(new THREE.Matrix4().makeRotationY(rock.yaw || 0))
      .multiply(new THREE.Matrix4().makeScale(rock.sx || 1, rock.sy || 1, rock.sz || 1));
    return {geometry, matrix};
  });
  const mesh = new THREE.Mesh(mergeRockGeometries(THREE, entries), materialRef);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = 'seam-waterfall-rock-wall';
  mesh.userData.lowPolyCliff = true;
  mesh.userData.rockCount = rocks.length;
  return mesh;
}

function addPiers(THREE, group, points, width, stone, floorAt, count = 6) {
  const step = Math.max(1, Math.floor((points.length - 1) / count));
  for (let i = step; i < points.length - 1; i += step) {
    const p = points[i];
    const next = points[Math.min(points.length - 1, i + 1)];
    const yaw = Math.atan2(next[0] - p[0], next[2] - p[2]);
    for (const side of [-1, 1]) {
      const x = p[0] - Math.sin(yaw) * side * width * 0.34;
      const z = p[2] + Math.cos(yaw) * side * width * 0.34;
      const baseY = finiteFloor(floorAt, x, z, p[1]);
      const height = 4.8;
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 1.05, height, 8), stone);
      pier.position.set(x, baseY + height * 0.5, z);
      pier.rotation.y = yaw;
      pier.castShadow = false;
      pier.receiveShadow = true;
      pier.name = 'seam-stone-pier';
      pier.userData.baseY = baseY;
      group.add(pier);
    }
  }
}

function addArch(THREE, group, point, yaw, scale, stone, floorAt) {
  const baseY = finiteFloor(floorAt, point[0], point[2], point[1]);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(4.0 * scale, 0.48 * scale, 8, 18, Math.PI), stone);
  arch.position.set(point[0], baseY + 2.7 * scale, point[2]);
  // TorusGeometry is already in a vertical XY plane.  Keep x at zero so the
  // arch remains upright while yaw rotates it along the gorge heading.
  arch.rotation.set(0, yaw, 0);
  arch.castShadow = false;
  arch.receiveShadow = true;
  arch.name = 'seam-stone-arch';
  arch.userData.baseY = baseY;
  arch.userData.vertical = true;
  group.add(arch);
}

function addRockSteps(THREE, group, points, floorAt, width, stone, count = 10) {
  const stride = Math.max(1, Math.floor((points.length - 1) / count));
  for (let i = stride; i < points.length - 1; i += stride) {
    const p = points[i];
    const next = points[Math.min(points.length - 1, i + 1)];
    const yaw = Math.atan2(next[0] - p[0], next[2] - p[2]);
    const dx = Math.cos(yaw) * 0.9;
    const dz = Math.sin(yaw) * 0.9;
    const x = p[0] + dx;
    const z = p[2] + dz;
    const baseY = finiteFloor(floorAt, x, z, p[1]);
    const stepHeight = 0.42;
    const step = new THREE.Mesh(new THREE.BoxGeometry(Math.max(2.2, width * 0.82), stepHeight, 3.0), stone);
    step.position.set(x, baseY + stepHeight * 0.5, z);
    step.rotation.y = yaw;
    step.name = 'seam-rock-step';
    step.castShadow = false;
    step.receiveShadow = true;
    step.userData.baseY = baseY;
    step.userData.floorSampled = true;
    group.add(step);
  }
}

function addLowStoneBridge(THREE, group, points, floorAt, stone, index = 7) {
  const start = Math.max(1, index);
  const end = Math.min(points.length - 2, start + 4);
  const segment = points.slice(start, end + 1).map(point => [point[0], finiteFloor(floorAt, point[0], point[2], point[1]) + 0.22, point[2]]);
  const deck = makeRibbon(THREE, segment, 10.6, stone, 'seam-low-arch-bridge-deck', 0);
  deck.castShadow = false;
  deck.userData.lowBridge = true;
  group.add(deck);
  const first = segment[0], last = segment[segment.length - 1];
  const yaw = Math.atan2(last[0] - first[0], last[2] - first[2]);
  const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
  for (const side of [-1, 1]) {
    const railPoints = segment.map(point => new THREE.Vector3(
      point[0] + sideX * side * 4.65,
      point[1] + 0.72,
      point[2] + sideZ * side * 4.65
    ));
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPoints), 10, 0.12, 5, false), stone);
    rail.name = 'seam-low-bridge-stone-rail';
    rail.castShadow = false;
    rail.userData.lowBridge = true;
    group.add(rail);
  }
  const archPoint = segment[Math.floor(segment.length * 0.5)];
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.32, 6, 14, Math.PI), stone);
  arch.position.set(archPoint[0], archPoint[1], archPoint[2]);
  arch.rotation.set(0, yaw, 0);
  arch.name = 'seam-low-arch-bridge';
  arch.castShadow = false;
  arch.userData.baseY = archPoint[1] - 0.22;
  arch.userData.vertical = true;
  group.add(arch);
}

function pathSampleAt(points, t) {
  const scaled = Math.max(0, Math.min(1, t)) * Math.max(1, points.length - 1);
  const index = Math.min(points.length - 2, Math.floor(scaled));
  const k = scaled - index;
  const a = points[index], b = points[index + 1] || a;
  return {
    point: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
    next: b,
    t: Math.max(0, Math.min(1, t))
  };
}

function findHighlandWaterfallAnchor(points, floorAt) {
  let best = null;
  // The waterfall belongs to a dry mountain flank. Search only the authored
  // upper route segment, then sample both side banks before choosing an anchor.
  for (let step = 0; step <= 32; step++) {
    const sample = pathSampleAt(points, 0.55 + (0.25 * step) / 32);
    const yaw = Math.atan2(sample.next[0] - sample.point[0], sample.next[2] - sample.point[2]);
    const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
    for (const side of [-1, 1]) {
      const x = sample.point[0] + sideX * side * 8.6;
      const z = sample.point[2] + sideZ * side * 8.6;
      const y = finiteFloor(floorAt, x, z, sample.point[1]);
      const candidate = {...sample, yaw, side, floorY: y, x, z};
      if (!best || (y >= 4 && best.floorY < 4) || (y >= 4 && y > best.floorY) || (best.floorY < 4 && y > best.floorY)) best = candidate;
    }
  }
  return best || {...pathSampleAt(points, 0.68), yaw: 0, side: 1, floorY: finiteFloor(floorAt, points[0][0], points[0][2], points[0][1]), x: points[0][0], z: points[0][2]};
}

function addWaterfall(THREE, group, points, floorAt, weatherUniforms) {
  const selected = findHighlandWaterfallAnchor(points, floorAt);
  const anchor = selected.point;
  const next = selected.next;
  const yaw = selected.yaw || Math.atan2(next[0] - anchor[0], next[2] - anchor[2]);
  const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
  const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
  const cliffSide = selected.side || 1;
  // `findHighlandWaterfallAnchor` already sampled the selected side bank.
  // Re-applying the lateral offset here would move the entire feature back
  // toward the river and could put the skirt on the old water surface.
  const cliffX = selected.x;
  const cliffZ = selected.z;
  const poolY = Number.isFinite(selected.floorY) ? selected.floorY : finiteFloor(floorAt, cliffX, cliffZ, anchor[1]);
  const embedBottomY = Math.min(poolY, -3.5) - 4.0;
  const rockLayout = [
    [-4.6, 2.2, 3.6, 1.2, 2.8, 1.5], [-1.9, 5.6, 4.8, 1.3, 3.4, 1.8],
    [1.7, 9.4, 5.5, 1.5, 4.1, 2.1], [4.8, 13.0, 4.2, 1.25, 3.8, 1.8],
    [-5.1, 10.8, 3.8, 1.25, 3.2, 1.6], [-2.8, 16.6, 5.3, 1.4, 4.0, 2.0],
    [2.5, 20.2, 4.6, 1.2, 3.8, 1.7], [5.6, 24.0, 3.8, 1.1, 3.4, 1.5],
    [-4.0, 22.8, 3.5, 1.1, 3.0, 1.4], [0.4, 27.0, 4.2, 1.2, 3.5, 1.6]
  ];
  const cliffRocks = [];
  for (const [offset, rise, radius, sx, sy, sz] of rockLayout) {
    const x = cliffX + sideX * offset + forwardX * 1.4;
    const z = cliffZ + sideZ * offset + forwardZ * 1.4;
    const base = finiteFloor(floorAt, x, z, poolY);
    cliffRocks.push({x, y: base + rise, z, radius, sx, sy, sz, yaw: offset * 0.23});
  }
  const ridgeY = Math.max(...cliffRocks.map(rock => rock.y + rock.radius * rock.sy));
  const sheetHeight = Math.max(8, Math.min(30, ridgeY - poolY - 3));
  const sheetWidth = Math.min(8.5, 0.64 * Math.max(...cliffRocks.map(rock => rock.radius * rock.sx)));
  const water = material(THREE, 0x64c9e8, { roughness: 0.18, transparent: true, opacity: 0.44, depthWrite: false });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(sheetWidth, sheetHeight, 2, 10), water);
  sheet.position.set(cliffX + forwardX * 0.2, poolY + sheetHeight * 0.5, cliffZ + forwardZ * 0.2);
  sheet.rotation.set(0, yaw, 0);
  sheet.name = 'seam-waterfall-sheet';
  sheet.userData.flowSpeed = 1.8;
  sheet.userData.baseY = poolY;
  sheet.userData.highlandT = selected.t;
  sheet.userData.ridgeY = ridgeY;
  sheet.userData.topY = poolY + sheetHeight;
  sheet.userData.width = sheetWidth;
  sheet.castShadow = false;
  group.add(sheet);
  const rockWallMat = material(THREE, 0x56635d, { roughness: 0.98 });
  const skirtHeight = Math.max(1, poolY - embedBottomY);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(22, skirtHeight, 16), rockWallMat);
  skirt.position.set(cliffX, embedBottomY + skirtHeight * 0.5, cliffZ + forwardZ * 1.4);
  skirt.name = 'seam-waterfall-cliff-skirt';
  skirt.userData.baseY = embedBottomY;
  skirt.userData.embedBottomY = embedBottomY;
  skirt.userData.highlandT = selected.t;
  skirt.castShadow = false;
  skirt.receiveShadow = true;
  group.add(skirt);
  const wall = lowPolyCliff(THREE, rockWallMat, cliffRocks);
  wall.userData.baseY = poolY;
  wall.userData.embedBottomY = embedBottomY;
  wall.userData.highlandT = selected.t;
  wall.userData.ridgeY = ridgeY;
  wall.userData.floorSampled = true;
  group.add(wall);

  const pool = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 9.1, 0.42, 28), material(THREE, 0x2e6670, { roughness: 0.18, transparent: true, opacity: 0.82, depthWrite: false }));
  pool.position.set(cliffX, poolY + 0.16, cliffZ);
  pool.name = 'seam-waterfall-pool';
  pool.userData.baseY = poolY;
  pool.userData.highlandT = selected.t;
  pool.userData.embedBottomY = embedBottomY;
  group.add(pool);
  const foam = new THREE.Mesh(new THREE.RingGeometry(3.2, 7.4, 28), material(THREE, 0xd8f5f2, { roughness: 0.24, transparent: true, opacity: 0.86, depthWrite: false }));
  foam.position.set(cliffX, poolY + 0.39, cliffZ);
  foam.rotation.x = -Math.PI * 0.5;
  foam.name = 'seam-whitewater-foam';
  foam.userData.baseY = poolY;
  group.add(foam);

  const count = 180;
  const positions = new Float32Array(count * 3);
  const seed = i => {
    const value = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return value - Math.floor(value);
  };
  for (let i = 0; i < count; i++) {
    const x = (seed(i) - 0.5) * 12;
    const y = Math.abs(seed(i + 17)) * Math.max(2, sheetHeight - 1);
    const z = (seed(i + 37) - 0.5) * 2.8;
    positions[i * 3] = cliffX + x;
    positions[i * 3 + 1] = poolY + 1 + y;
    positions[i * 3 + 2] = cliffZ + z;
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ color: 0xbdeeff, size: 0.22, transparent: true, opacity: 0.7, depthWrite: false }));
  spray.name = 'seam-waterfall-spray';
  spray.userData.baseY = poolY;
  group.add(spray);
  group.userData.tick = dt => {
    const speed = (weatherUniforms?.uWindSpeed?.value || 1) * 1.6;
    const arr = sprayGeo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= Math.max(0, dt || 0) * speed * (0.8 + (i % 7) * 0.04);
      if (arr[i * 3 + 1] < poolY + 1) arr[i * 3 + 1] = poolY + sheetHeight - 1;
    }
    sprayGeo.attributes.position.needsUpdate = true;
  };
  return { sheet, spray, cliff: wall, cliffPoint: [cliffX, poolY, cliffZ], side: [sideX * cliffSide, sideZ * cliffSide], yaw, anchor, highlandT: selected.t, ridgeY, embedBottomY };
}

function addCaveEntrance(THREE, group, point, yaw, name, stone, dark, floorAt, embed = {x: 0, z: 0}) {
  const baseY = finiteFloor(floorAt, point[0], point[2], point[1]);
  const portal = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.8, 8, 20, Math.PI), stone);
  portal.position.set(point[0], baseY, point[2]);
  portal.rotation.set(0, yaw, 0);
  portal.name = name;
  portal.castShadow = false;
  portal.receiveShadow = true;
  portal.userData.baseY = baseY;
  portal.userData.embedded = true;
  portal.userData.vertical = true;
  group.add(portal);
  const openingGeometry = new THREE.CircleGeometry(4.45, 20);
  openingGeometry.translate(0, 4.45, 0);
  const opening = new THREE.Mesh(openingGeometry, dark);
  opening.position.set(point[0], baseY, point[2]);
  opening.rotation.set(0, yaw, 0);
  opening.name = `${name}:opening`;
  opening.userData.baseY = baseY;
  opening.userData.embedded = true;
  opening.userData.vertical = true;
  group.add(opening);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.55, 1.25), stone);
  lintel.position.set(point[0], baseY + 8.0, point[2]);
  lintel.rotation.y = yaw;
  lintel.name = `${name}:embedded-lintel`;
  lintel.userData.baseY = baseY;
  lintel.castShadow = false;
  group.add(lintel);
  // The tunnel is a dark inset disc behind the falling water.  It is embedded
  // into the cliff side and has no blocking black box volume on the road.
  const interiorGeometry = new THREE.CircleGeometry(3.85, 18);
  interiorGeometry.translate(0, 3.85, 0);
  const interior = new THREE.Mesh(interiorGeometry, dark);
  interior.position.set(point[0] + embed.x, baseY, point[2] + embed.z);
  interior.rotation.y = yaw;
  interior.name = `${name}:interior`;
  interior.userData.baseY = baseY;
  interior.userData.embedded = true;
  interior.castShadow = false;
  group.add(interior);
}

function addChainBridge(THREE, group, points, floorAt, stone, iron) {
  const mid = Math.floor(points.length * 0.52);
  const p = points[mid];
  const prev = points[Math.max(0, mid - 1)];
  const next = points[Math.min(points.length - 1, mid + 1)];
  const dx = next[0] - prev[0], dz = next[2] - prev[2];
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len, nz = dx / len;
  const offset = 5.2;
  const bridgePoints = points.map(point => {
    const baseY = finiteFloor(floorAt, point[0], point[2], point[1]);
    return [point[0], Math.max(point[1], baseY) + 0.34, point[2]];
  });
  for (const side of [-1, 1]) {
    const railPoints = bridgePoints.map((point, i) => {
      const t = i / (bridgePoints.length - 1);
      const sag = Math.sin(Math.PI * t) * 5.5;
      const x = point[0] + nx * offset * side;
      const z = point[2] + nz * offset * side;
      const baseY = finiteFloor(floorAt, x, z, point[1]);
      return new THREE.Vector3(x, Math.max(point[1], baseY) + 4.0 - sag, z);
    });
    const chain = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPoints), 42, 0.22, 7, false), iron);
    chain.name = 'seam-iron-chain';
    chain.userData.floorSampled = true;
    chain.castShadow = true;
    group.add(chain);
  }
  const deck = makeRibbon(THREE, bridgePoints, 10.2, stone, 'seam-chain-cloud-deck', 0.15);
  deck.userData.floorSampled = true;
  group.add(deck);
  addPiers(THREE, group, bridgePoints, 10.2, stone, floorAt, 4);
  return p;
}

function consolidateStaticSeamRock(THREE, group) {
  // Keep the visible seam rockwork to a few material batches. The marker
  // objects retain authored names and floor metadata for interaction and CI,
  // while the renderable geometry is submitted as merged meshes.
  const excluded = /waterfall-sheet|waterfall-pool|whitewater-foam|waterfall-spray|iron-chain/;
  const candidates = [];
  group.traverse(node => {
    if (!node.isMesh || excluded.test(node.name)) return;
    const name = String(node.name || '');
    if (name.includes(':opening') || name.includes(':interior')) return;
    node.updateMatrix();
    candidates.push(node);
  });
  if (!candidates.length) return;
  const batches = new Map();
  const markers = [];
  for (const source of candidates) {
    const name = String(source.name || '');
    const key = name.includes('rock-bed') || name.includes('danxia-bed') || name.includes('glacier-ridge') ? 'earth' : 'stone';
    const list = batches.get(key) || [];
    list.push({geometry: source.geometry, matrix: source.matrix});
    batches.set(key, list);
    const marker = new THREE.Object3D();
    marker.name = source.name;
    marker.position.copy(source.position);
    marker.rotation.set(0, source.rotation.y || 0, source.rotation.z || 0);
    marker.scale.copy(source.scale);
    marker.userData = {...source.userData, seamMarker: true, renderBatch: key};
    markers.push(marker);
    group.remove(source);
  }
  const fallbackMaterial = candidates[0].material;
  const materialFor = key => {
    if (key === 'earth') {
      const match = candidates.find(node => /rock-bed|danxia-bed|glacier-ridge/.test(node.name));
      return match?.material || fallbackMaterial;
    }
    return fallbackMaterial;
  };
  let batchIndex = 0;
  for (const [key, entries] of batches) {
    const geometry = mergeRockGeometries(THREE, entries);
    const mesh = new THREE.Mesh(geometry, materialFor(key));
    mesh.name = `seam-static-rock-batch-${batchIndex++}`;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.userData.staticRockBatch = true;
    mesh.userData.sourceCount = entries.length;
    group.add(mesh);
  }
  for (const marker of markers) group.add(marker);
}

function buildWaterfallSeam(THREE, group, points, def, floorAt, weatherUniforms) {
  const stone = material(THREE, 0x777c7c, { roughness: 0.94 });
  const mossStone = material(THREE, 0x586c61, { roughness: 0.96 });
  const path = makeRibbon(THREE, points, def.width, stone, `${def.id}:path`, 0.15);
  path.castShadow = false;
  group.add(path);
  const lower = makeRibbon(THREE, points, def.width + 2.8, mossStone, `${def.id}:rock-bed`, -0.08);
  lower.castShadow = false;
  group.add(lower);
  addLowStoneBridge(THREE, group, points, floorAt, stone, 7);
  addRockSteps(THREE, group, points, floorAt, def.width, mossStone, 12);
  addArch(THREE, group, points[Math.floor(points.length * 0.18)], 0.2, 1.2, stone, floorAt);
  addArch(THREE, group, points[Math.floor(points.length * 0.28)], -0.2, 0.92, stone, floorAt);
  const waterfall = addWaterfall(THREE, group, points, floorAt, weatherUniforms);

  // The grotto is inset into the cliff flank, away from the road centerline.
  const cavePoint = [
    waterfall.cliffPoint[0] + waterfall.side[0] * 4.2,
    waterfall.cliffPoint[1],
    waterfall.cliffPoint[2] + waterfall.side[1] * 4.2
  ];
  const caveYaw = waterfall.yaw + Math.PI * 0.5;
  addCaveEntrance(THREE, group, cavePoint, caveYaw, 'thousand-buddha-grotto', stone, material(THREE, 0x11161b, { roughness: 1 }), floorAt, {x: waterfall.side[0] * 1.2, z: waterfall.side[1] * 1.2});
  // The water-curtain portal sits directly behind the falling sheet, sharing
  // the cliff base instead of floating above the pool or blocking the route.
  const waterCavePoint = [
    waterfall.cliffPoint[0] - Math.sin(waterfall.yaw) * 2.4,
    waterfall.cliffPoint[1],
    waterfall.cliffPoint[2] - Math.cos(waterfall.yaw) * 2.4
  ];
  addCaveEntrance(THREE, group, waterCavePoint, caveYaw + Math.PI, 'water-curtain-cave', mossStone, material(THREE, 0x071015, { roughness: 1 }), floorAt);
  consolidateStaticSeamRock(THREE, group);

  return { id: def.id, title: def.title, continuity: 'C1', pointCount: points.length, featureKeys: [...def.featureKeys] };
}

function buildIceChainSeam(THREE, group, points, def, floorAt) {
  const red = material(THREE, 0x87483e, { roughness: 0.92 });
  const ice = material(THREE, 0x283a46, { roughness: 0.78, metalness: 0.08 });
  const snow = material(THREE, 0xd5e5eb, { roughness: 0.82 });
  group.add(makeRibbon(THREE, points, def.width + 2.0, red, `${def.id}:danxia-bed`, -0.12));
  group.add(makeRibbon(THREE, points, def.width, ice, `${def.id}:ice-road`, 0.16));
  const transition = Math.floor(points.length * 0.48);
  group.add(makeRibbon(THREE, points.slice(transition), def.width * 0.72, snow, `${def.id}:glacier-ridge`, 0.28));
  addChainBridge(THREE, group, points, floorAt, ice, material(THREE, 0x25282b, { roughness: 0.42, metalness: 0.78 }));

  const archPoint = points[Math.floor(points.length * 0.68)];
  const archNext = points[Math.min(points.length - 1, Math.floor(points.length * 0.69))];
  addArch(THREE, group, archPoint, Math.atan2(archNext[0] - archPoint[0], archNext[2] - archPoint[2]), 1.34, red, floorAt);
  const tabletBaseY = finiteFloor(floorAt, archPoint[0] + 4.2, archPoint[2] - 2.2, archPoint[1]);
  const tablet = new THREE.Mesh(new THREE.BoxGeometry(3.1, 4.4, 0.48), material(THREE, 0x6e777b, { roughness: 0.9 }));
  tablet.position.set(archPoint[0] + 4.2, tabletBaseY + 2.2, archPoint[2] - 2.2);
  tablet.rotation.y = 0.34;
  tablet.name = 'cliff-remnant-tablet';
  tablet.userData.baseY = tabletBaseY;
  tablet.userData.floorSampled = true;
  tablet.castShadow = tablet.receiveShadow = true;
  group.add(tablet);
  consolidateStaticSeamRock(THREE, group);
  return { id: def.id, title: def.title, continuity: 'C1', pointCount: points.length, featureKeys: [...def.featureKeys] };
}

/** Build both Phase 1 wonder belts under the supplied open-world root. */
export function buildSeamBiomes({ THREE, root, settlementSpawns, floorAt, weatherUniforms, segments = 32 } = {}) {
  if (!THREE || !root) return { group: null, seams: [], count: 0 };
  const group = new THREE.Group();
  group.name = 'openworld-seam-biomes';
  root.add(group);
  const seams = [];
  for (const def of SEAM_BIOMES) {
    const points = makeSmoothPath(def, settlementSpawns, floorAt, segments);
    const seamGroup = new THREE.Group();
    seamGroup.name = `seam:${def.id}`;
    seamGroup.userData.seamId = def.id;
    seamGroup.userData.centerline = points;
    group.add(seamGroup);
    const report = def.kind === 'waterfall'
      ? buildWaterfallSeam(THREE, seamGroup, points, def, floorAt, weatherUniforms)
      : buildIceChainSeam(THREE, seamGroup, points, def, floorAt);
    seams.push({ ...report, from: def.from, to: def.to, width: def.width });
  }
  return {
    group,
    seams,
    count: seams.length,
    featureCount: seams.reduce((sum, seam) => sum + seam.featureKeys.length, 0),
    tick(dt) {
      group.userData.tick?.(dt);
      for (const seam of group.children) seam.userData.tick?.(dt);
    }
  };
}

