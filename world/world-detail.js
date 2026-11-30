// Living world ground detail & dynamic atmospheric particles:
// - Wind-animated instanced meadow grass tufts & wildflowers (strictly avoiding paved streets)
// - Swaying riverbank reeds along canals and boulders
// - Single-draw-call region & time-of-day aware drifting particles (dust motes, petals, fireflies, Kunlun snow)

function hash2(a, b, seed = 17) {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Pure layout check: returns true if (x, z) is clear of all rectangular paved pads & footprints.
export function isClearOfRects(x, z, rects = [], pad = 0.85) {
  for (const [cx, cz, w, d] of rects) {
    if (Math.abs(x - cx) <= w * 0.5 + pad && Math.abs(z - cz) <= d * 0.5 + pad) return false;
  }
  return true;
}

// Deterministic grass tuft placement across town lawns, staying strictly off streets, canal and buildings.
export function sampleMeadowTufts({
  xMin = -50, xMax = 50, zMin = -52, zMax = 50,
  step = 3.1,
  excludeRects = [],
  canalRange = [-11.5, -2.5],
  seed = 701
} = {}) {
  const out = [];
  let row = 0;
  for (let z = zMin; z <= zMax; z += step) {
    row++;
    let col = 0;
    for (let x = xMin; x <= xMax; x += step) {
      col++;
      const jx = (hash2(col, row, seed) - 0.5) * step * 0.82;
      const jz = (hash2(col, row, seed + 1) - 0.5) * step * 0.82;
      const px = x + jx, pz = z + jz;
      if (pz >= canalRange[0] && pz <= canalRange[1]) continue;
      if (!isClearOfRects(px, pz, excludeRects, 1.15)) continue;
      if (hash2(col, row, seed + 2) > 0.68) continue;
      out.push({
        x: px,
        z: pz,
        scale: 0.62 + hash2(col, row, seed + 3) * 0.68,
        yaw: hash2(col, row, seed + 4) * Math.PI * 2,
        tint: 0.78 + hash2(col, row, seed + 5) * 0.34,
        flower: hash2(col, row, seed + 6) > 0.86
      });
    }
  }
  return out;
}

function makeGrassTexture(THREE, { reed = false } = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  const blades = reed ? 11 : 15;
  for (let i = 0; i < blades; i++) {
    const u = (i + 0.5) / blades;
    const bx = 14 + u * 100;
    const h = reed ? (76 + (i % 3) * 18) : (48 + (i % 4) * 16);
    const lean = ((i % 2 ? 1 : -1) * (10 + (i % 3) * 7));
    const grad = g.createLinearGradient(bx, 128, bx + lean, 128 - h);
    if (reed) {
      grad.addColorStop(0, '#364d2f');
      grad.addColorStop(0.55, '#597445');
      grad.addColorStop(1, '#9ea56c');
    } else {
      grad.addColorStop(0, '#324a2b');
      grad.addColorStop(0.5, '#52703d');
      grad.addColorStop(1, '#859c57');
    }
    g.strokeStyle = grad;
    g.lineWidth = reed ? 3.2 : 3.8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(bx, 128);
    g.quadraticCurveTo(bx + lean * 0.45, 128 - h * 0.55, bx + lean, 128 - h);
    g.stroke();

    // Soft golden reed plumes on taller reeds
    if (reed && i % 3 === 1) {
      g.fillStyle = '#c8b482';
      g.beginPath();
      g.ellipse(bx + lean, 128 - h - 4, 4.2, 10, lean * 0.012, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCrossTuftGeometry(THREE, width = 0.65, height = 0.44) {
  const positions = [], normals = [], uvs = [], indices = [];
  for (let p = 0; p < 3; p++) {
    const a = p * (Math.PI / 3);
    const c = Math.cos(a), s = Math.sin(a), hw = width * 0.5;
    const base = p * 4;
    positions.push(
      -hw * c, 0, -hw * s,
       hw * c, 0,  hw * s,
      -hw * c, height, -hw * s,
       hw * c, height,  hw * s
    );
    for (let k = 0; k < 4; k++) normals.push(0, 1, 0);
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function buildTownFlora(THREE, root, excludeRects = []) {
  const tufts = sampleMeadowTufts({ excludeRects });
  const wind = { value: 0 };

  const makeMat = (reed) => {
    const mat = new THREE.MeshStandardMaterial({
      map: makeGrassTexture(THREE, { reed }),
      color: reed ? 0xdde5cf : 0xd5e3be,
      alphaTest: 0.30,
      roughness: 0.86,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.uFloraTime = wind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uFloraTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 flWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          float flSway = sin(uFloraTime * 1.9 + flWp.x * 0.55 + flWp.z * 0.42) * 0.075
                       + cos(uFloraTime * 3.1 + flWp.z * 0.9) * 0.025;
          transformed.x += flSway * uv.y * uv.y;
          transformed.z += flSway * 0.65 * uv.y * uv.y;`);
      // Keep double-sided blade normals facing upward so back-faces never turn black,
      // and add subtle sunlit botanical translucency.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.24;');
    };
    mat.customProgramCacheKey = () => reed ? 'sansi-flora-reed-v2' : 'sansi-flora-grass-v2';
    return mat;
  };

  const grassGeo = makeCrossTuftGeometry(THREE, 0.72, 0.42);
  const grassMat = makeMat(false);
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, tufts.length);
  grassMesh.name = 'town:meadow-tufts';
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  tufts.forEach((t, i) => {
    dummy.position.set(t.x, -0.01, t.z);
    dummy.rotation.set(0, t.yaw, 0);
    dummy.scale.set(t.scale, t.scale * (0.85 + (i % 3) * 0.14), t.scale);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
    if (t.flower) color.setRGB(1.06 * t.tint, 1.02 * t.tint, 0.82 * t.tint);
    else color.setRGB(0.92 * t.tint, 1.0 * t.tint, 0.86 * t.tint);
    grassMesh.setColorAt(i, color);
  });
  grassMesh.computeBoundingSphere();
  root.add(grassMesh);

  // Natural irregular canal-side reed clusters (organic clumps rather than uniform rows)
  const reedSpots = [];
  const reedClusters = [
    [-46, -4.4, 4], [-37, -9.5, 5], [-26, -4.3, 4], [-15.5, -9.6, 5], [-8.2, -4.5, 3],
    [8.4, -9.5, 4], [15.2, -4.4, 5], [22.8, -9.6, 4], [29.4, -4.3, 3], [47.5, -4.4, 4], [51.2, -9.5, 4]
  ];
  for (const [cx, cz, count] of reedClusters) {
    for (let k = 0; k < count; k++) {
      const h1 = hash2(Math.round(cx * 3) + k, Math.round(cz * 5), 907);
      const h2 = hash2(Math.round(cx * 3) + k, Math.round(cz * 5) + 7, 911);
      const h3 = hash2(Math.round(cx * 3) + k, Math.round(cz * 5) + 13, 919);
      reedSpots.push({
        x: cx + (h1 - 0.5) * 3.4,
        y: -0.94,
        z: cz + (h2 - 0.5) * 0.72,
        s: 0.78 + h3 * 0.72,
        yaw: h1 * Math.PI * 2
      });
    }
  }
  const reedGeo = makeCrossTuftGeometry(THREE, 0.88, 1.28);
  const reedMat = makeMat(true);
  const reedMesh = new THREE.InstancedMesh(reedGeo, reedMat, Math.max(1, reedSpots.length));
  reedMesh.name = 'town:canal-reeds';
  reedMesh.castShadow = false;
  reedMesh.receiveShadow = true;
  reedSpots.forEach((r, i) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, r.yaw, 0);
    dummy.scale.set(r.s, r.s, r.s);
    dummy.updateMatrix();
    reedMesh.setMatrixAt(i, dummy.matrix);
    color.setRGB(0.92, 0.96, 0.88);
    reedMesh.setColorAt(i, color);
  });
  reedMesh.computeBoundingSphere();
  root.add(reedMesh);

  return {
    update(dt) { wind.value += Math.min(0.08, Math.max(0, dt || 0)); }
  };
}

// Region & time-of-day aware particle profile (dust motes, petals, fireflies, Kunlun snow).
export function atmosphereProfile(regionId = 'town', lamp = 0) {
  if (regionId === 'kunlun') {
    return { kind: 'snow', color: 0xeef5f8, size: 0.14, speedY: -0.78, drift: 0.42, opacity: 0.74 };
  }
  if (lamp >= 0.75) {
    return { kind: 'firefly', color: 0xffe07a, size: 0.16, speedY: 0.08, drift: 0.55, opacity: 0.78 };
  }
  if (regionId === 'temple' || regionId === 'emei') {
    return { kind: 'petal', color: 0xf7dca0, size: 0.13, speedY: -0.18, drift: 0.46, opacity: 0.52 };
  }
  return { kind: 'mote', color: 0xf9ebd0, size: 0.10, speedY: 0.06, drift: 0.34, opacity: 0.42 };
}

export function createAmbientAtmosphere(THREE, scene, { count = 150, span = 34, height = 10 } = {}) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (hash2(i, 1, 313) - 0.5) * span;
    positions[i * 3 + 1] = 0.6 + hash2(i, 2, 317) * height;
    positions[i * 3 + 2] = (hash2(i, 3, 331) - 0.5) * span;
    seeds[i * 3] = hash2(i, 4, 337) * Math.PI * 2;
    seeds[i * 3 + 1] = 0.6 + hash2(i, 5, 347) * 0.9;
    seeds[i * 3 + 2] = hash2(i, 6, 349) * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  let map = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.45, 'rgba(255,252,240,0.65)');
    gr.addColorStop(1, 'rgba(255,252,240,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
  }

  const mat = new THREE.PointsMaterial({
    map,
    color: 0xf9ebd0,
    size: 0.11,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'sansi-ambient-atmosphere';
  points.frustumCulled = false;
  scene.add(points);

  let elapsed = 0;
  let lastKind = '';
  const half = span * 0.5;

  function update(dt, playerPos, regionId, lamp = 0) {
    const step = Math.min(0.05, Math.max(0.001, dt || 0.016));
    elapsed += step;
    const prof = atmosphereProfile(regionId, lamp);
    if (prof.kind !== lastKind) {
      lastKind = prof.kind;
      mat.color.setHex(prof.color);
      mat.size = prof.size;
      mat.opacity = prof.opacity;
    }
    if (prof.kind === 'firefly') {
      mat.opacity = prof.opacity * (0.72 + 0.28 * Math.sin(elapsed * 2.6));
    }

    const px = Number.isFinite(playerPos?.x) ? playerPos.x : 0;
    const py = Number.isFinite(playerPos?.y) ? playerPos.y : 0;
    const pz = Number.isFinite(playerPos?.z) ? playerPos.z : 0;
    const posAttr = geo.attributes.position;
    const arr = posAttr.array;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const ph = seeds[idx], spd = seeds[idx + 1], ph2 = seeds[idx + 2];
      arr[idx] += Math.sin(elapsed * 0.55 * spd + ph) * prof.drift * step;
      arr[idx + 1] += (prof.speedY * spd + Math.cos(elapsed * 0.9 + ph2) * 0.12) * step;
      arr[idx + 2] += Math.cos(elapsed * 0.48 * spd + ph2) * prof.drift * step;

      // Wrap seamlessly inside the player's local atmospheric volume
      let dx = arr[idx] - px;
      let dz = arr[idx + 2] - pz;
      if (dx > half) arr[idx] -= span;
      else if (dx < -half) arr[idx] += span;
      if (dz > half) arr[idx + 2] -= span;
      else if (dz < -half) arr[idx + 2] += span;
      if (arr[idx + 1] < py + 0.35) arr[idx + 1] = py + height;
      else if (arr[idx + 1] > py + height + 0.6) arr[idx + 1] = py + 0.45;
    }
    posAttr.needsUpdate = true;
  }

  return { points, update, get kind() { return lastKind; } };
}
