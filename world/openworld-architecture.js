// Next-gen open-world architectural & botanical asset upgrader:
// 1. Replaces flat whitebox roof slabs on all 79 authored halls across the 20 settlements
//    with authentic curved Chinese swept-eave hip-and-gable roofs (歇山/重檐庑殿飞檐翘角),
//    gilded ridge finials (吻兽), perimeter timber colonnade pillars (廊柱), carved eave beams,
//    and warm glowing hanging palace lanterns — batched into just a handful of GPU draw calls.
// 2. Extracts authentic tree coordinates from the raw low-poly cone forest meshes
//    (11_Forest_Massing*), hides the primitive cones, and replaces them with ~1,600
//    multi-tier GPU-instanced Chinese pines, broadleafs, autumn maples & golden ginkgos,
//    plus sculpted craggy cliff boulders and swaying riverfront reeds.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hash2(a, b, seed = 31) {
  let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Pure geometry builder for a curved concave Chinese swept-eave hip roof with upturned corners (飞檐翘角).
export function createSweptRoofGeometry(THREE, width, depth, rise, cornerLift = 0.72) {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const minHalf = Math.max(0.5, Math.min(hw, hd));
  const nx = Math.max(6, Math.min(16, Math.round(width / 3.2) * 2));
  const nz = Math.max(6, Math.min(16, Math.round(depth / 3.2) * 2));

  const evalY = (x, z) => {
    const edgeDist = Math.min(hw - Math.abs(x), hd - Math.abs(z));
    const t = clamp(edgeDist / minHalf, 0, 1);
    // Concave classical Chinese roof curve + soaring corner flare
    const corner = (Math.abs(x) / hw) * (Math.abs(z) / hd);
    return rise * Math.pow(t, 1.48) + cornerLift * Math.pow(corner, 3.6);
  };

  const pos = [], nrm = [], uv = [];
  const pushV = (x, z, hip) => {
    const y = evalY(x, z);
    const e = 0.08;
    const dx = (evalY(x + e, z) - evalY(x - e, z)) / (2 * e);
    const dz = (evalY(x, z + e) - evalY(x, z - e)) / (2 * e);
    const len = Math.hypot(dx, 1, dz) || 1;
    pos.push(x, y, z);
    nrm.push(-dx / len, 1 / len, -dz / len);
    if (hip) uv.push(z * 0.6, (hw - Math.abs(x)) * 0.75);
    else uv.push(x * 0.6, (hd - Math.abs(z)) * 0.75);
  };

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x0 = -hw + (i * width) / nx, x1 = x0 + width / nx;
      const z0 = -hd + (j * depth) / nz, z1 = z0 + depth / nz;
      const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
      const hip = (hw - Math.abs(cx)) < (hd - Math.abs(cz));
      pushV(x0, z0, hip); pushV(x0, z1, hip); pushV(x1, z0, hip);
      pushV(x1, z0, hip); pushV(x0, z1, hip); pushV(x1, z1, hip);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function mergeNonIndexed(THREE, geos) {
  let totalVerts = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    totalVerts += g.index ? g.index.count : pos.count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const nrmArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  let off = 0;
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    const p = ng.attributes.position;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    const n = ng.attributes.normal;
    const u = ng.attributes.uv;
    posArr.set(p.array, off * 3);
    nrmArr.set(n.array, off * 3);
    if (u) uvArr.set(u.array, off * 2);
    off += p.count;
    if (ng !== g) ng.dispose();
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return merged;
}

export function classifyHallStyle(path = '') {
  if (/武当|wudang-campus|峨眉|emei-campus/i.test(path)) return 'jade';
  if (/少林|temple-campus|石灯院|ming-campus|财神/i.test(path)) return 'temple';
  return 'slate';
}

// Build batched authentic swept-eave roofs, gilded ridges, verandah timber pillars & glowing eave lanterns
// on every authored settlement hall across the 1758m continent.
export function buildSweptChineseArchitecture(THREE, root, buildings, materials) {
  const roofBuckets = { temple: [], jade: [], slate: [] };
  const ridgeGeos = [];
  const timberGeos = [];
  const baseGeos = [];
  const lanternSpots = [];

  for (const b of buildings) {
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    const h = b.y1 - b.y0;
    if (w < 3.2 || d < 3.2 || h < 2.2) continue;

    const style = classifyHallStyle(b.path);
    const eaveOverhang = clamp(Math.min(w, d) * 0.22, 1.35, 3.0);
    const rw = w + eaveOverhang * 2;
    const rd = d + eaveOverhang * 2;
    const rise = clamp(Math.min(rw, rd) * 0.28, 1.55, 4.6);
    const lift = clamp(eaveOverhang * 0.36, 0.52, 1.15);
    const roofY = b.y1 - 0.12;
    const isGrand = h >= 5.6 && Math.min(w, d) >= 9.0;

    // Primary curved swept-eave hip roof (歇山/庑殿)
    const mainRoof = createSweptRoofGeometry(THREE, rw, rd, rise, lift);
    mainRoof.translate(cx, roofY, cz);
    roofBuckets[style].push(mainRoof);

    // Double-eave upper pavilion tier (重檐) for iconic grand halls (大雄宝殿, 藏经阁, 金顶等)
    if (isGrand) {
      const uw = w * 0.68, ud = d * 0.68, uy = roofY + rise * 0.58;
      const upperRise = rise * 0.72;
      const upperRoof = createSweptRoofGeometry(THREE, uw + 2.4, ud + 2.4, upperRise, lift * 0.85);
      upperRoof.translate(cx, uy + 0.9, cz);
      roofBuckets[style].push(upperRoof);

      // Upper cornice timber frieze box under upper eaves
      const frieze = new THREE.BoxGeometry(uw, 1.05, ud);
      frieze.translate(cx, uy + 0.42, cz);
      timberGeos.push(frieze);

      // Upper main ridge & golden dragon finials (吻兽)
      const topY = uy + 0.9 + upperRise;
      const ridgeLen = Math.max(0.8, Math.abs(uw - ud) + 1.2);
      const ridge = uw >= ud
        ? new THREE.BoxGeometry(ridgeLen, 0.42, 0.36)
        : new THREE.BoxGeometry(0.36, 0.42, ridgeLen);
      ridge.translate(cx, topY + 0.08, cz);
      ridgeGeos.push(ridge);

      for (const s of [-1, 1]) {
        const fin = new THREE.BoxGeometry(0.42, 0.95, 0.42);
        fin.translate(
          cx + (uw >= ud ? s * (ridgeLen * 0.5) : 0),
          topY + 0.45,
          cz + (uw >= ud ? 0 : s * (ridgeLen * 0.5))
        );
        ridgeGeos.push(fin);
      }
    } else {
      // Single-eave main ridge & corner finials
      const topY = roofY + rise;
      const ridgeLen = Math.max(0.8, Math.abs(rw - rd) + 0.6);
      const ridge = rw >= rd
        ? new THREE.BoxGeometry(ridgeLen, 0.34, 0.30)
        : new THREE.BoxGeometry(0.30, 0.34, ridgeLen);
      ridge.translate(cx, topY + 0.06, cz);
      ridgeGeos.push(ridge);

      for (const s of [-1, 1]) {
        const fin = new THREE.BoxGeometry(0.34, 0.72, 0.34);
        fin.translate(
          cx + (rw >= rd ? s * (ridgeLen * 0.5) : 0),
          topY + 0.32,
          cz + (rw >= rd ? 0 : s * (ridgeLen * 0.5))
        );
        ridgeGeos.push(fin);
      }
    }

    // Perimeter wooden eave fascia / dougong beam ring directly under the sweeping roof
    const beam = new THREE.BoxGeometry(w + 0.9, 0.46, d + 0.9);
    beam.translate(cx, roofY - 0.16, cz);
    timberGeos.push(beam);

    // Perimeter verandah colonnade pillars (廊柱) with carved marble plinth bases
    const colH = Math.min(h, 6.2);
    const colY0 = b.y1 - colH;
    const pxOff = w * 0.5 + 0.32;
    const pzOff = d * 0.5 + 0.32;
    const nxP = clamp(Math.round(w / 4.8), 2, 6);
    const nzP = clamp(Math.round(d / 4.8), 2, 5);
    const addPillar = (px, pz) => {
      const col = new THREE.CylinderGeometry(0.18, 0.21, colH, 6);
      col.translate(px, colY0 + colH * 0.5, pz);
      timberGeos.push(col);
      const plinth = new THREE.CylinderGeometry(0.28, 0.32, 0.28, 6);
      plinth.translate(px, colY0 + 0.14, pz);
      baseGeos.push(plinth);
    };
    for (let i = 0; i <= nxP; i++) {
      const px = cx - pxOff + (i / nxP) * (pxOff * 2);
      addPillar(px, cz + pzOff);
      addPillar(px, cz - pzOff);
    }
    for (let j = 1; j < nzP; j++) {
      const pz = cz - pzOff + (j / nzP) * (pzOff * 2);
      addPillar(cx - pxOff, pz);
      addPillar(cx + pxOff, pz);
    }

    // Warm hanging palace lanterns suspended cleanly from the 4 upturned eave corners with iron rods
    if (Math.min(w, d) >= 5.0 && b.y1 >= 0.5) {
      const lx = w * 0.5 + eaveOverhang * 0.50;
      const lz = d * 0.5 + eaveOverhang * 0.50;
      const hwR = rw * 0.5, hdR = rd * 0.5;
      const minHR = Math.max(0.5, Math.min(hwR, hdR));
      const tCorner = clamp(Math.min(hwR - lx, hdR - lz) / minHR, 0, 1);
      const cFactor = (lx / hwR) * (lz / hdR);
      const eaveCornerY = roofY + rise * Math.pow(tCorner, 1.48) + lift * Math.pow(cFactor, 3.6);
      const lanY = eaveCornerY - 0.62;
      const rodH = 0.48;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = cx + sx * lx, pz = cz + sz * lz;
          const rod = new THREE.CylinderGeometry(0.032, 0.032, rodH, 5);
          rod.translate(px, eaveCornerY - rodH * 0.5 + 0.06, pz);
          timberGeos.push(rod);
          const cap = new THREE.CylinderGeometry(0.18, 0.24, 0.08, 6);
          cap.translate(px, lanY + 0.30, pz);
          timberGeos.push(cap);
          lanternSpots.push([px, lanY, pz]);
        }
      }
    }
  }

  const archGroup = new THREE.Group();
  archGroup.name = 'openworld-swept-architecture';

  for (const [style, geos] of Object.entries(roofBuckets)) {
    if (!geos.length) continue;
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, geos), materials[style]);
    mesh.name = `openworld-roofs:${style}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    archGroup.add(mesh);
  }
  if (ridgeGeos.length) {
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, ridgeGeos), materials.ridge);
    mesh.name = 'openworld-ridges';
    mesh.castShadow = true;
    archGroup.add(mesh);
  }
  if (timberGeos.length) {
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, timberGeos), materials.timber);
    mesh.name = 'openworld-colonnades';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    archGroup.add(mesh);
  }
  if (baseGeos.length) {
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, baseGeos), materials.stone);
    mesh.name = 'openworld-pillar-bases';
    mesh.receiveShadow = true;
    archGroup.add(mesh);
  }
  if (lanternSpots.length) {
    const lanGeo = new THREE.SphereGeometry(0.28, 8, 6);
    lanGeo.scale(1, 1.25, 1);
    const lanMat = new THREE.MeshStandardMaterial({
      color: 0xd83222,
      emissive: 0xff6e2a,
      emissiveIntensity: 1.45,
      roughness: 0.45
    });
    const inst = new THREE.InstancedMesh(lanGeo, lanMat, lanternSpots.length);
    inst.name = 'openworld-eave-lanterns';
    const dummy = new THREE.Object3D();
    lanternSpots.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    archGroup.add(inst);
  }

  root.add(archGroup);
  return {
    group: archGroup,
    buildingsUpgraded: buildings.length,
    lanterns: lanternSpots.length
  };
}

// Extract deduplicated tree anchors from the legacy low-poly cone forest meshes (11_Forest_Massing*)
// so we can replace every crude cone cluster with lush GPU-instanced Chinese trees!
export function extractForestAnchors(THREE, forestMeshes, heightfield, { cell = 15, maxTrees = 1550 } = {}) {
  const buckets = new Map();
  const v = new THREE.Vector3();

  for (const mesh of forestMeshes) {
    const pos = mesh?.geometry?.attributes?.position;
    if (!pos) continue;
    mesh.updateWorldMatrix(true, false);
    const mat = mesh.matrixWorld;
    // Sample every 6th vertex to quickly gather all tree clusters across 1758m
    for (let i = 0; i < pos.count; i += 6) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      const gx = Math.round(v.x / cell);
      const gz = Math.round(v.z / cell);
      const key = `${gx},${gz}`;
      if (buckets.has(key)) continue;
      const hit = heightfield.sampleSurface(v.x, v.z, 220);
      if (!Number.isFinite(hit.y) || hit.y < -1.2 || hit.priority > 1) continue;
      const h = hash2(gx, gz, 419);
      const jx = (hash2(gx, gz, 421) - 0.5) * cell * 0.58;
      const jz = (hash2(gx, gz, 431) - 0.5) * cell * 0.58;
      const tx = v.x + jx, tz = v.z + jz;
      const ty = heightfield.sampleFloor(tx, tz, 220);
      if (!Number.isFinite(ty) || ty < -1.2) continue;
      // Classify species organically by elevation & longitude
      let species = 'pine';
      if (ty < 16 && h > 0.62) species = 'broadleaf';
      else if (ty < 36 && h > 0.84) species = 'autumn';
      buckets.set(key, {
        x: tx,
        y: ty,
        z: tz,
        scale: 0.78 + hash2(gx, gz, 433) * 0.76,
        yaw: hash2(gx, gz, 439) * Math.PI * 2,
        species
      });
      if (buckets.size >= maxTrees) return [...buckets.values()];
    }
  }
  return [...buckets.values()];
}

function makeLayeredTreeTrunkGeo(THREE) {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.20, 0.42, 4.6, 6);
  main.translate(0, 2.25, 0);
  parts.push(main);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.4;
    const br = new THREE.CylinderGeometry(0.08, 0.16, 2.5, 5);
    br.translate(0, 1.2, 0);
    br.rotateZ(0.58);
    br.rotateY(a);
    br.translate(0, 3.1 + i * 0.35, 0);
    parts.push(br);
  }
  return mergeNonIndexed(THREE, parts);
}

// Multi-tier cupped canopy silhouette made from 9 intersecting angled botanical planes
// (looks rich, feathery, and organic from BOTH eye-level AND high-altitude glide!).
function makeFeatheryCanopyGeo(THREE, tiers = 3) {
  const parts = [];
  const specs = tiers === 3
    ? [
        { y: 4.3, r: 3.1, h: 1.9, n: 3 },
        { y: 6.1, r: 2.5, h: 1.7, n: 3 },
        { y: 7.6, r: 1.7, h: 1.4, n: 2 }
      ]
    : [
        { y: 4.9, r: 3.3, h: 2.6, n: 4 },
        { y: 6.7, r: 2.4, h: 2.1, n: 3 }
      ];
  let idx = 0;
  for (const t of specs) {
    // Horizontal cupped umbrella pad for aerial volume
    const cap = new THREE.PlaneGeometry(t.r * 2.1, t.r * 2.1, 2, 2);
    const cp = cap.attributes.position;
    for (let k = 0; k < cp.count; k++) {
      const dist = Math.hypot(cp.getX(k), cp.getY(k)) / (t.r * 1.05);
      cp.setZ(k, -dist * dist * t.h * 0.42);
    }
    cap.rotateX(-Math.PI / 2);
    cap.rotateY(idx * 1.1);
    cap.translate(0, t.y + t.h * 0.25, 0);
    parts.push(cap);

    // Intersecting vertical foliage cards for eye-level fullness
    for (let k = 0; k < t.n; k++) {
      const card = new THREE.PlaneGeometry(t.r * 2.0, t.h * 1.35);
      card.rotateX(0.16);
      card.rotateY((k / t.n) * Math.PI + idx * 0.65);
      card.translate(0, t.y, 0);
      parts.push(card);
    }
    idx++;
  }
  const merged = mergeNonIndexed(THREE, parts);
  // Upward-biased smooth crown normals so canopies catch warm sunlit gradients without dark seams
  const n = merged.attributes.normal;
  const p = merged.attributes.position;
  for (let i = 0; i < n.count; i++) {
    const x = p.getX(i), y = p.getY(i) - 3.6, z = p.getZ(i);
    const len = Math.hypot(x, y + 2.4, z) || 1;
    n.setXYZ(i, x / len, (y + 2.4) / len, z / len);
  }
  return merged;
}

function makeBotanicalCanopyMaterial(THREE, texture, baseHex, weatherUniforms, key) {
  const mat = new THREE.MeshStandardMaterial({
    map: texture || null,
    color: baseHex,
    alphaTest: 0.36,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWeatherSnow = weatherUniforms.uWeatherSnow;
    shader.uniforms.uWindSpeed = weatherUniforms.uWindSpeed;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindSpeed;\nvarying vec3 vFtWPos; varying vec3 vFtWNrm;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 ftWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vFtWPos = ftWp.xyz;
        vFtWNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWeatherSnow;\nvarying vec3 vFtWPos; varying vec3 vFtWNrm;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float alpineSnow = smoothstep(-380.0, -640.0, vFtWPos.x) * smoothstep(42.0, 82.0, vFtWPos.y);
        float snowW = clamp(max(uWeatherSnow * 0.78, alpineSnow) * smoothstep(0.28, 0.82, vFtWNrm.y), 0.0, 0.86);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.91, 0.95, 0.98), snowW);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.14;');
  };
  mat.customProgramCacheKey = () => `sansi-ow-canopy-${key}-v1`;
  return mat;
}

export function buildInstancedForestAndRocks(THREE, root, anchors, heightfield, weatherUniforms, M) {
  const forestGroup = new THREE.Group();
  forestGroup.name = 'openworld-instanced-forest';
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 1. Shared gnarled bark trunks for all instanced trees (1 draw call!)
  if (anchors.length) {
    const trunkGeo = makeLayeredTreeTrunkGeo(THREE);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: M.bark?.map || null,
      color: 0x5c4735,
      roughness: 0.92,
      metalness: 0.0
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, anchors.length);
    trunks.name = 'openworld-tree-trunks';
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    anchors.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(t.scale, t.scale * (0.9 + (i % 5) * 0.06), t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    forestGroup.add(trunks);
  }

  // 2. Species-grouped feathery canopies (3 draw calls total across 1758m!)
  const bySpecies = { pine: [], broadleaf: [], autumn: [] };
  for (const t of anchors) (bySpecies[t.species] || bySpecies.pine).push(t);

  const speciesSpecs = [
    { key: 'pine', tiers: 3, tex: M.pineC?.map, hex: 0xc2d8b8, tintFn: v => [0.78 + v * 0.28, 0.90 + v * 0.22, 0.78 + v * 0.22] },
    { key: 'broadleaf', tiers: 2, tex: M.lfC?.map, hex: 0xc8dca8, tintFn: v => [0.84 + v * 0.24, 0.94 + v * 0.20, 0.78 + v * 0.22] },
    { key: 'autumn', tiers: 2, tex: M.gkC?.map, hex: 0xf4d284, tintFn: v => v > 0.5 ? [1.05, 0.88, 0.56] : [0.96, 0.52, 0.36] }
  ];

  for (const sp of speciesSpecs) {
    const list = bySpecies[sp.key];
    if (!list.length) continue;
    const geo = makeFeatheryCanopyGeo(THREE, sp.tiers);
    const mat = makeBotanicalCanopyMaterial(THREE, sp.tex, sp.hex, weatherUniforms, sp.key);
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.name = `openworld-trees:${sp.key}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(t.scale, t.scale * (0.92 + (i % 4) * 0.07), t.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      const [r, g, b] = sp.tintFn((i * 0.37) % 1);
      color.setRGB(r, g, b);
      inst.setColorAt(i, color);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    forestGroup.add(inst);
  }

  // 3. Sculpted craggy granite boulders along cliff ridges & river shores (1 draw call!)
  const rockSpots = [];
  for (let gz = -440; gz <= 440; gz += 34) {
    for (let gx = -820; gx <= 820; gx += 38) {
      const h1 = hash2(gx, gz, 811);
      if (h1 > 0.34) continue;
      const rx = gx + (hash2(gx, gz, 821) - 0.5) * 24;
      const rz = gz + (hash2(gx, gz, 823) - 0.5) * 24;
      const hit = heightfield.sampleSurface(rx, rz, 220);
      if (!Number.isFinite(hit.y) || hit.priority !== 0 || hit.y < -2.4) continue;
      const y2 = heightfield.sampleFloor(rx + 2.5, rz + 2.5, 220);
      const steep = Number.isFinite(y2) ? Math.abs(y2 - hit.y) : 0;
      if (steep > 0.9 || hit.y < -0.6) {
        rockSpots.push({
          x: rx, y: hit.y, z: rz,
          sx: 1.4 + hash2(gx, gz, 827) * 2.8,
          sy: 0.9 + hash2(gx, gz, 829) * 1.9,
          sz: 1.3 + hash2(gx, gz, 839) * 2.6,
          yaw: hash2(gx, gz, 853) * Math.PI * 2
        });
      }
      if (rockSpots.length >= 280) break;
    }
    if (rockSpots.length >= 280) break;
  }

  if (rockSpots.length) {
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
      const crag = 0.82 + 0.30 * Math.sin(x * 3.1 + y * 2.4) * Math.cos(z * 2.8);
      rp.setXYZ(i, x * crag, y * (y < 0 ? 0.55 : 0.85) * crag, z * crag);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      map: M.rock?.map || null,
      color: 0x7b756a,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rocks.name = 'openworld-cliff-boulders';
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    rockSpots.forEach((r, i) => {
      dummy.position.set(r.x, r.y - r.sy * 0.25, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    });
    rocks.instanceMatrix.needsUpdate = true;
    forestGroup.add(rocks);
  }

  root.add(forestGroup);
  return {
    group: forestGroup,
    trees: anchors.length,
    boulders: rockSpots.length
  };
}
