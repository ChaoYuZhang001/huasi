// Real-World-Inspired Sculpted 3D Landmarks, Hero Botanical Trees & Mountain Crags:
// Loads the 10 custom Python-sculpted PBR GLB models from models/nextgen/ and stages them
// across the 1758m continent with painted alpha-cutout tree canopies, hanging willow veil fronds,
// floating lotus pads, and dramatic Kunlun/Shaolin/Wudang rock-spire vistas.

import { makeBotanicalLeafTexture } from './openworld-architecture.js';
import { buildSeamBiomes } from './seam-biomes.js';
import { createDistanceStreamScheduler } from './quality-profile.js';

const assetCache = new Map();
const geologyMaterialCache = new Map();

const GEOLOGY_TINTS = Object.freeze({
  'temple-quartzite': 0x6f695c,
  'wudang-metamorphic': 0x344b56,
  'huashan-granite': 0xb8bbb5,
  'emei-basalt': 0x26373a,
  'kunlun-glacier': 0x5d7182,
  'kongtong-danxia': 0x8d4034
});

function tintGeologyModel(THREE, model, family) {
  const tint = GEOLOGY_TINTS[family];
  if (!tint || !model) return;
  model.traverse(node => {
    if (!node.isMesh || !node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const tinted = materials.map(material => {
      const key = `${material.uuid}:${family}`;
      let copy = geologyMaterialCache.get(key);
      if (!copy) {
        copy = material.clone();
        if (copy.color) copy.color.setHex(tint);
        if (family === 'emei-basalt' || family === 'kunlun-glacier') copy.roughness = Math.max(copy.roughness || 0.8, 0.88);
        copy.needsUpdate = true;
        geologyMaterialCache.set(key, copy);
      }
      return copy;
    });
    node.material = Array.isArray(node.material) ? tinted : tinted[0];
  });
}

// High-detail procedural bark & weathered stone textures for sculpted GLB models
const procTexCache = new Map();
function makeSculptDetailTexture(THREE, kind) {
  if (procTexCache.has(kind)) return procTexCache.get(kind);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  let s = kind === 'bark' ? 911 : 733;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

  if (kind === 'bark') {
    g.fillStyle = '#5a4330';
    g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 4) {
      const dark = rnd() > 0.48;
      g.fillStyle = dark ? `rgba(32,22,14,${0.25 + rnd() * 0.38})` : `rgba(116,92,66,${0.14 + rnd() * 0.24})`;
      g.fillRect(x, 0, 2 + rnd() * 4, 256);
    }
    for (let k = 0; k < 120; k++) {
      g.fillStyle = `rgba(24,16,10,${0.25 + rnd() * 0.45})`;
      g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 18 + rnd() * 42);
    }
  } else {
    g.fillStyle = '#c8c3b8';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      const shift = (y / 32) % 2 ? 32 : 0;
      for (let x = -32; x < 256; x += 64) {
        const v = 185 + Math.round((rnd() - 0.5) * 34);
        g.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
        g.fillRect(x + shift + 2, y + 2, 60, 28);
      }
      g.fillStyle = 'rgba(56,52,46,0.34)';
      g.fillRect(0, y, 256, 2);
    }
    for (let k = 0; k < 220; k++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(40,36,30,0.09)';
      g.fillRect(rnd() * 256, rnd() * 256, 3 + rnd() * 6, 3 + rnd() * 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(kind === 'bark' ? 2 : 3, kind === 'bark' ? 4 : 3);
  procTexCache.set(kind, tex);
  return tex;
}

// Enhance geological rock spires with crisp world-space micro-granite stratification & crevice contrast!
function enhanceCragMaterial(mat, alpine) {
  mat.vertexColors = true;
  mat.roughness = 0.90;
  mat.metalness = 0.03;
  mat.flatShading = true;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCragPos; varying vec3 vCragNrm;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCragPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCragNrm = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCragPos; varying vec3 vCragNrm;
        float crH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float crN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(crH(i),crH(i+vec2(1.,0.)),f.x),mix(crH(i+vec2(0.,1.)),crH(i+vec2(1.,1.)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rockG = crN(vec2(vCragPos.x * 0.24 + vCragPos.z * 0.21, vCragPos.y * 0.34));
        float rockF = crN(vec2(vCragPos.x * 1.15 - vCragPos.z * 0.95, vCragPos.y * 1.40));
        float strata = smoothstep(0.18, 0.82, rockG * 0.65 + rockF * 0.35);
        diffuseColor.rgb *= (0.72 + 0.44 * strata);
        ${alpine ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.0), smoothstep(0.55, 0.85, vCragNrm.y) * 0.52);' : ''}`);
  };
  mat.customProgramCacheKey = () => `sansi-sculpted-crag-${alpine ? 'alpine' : 'karst'}-v2`;
}

async function loadNextgenModel(THREE, name) {
  if (!assetCache.has(name)) {
    globalThis.__SHANSI_THREE = THREE;
    const isTree = /ginkgo|pine|willow/.test(name);
    const isCrag = /karst|alpine/.test(name);
    const p = import('../vendor/GLTFLoader.js')
      .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(new URL(`../models/nextgen/${name}.glb`, import.meta.url).href))
      .then(gltf => {
        const barkTex = isTree ? makeSculptDetailTexture(THREE, 'bark') : null;
        const stoneTex = !isTree && !isCrag ? makeSculptDetailTexture(THREE, 'stone') : null;
        gltf.scene.traverse(n => {
          if (!n.isMesh) return;
          n.castShadow = true;
          n.receiveShadow = true;
          if (!n.material) return;
          if (isCrag && n.geometry?.attributes?.color) {
            enhanceCragMaterial(n.material, name.includes('alpine'));
          } else if (isTree && barkTex) {
            n.material.map = barkTex;
            n.material.color.setHex(0xb89f86);
            n.material.roughness = 0.94;
            n.material.needsUpdate = true;
          } else if (stoneTex && n.material.roughness > 0.72 && n.material.color.r > 0.45 && n.material.color.b > 0.38) {
            // Add subtle carved masonry block grain to granite & marble bridge/paifang/pavilion stones
            n.material.map = stoneTex;
            n.material.needsUpdate = true;
          }
        });
        return gltf.scene;
      })
      .catch(() => {
        assetCache.delete(name);
        return null;
      });
    assetCache.set(name, p);
  }
  const tpl = await assetCache.get(name);
  return tpl ? tpl.clone(true) : null;
}

// Organic arched dome weeping willow veil texture (feathery curved canopy top + tapered hanging strands — ZERO box edges!)
let willowTexCache = null;
function makeWillowFrondTexture(THREE) {
  if (willowTexCache) return willowTexCache;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  let s = 517;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

  // 15 airy weeping strands following a graceful parabolic arch silhouette (tallest in center, feathery short at sides!)
  for (let i = 0; i < 15; i++) {
    const u = (i / 14) * 2 - 1; // -1 .. +1
    const arch = Math.max(0.05, 1.0 - u * u * 0.88);
    const x = 128 + u * 96 + (rnd() - 0.5) * 10;
    const yStart = 18 + (1.0 - arch) * 62 + rnd() * 14;
    const len = (105 + rnd() * 72) * (0.42 + arch * 0.68);
    const sway = u * 18 + (rnd() - 0.5) * 14;

    g.strokeStyle = 'rgba(84, 128, 52, 0.72)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x, yStart);
    g.quadraticCurveTo(x + sway * 0.5, yStart + len * 0.5, x + sway, yStart + len);
    g.stroke();

    for (let d = 6; d < len; d += 8) {
      const t = d / len;
      const cx = x + sway * t * t;
      const cy = yStart + d;
      const side = ((d / 8) | 0) % 2 ? 1 : -1;
      const taper = 1.0 - t * 0.45;
      const bright = 0.68 + (1 - t) * 0.42 + rnd() * 0.14;
      g.fillStyle = `rgba(${Math.round(78 * bright)},${Math.round(148 * bright)},${Math.round(54 * bright)},0.88)`;
      g.save();
      g.translate(cx + side * 4.2 * taper, cy);
      g.rotate(side * 0.48);
      g.beginPath();
      g.ellipse(0, 0, 2.2 * taper, 7.6 * taper, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  willowTexCache = new THREE.CanvasTexture(c);
  willowTexCache.colorSpace = THREE.SRGBColorSpace;
  return willowTexCache;
}

function attachSculptedCanopy(THREE, holder, kind, weatherUniforms) {
  const isWillow = kind === 'willow';
  const tex = isWillow
    ? makeWillowFrondTexture(THREE)
    : makeBotanicalLeafTexture(THREE, kind === 'ginkgo' ? 'autumn' : kind === 'pine' ? 'pine' : 'broadleaf');

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: kind === 'ginkgo' ? 0xffe49c : kind === 'pine' ? 0xd2e8c8 : 0xc8e6a8,
    alphaTest: 0.28,
    roughness: 0.80,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWindTime = weatherUniforms.uWindTime || { value: 0 };
    shader.uniforms.uWindSpeed = weatherUniforms.uWindSpeed || { value: 1 };
    shader.uniforms.uSunDir = weatherUniforms.uSunDir || { value: new THREE.Vector3(0.6, 0.4, -0.4).normalize() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime; uniform float uWindSpeed;\nvarying vec3 vHcPos;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 hcWp = modelMatrix * vec4(transformed, 1.0);
        float wAmp = ${isWillow ? '(1.0 - uv.y) * 0.32' : '0.12'} * uWindSpeed;
        transformed.x += sin(uWindTime * ${isWillow ? '2.3' : '1.6'} + hcWp.x * 0.35 + hcWp.z * 0.25) * wAmp;
        transformed.z += cos(uWindTime * ${isWillow ? '1.9' : '1.3'} + hcWp.z * 0.4) * wAmp * 0.7;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHcPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nvarying vec3 vHcPos;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 hcV = normalize(cameraPosition - vHcPos);
        float hcSss = pow(clamp(dot(-normalize(uSunDir), hcV), 0.0, 1.0), 2.8) * 0.38;
        totalEmissiveRadiance += diffuseColor.rgb * (0.14 + hcSss);`);
  };
  mat.customProgramCacheKey = () => `sansi-hero-tree-canopy-${kind}-v1`;

  if (isWillow) {
    // Organic domed willow crown + feathery cascading veil drapes tilted outward from arched branches
    const crownTex = makeBotanicalLeafTexture(THREE, 'broadleaf');
    const crownMat = new THREE.MeshStandardMaterial({
      map: crownTex,
      color: 0xbce096,
      alphaTest: 0.34,
      roughness: 0.82,
      side: THREE.DoubleSide
    });
    for (let c = 0; c < 4; c++) {
      const cap = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), crownMat);
      cap.position.set(1.1 + Math.cos(c * 1.6) * 1.1, 4.95 + (c % 2) * 0.45, 0.55 + Math.sin(c * 1.6) * 1.1);
      cap.rotation.x = -Math.PI / 2 + 0.22;
      cap.rotation.z = c * 1.2;
      holder.add(cap);
    }
    const curtainGeo = new THREE.PlaneGeometry(2.8, 3.8, 2, 4);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const r = 1.9 + (k % 3) * 0.85;
      const m = new THREE.Mesh(curtainGeo, mat);
      m.position.set(1.15 + Math.cos(a) * r, 3.1 + (k % 3) * 0.38, 0.58 + Math.sin(a) * r);
      m.rotation.order = 'YXZ';
      m.rotation.y = a + Math.PI * 0.5;
      m.rotation.x = 0.20;
      m.castShadow = true;
      holder.add(m);
    }
    return;
  }

  // Layered cloud-pad botanical clusters aligned tightly around sculpted pine & ginkgo branch tips
  const padSpecs = kind === 'pine'
    ? [
        [5.4, 3.7, 1.3, 4.1, 2.0], [3.2, 3.5, 0.9, 3.3, 1.8],
        [-3.0, 5.2, -1.4, 3.6, 1.9], [4.2, 6.2, -1.2, 3.4, 1.8],
        [-0.8, 7.2, 1.8, 3.4, 1.9], [1.4, 7.5, -0.2, 4.0, 2.1]
      ]
    : [
        [0.0, 8.2, 0.0, 5.2, 3.4], [3.1, 6.8, 1.6, 4.2, 2.9],
        [-3.0, 7.0, 1.9, 4.2, 2.9], [2.8, 6.6, -2.3, 4.1, 2.8],
        [-2.8, 6.7, -2.1, 4.1, 2.8], [0.2, 5.9, 3.1, 3.8, 2.6],
        [-0.3, 6.0, -3.2, 3.8, 2.6]
      ];

  for (const [cx, cy, cz, w, h] of padSpecs) {
    for (let p = 0; p < 3; p++) {
      const card = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      card.position.set(cx, cy, cz);
      card.rotation.y = (p / 3) * Math.PI + cx * 0.2;
      card.rotation.x = 0.14;
      card.castShadow = true;
      card.receiveShadow = true;
      holder.add(card);
    }
    const topCap = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.95, w * 0.95), mat);
    topCap.position.set(cx, cy + h * 0.22, cz);
    topCap.rotation.x = -Math.PI / 2;
    topCap.rotation.z = cx + cz;
    holder.add(topCap);
  }
}

// Floating emerald lotus pads & multi-petal cupped pink lotus blossoms for calm Jiangnan waterfronts
function buildRiverLotusCluster(THREE, root, centerX, centerZ, waterY) {
  const padGeo = new THREE.CircleGeometry(0.46, 12, 0.18, Math.PI * 1.88);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x265e2d, roughness: 0.65, side: THREE.DoubleSide });
  const petalGeo = new THREE.SphereGeometry(0.11, 6, 5);
  petalGeo.scale(0.55, 1.15, 0.28);
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xf7b2c4, emissive: 0x301018, roughness: 0.48 });
  const coreGeo = new THREE.SphereGeometry(0.06, 6, 5);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xf0c244, emissive: 0x5c3e08, roughness: 0.4 });

  const padCount = 26;
  const pads = new THREE.InstancedMesh(padGeo, padMat, padCount);
  pads.name = 'openworld-lotus-pads';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < padCount; i++) {
    const a = i * 2.39996;
    const r = 1.6 + Math.sqrt(i / padCount) * 9.0;
    const lx = centerX + Math.cos(a) * r;
    const lz = centerZ + Math.sin(a) * r;
    dummy.position.set(lx, waterY + 0.04, lz);
    dummy.rotation.set(0, a * 1.7, 0);
    dummy.scale.setScalar(0.68 + (i % 5) * 0.18);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);
    if (i % 4 === 0) {
      const flower = new THREE.Group();
      flower.position.set(lx, waterY + 0.08, lz);
      for (let p = 0; p < 6; p++) {
        const pa = (p / 6) * Math.PI * 2;
        const pet = new THREE.Mesh(petalGeo, petalMat);
        pet.position.set(Math.cos(pa) * 0.09, 0.07, Math.sin(pa) * 0.09);
        pet.rotation.set(0.55, -pa + Math.PI * 0.5, 0);
        flower.add(pet);
      }
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.09;
      flower.add(core);
      root.add(flower);
    }
  }
  pads.instanceMatrix.needsUpdate = true;
  root.add(pads);
}

export function buildSculptedOpenWorldLandmarks({
  THREE,
  root,
  settlementSpawns,
  floorAt,
  waterY = -3.5,
  weatherUniforms,
  seamBiomesEnabled = globalThis.__SANSI_REMOTE_CONFIG__?.enabled?.('seamBiomes', {fallback: true}) ?? true,
  streamRadius = Number(globalThis.__SANSI_QUALITY_PROFILE__?.streamRadius) || (globalThis.innerWidth && globalThis.innerWidth <= 820 ? 360 : 560)
}) {
  const group = new THREE.Group();
  group.name = 'openworld-sculpted-landmarks';
  // The renderer's terrain shader uses these same named geological families.
  // Expose them on the landmark root so diagnostics and photo-mode overlays
  // can identify the authored mountain treatment without traversing meshes.
  group.userData.geologyBands = Object.freeze({
    temple: '嵩山灰褐竖向层理石英岩绝壁与盆谷',
    wudang: '武当深青灰变质岩七十二峰',
    huashan: '华山浅灰白垂直节理花岗岩断崖',
    emei: '峨眉深玄青柱状玄武岩舍身崖与西侧茶坡',
    kunlun: '昆仑黑曜冻岩与蓝白冰川刃脊',
    kongtong: '崆峒紫红层状丹霞砂岩赤壁与岩龛',
    town: '三四镇高台青石驳岸与水埠石阶'
  });
  root.add(group);

  const narrowViewport = Number(globalThis.innerWidth) > 0 && Number(globalThis.innerWidth) <= 820;
  const cullRadius = narrowViewport ? 380 : 580;
  const effectiveStreamRadius = Math.min(Number(streamRadius) || 560, narrowViewport ? 360 : 560);
  const placements = [];
  const deferredChunks = [];
  const firstScreenRadius = 176;
  const spawnOf = id => settlementSpawns?.[id] || null;
  const town = spawnOf('town') || [-62, -0.5, 174];
  const temple = spawnOf('temple') || [110, 26, -450];
  const kunlun = spawnOf('kunlun') || [-720, 74, -430];
  const wudang = spawnOf('wudang');
  const emei = spawnOf('emei');
  const huashan = spawnOf('huashan');
  const kongtong = spawnOf('kongtong');
  const sanjiang = spawnOf('sanjiang');

  // C1-height wonder belts stitch the town, Shaolin, Huashan, and Kunlun
  // regions into authored scenic routes while keeping their own lightweight
  // scene group for streaming and quality-profile culling.
  const seamBiomes = seamBiomesEnabled ? buildSeamBiomes({
    THREE,
    root: group,
    settlementSpawns,
    floorAt,
    weatherUniforms
  }) : {count: 0, tick() {}};

  function placeModel(assetName, x, y, z, { yaw = 0, scale = 1, treeKind = null, geology = null } = {}) {
    const holder = new THREE.Group();
    holder.name = `landmark:${assetName}`;
    holder.position.set(x, y, z);
    holder.rotation.y = yaw;
    holder.scale.setScalar(scale);
    if (geology) holder.userData.geologyFamily = geology;
    group.add(holder);
    const firstScreen = Math.hypot(x - town[0], z - town[2]) <= firstScreenRadius;
    placements.push({ assetName, x, y, z, scale, geology, firstScreen, holder });

    const attachModel = () => loadNextgenModel(THREE, assetName).then(model => {
      if (!model || !holder.parent) return;
      tintGeologyModel(THREE, model, geology);
      holder.add(model);
      if (treeKind) attachSculptedCanopy(THREE, holder, treeKind, weatherUniforms);
    });
    if (firstScreen) {
      attachModel();
    } else {
      holder.visible = false;
      deferredChunks.push({
        id: `landmark-${placements.length}`,
        position: {x, z},
        holder,
        load: () => {
          holder.visible = true;
          holder.userData.streamLoaded = true;
          return attachModel();
        }
      });
    }
    return holder;
  }

  function safeY(x, z, refY) {
    const fy = floorAt(x, z, refY + 12);
    return Number.isFinite(fy) ? fy : refY;
  }

  // --- 1. 三四镇 Hero Waterfront Vista (Paifang Archway, 3-Arch Bridge, Lakeside Pavilion, Ancient Ginkgo & Weeping Willows!) ---
  // Grand 4-pillar 3-bay Ming/Qing ceremonial archway framing the avenue into town
  const pfX = town[0] + 22, pfZ = town[2] - 2.5;
  placeModel('paifang-gate', pfX, safeY(pfX, pfZ, town[1]) - 0.08, pfZ, { yaw: Math.PI * 0.5, scale: 1.05 });

  // Sculpted ancient golden ginkgo right at the entrance plaza (replaces blocky polygon stick tree!)
  const gkX = town[0] + 8.6, gkZ = town[2] - 5.4;
  placeModel('ancient-ginkgo', gkX, safeY(gkX, gkZ, town[1]), gkZ, { yaw: 0.4, scale: 1.15, treeKind: 'ginkgo' });

  // Dramatic windswept Huangshan pine flanking left approach
  const tpX = town[0] - 8.5, tpZ = town[2] - 6.0;
  placeModel('huangshan-pine', tpX, safeY(tpX, tpZ, town[1]), tpZ, { yaw: -0.7, scale: 1.12, treeKind: 'pine' });

  // Double-eave octagonal West-Lake style water pavilion anchored cleanly into open lakefront bay (ZERO overlap with buildings!)
  placeModel('golden-pavilion', 46, waterY + 0.22, 198, { yaw: 0.35, scale: 1.15 });

  // Authentic 3-arch carved granite Jiangnan stone bridge spanning NORTH-SOUTH across the clear eastern river channel!
  placeModel('arch-bridge', 68, waterY + 0.32, 224, { yaw: Math.PI * 0.5 - 0.10, scale: 1.18 });

  // Graceful riverside weeping willows strictly grounded on verified dry banks (NEVER floating over water!)
  const placeDryWillow = (wx, wz, yaw, scale) => {
    const wy = floorAt(wx, wz, 16);
    if (Number.isFinite(wy) && wy > waterY + 0.45) {
      placeModel('weeping-willow', wx, wy - 0.14, wz, { yaw, scale, treeKind: 'willow' });
    }
  };
  placeDryWillow(-38, 190, 0.8, 1.12);
  placeDryWillow(-26, 166, -0.5, 1.06);
  placeDryWillow(78, 192, 2.2, 1.15);
  buildRiverLotusCluster(THREE, group, 44, 214, waterY);

  // Helper: place monumental bronze cauldron & Huabiao strictly on flat courtyard ground (never perched on ledges!)
  const placeForecourtCauldron = (spawn, dx, dz, scale = 0.85, yaw = 0) => {
    const cx = spawn[0] + dx, cz = spawn[2] + dz;
    const cy = floorAt(cx, cz, spawn[1] + 2.0);
    if (Number.isFinite(cy) && Math.abs(cy - spawn[1]) < 1.35) {
      placeModel('bronze-cauldron-lion', cx, cy - 0.08, cz, { yaw, scale });
    }
  };

  // --- 2. 少林寺 · 中岳嵩山少室山谷盆地 (7-Tier Pagoda + 少林塔林 + 青铜宝鼎双华表 + 少室山书册绝壁!) ---
  const pgX = temple[0] + 28, pgZ = temple[2] - 28;
  placeModel('shaolin-pagoda', pgX, safeY(pgX, pgZ, temple[1]) - 0.5, pgZ, { yaw: 0.25, scale: 1.15 });
  // Authentic Shaolin Pagoda Forest (嵩山少林塔林) nestled cleanly in the western valley basin!
  const pfTX = temple[0] - 32, pfTZ = temple[2] - 18;
  placeModel('pagoda-forest', pfTX, safeY(pfTX, pfTZ, temple[1]) - 0.3, pfTZ, { yaw: 0.35, scale: 1.08 });
  // Monumental bronze dragon-ear incense cauldron & twin carved marble Huabiao on flat Shaolin forecourt!
  placeForecourtCauldron(temple, 1.5, 8.2, 0.88, Math.PI);
  placeModel('ancient-ginkgo', temple[0] + 11.5, safeY(temple[0] + 11.5, temple[2] - 5.4, temple[1]), temple[2] - 5.4, { yaw: 1.1, scale: 1.15, treeKind: 'ginkgo' });
  placeModel('huangshan-pine', temple[0] - 11.0, safeY(temple[0] - 11.0, temple[2] - 5.8, temple[1]), temple[2] - 5.8, { yaw: 0.3, scale: 1.18, treeKind: 'pine' });
  // Towering Songshan Shaoshi stratified mountain amphitheater enclosing Shaolin's basin
  placeModel('karst-peak', temple[0] + 88, temple[1] - 10, temple[2] - 88, { yaw: 0.6, scale: 2.25, geology: 'temple-quartzite' });
  placeModel('karst-peak', temple[0] - 86, temple[1] - 10, temple[2] - 96, { yaw: 2.4, scale: 2.10, geology: 'temple-quartzite' });
  placeModel('karst-peak', temple[0] + 6, temple[1] - 8, temple[2] - 138, { yaw: 1.3, scale: 2.55, geology: 'temple-quartzite' });

  // --- 3. 昆仑雪顶 · 青藏北缘万山之祖冰川雪谷 (Serrated Snow Peak Ring + 青铜宝鼎双华表 + 雪崖松!) ---
  const kunlunPeaks = [
    [-96, -68, 2.35, 0.2],
    [-46, -108, 2.85, 1.4],
    [28,  -112, 2.55, 2.6],
    [98,  -74, 2.25, 3.8],
    [-108,  18, 2.05, 4.9]
  ];
  for (const [dx, dz, sc, yaw] of kunlunPeaks) {
    placeModel('alpine-crag', kunlun[0] + dx, kunlun[1] - 22, kunlun[2] + dz, { yaw, scale: sc, geology: 'kunlun-glacier' });
  }
  placeForecourtCauldron(kunlun, 9.5, -9.0, 0.84, -0.45);
  placeModel('golden-pavilion', kunlun[0] - 28, safeY(kunlun[0] - 28, kunlun[2] - 24, kunlun[1]) - 0.1, kunlun[2] - 24, { yaw: 0.5, scale: 1.05 });
  placeModel('huangshan-pine', kunlun[0] - 9.2, safeY(kunlun[0] - 9.2, kunlun[2] - 5.2, kunlun[1]), kunlun[2] - 5.2, { yaw: 0.9, scale: 1.0, treeKind: 'pine' });

  // --- 4. Iconic Authentic Geography & Black Myth Landmarks for Wudang, Huashan, Emei & Sanjiang ---
  if (wudang) {
    // 武当山 · 鄂西北大巴山东麓天柱峰紫金城鎏金铜殿 (Golden Hall crowning Tianzhu Peak!)
    const wgX = wudang[0] + 22, wgZ = wudang[2] - 26;
    placeModel('wudang-gold-hall', wgX, safeY(wgX, wgZ, wudang[1]) + 2.4, wgZ, { yaw: 0.22, scale: 1.15 });
    placeForecourtCauldron(wudang, -1.0, 8.0, 0.84, Math.PI);
    placeModel('karst-peak', wudang[0] - 72, wudang[1] - 18, wudang[2] - 78, { yaw: 1.2, scale: 2.3, geology: 'wudang-metamorphic' });
    placeModel('karst-peak', wudang[0] + 68, wudang[1] - 18, wudang[2] - 84, { yaw: 3.0, scale: 2.15, geology: 'wudang-metamorphic' });
    placeModel('huangshan-pine', wudang[0] - 9.5, safeY(wudang[0] - 9.5, wudang[2] - 5.4, wudang[1]), wudang[2] - 5.4, { yaw: 0.5, scale: 1.15, treeKind: 'pine' });
  }
  if (huashan) {
    // 华山 · 秦岭东段花岗岩刀削绝壁 + 悬空栈亭 cantilevered over the sheer cliff!
    const hpX = huashan[0] + 20, hpZ = huashan[2] - 18;
    placeModel('hanging-pavilion', hpX, safeY(hpX, hpZ, huashan[1]) + 1.2, hpZ, { yaw: -0.45, scale: 1.12 });
    placeForecourtCauldron(huashan, 1.0, 8.2, 0.82, Math.PI);
    placeModel('karst-peak', huashan[0] + 62, huashan[1] - 18, huashan[2] - 68, { yaw: 2.0, scale: 2.45, geology: 'huashan-granite' });
    placeModel('karst-peak', huashan[0] - 64, huashan[1] - 16, huashan[2] - 72, { yaw: 0.7, scale: 2.25, geology: 'huashan-granite' });
    placeModel('huangshan-pine', huashan[0] - 9.0, safeY(huashan[0] - 9.0, huashan[2] - 5.0, huashan[1]), huashan[2] - 5.0, { yaw: -0.6, scale: 1.1, treeKind: 'pine' });
  }
  if (emei) {
    // 峨眉山 · 四川盆地西南缘舍身崖云海悬空亭 + 报国古塔 + 宝鼎双华表
    placeModel('hanging-pavilion', emei[0] + 22, safeY(emei[0] + 22, emei[2] - 14, emei[1]) + 0.8, emei[2] - 14, { yaw: 0.4, scale: 1.05 });
    placeModel('shaolin-pagoda', emei[0] - 24, safeY(emei[0] - 24, emei[2] - 20, emei[1]), emei[2] - 20, { yaw: 0.6, scale: 0.94 });
    placeModel('karst-peak', emei[0] + 72, emei[1] - 15, emei[2] - 74, { yaw: 2.2, scale: 2.18, geology: 'emei-basalt' });
    placeForecourtCauldron(emei, 1.0, 8.0, 0.82, Math.PI);
  }
  if (kongtong) {
    // 崆峒丹霞赤壁与岩龛洞窟以层状 karst 体量标记西侧观山窟。
    placeModel('karst-peak', kongtong[0] + 70, kongtong[1] - 12, kongtong[2] - 64, { yaw: 0.8, scale: 2.15, geology: 'kongtong-danxia' });
    placeModel('karst-peak', kongtong[0] - 64, kongtong[1] - 10, kongtong[2] - 58, { yaw: 2.6, scale: 1.95, geology: 'kongtong-danxia' });
  }
  if (sanjiang) {
    placeModel('paifang-gate', sanjiang[0] + 12, safeY(sanjiang[0] + 12, sanjiang[2] - 4, sanjiang[1]), sanjiang[2] - 4, { yaw: 0.3, scale: 0.92 });
    placeModel('weeping-willow', sanjiang[0] - 10, safeY(sanjiang[0] - 10, sanjiang[2] + 6, sanjiang[1]), sanjiang[2] + 6, { yaw: 1.3, scale: 1.15, treeKind: 'willow' });
  }

  // Dramatic faceted mountain-ridge karst spires rising cleanly from natural ridges (never plopped on flat river plains!)
  placeModel('karst-peak', -215, 0, -110, { yaw: 0.4, scale: 2.4 });
  placeModel('karst-peak', 255, 2, -135, { yaw: 1.9, scale: 2.3 });
  placeModel('karst-peak', 360, -2, 48, { yaw: 3.1, scale: 2.05 });

  const streamScheduler = createDistanceStreamScheduler({
    maxConcurrent: 2,
    maxDistance: effectiveStreamRadius,
    loadChunk: chunk => chunk.load()
  });
  streamScheduler.register(deferredChunks);
  // Keep the waterfront hero assets hot while deferring remote landmark GLBs
  // and their procedural detail textures until the player approaches them.
  streamScheduler.update({x: town[0], z: town[2]});

  return {
    group,
    count: placements.length,
    placements,
    seamBiomes,
    streamScheduler,
    tick(_dt, origin) {
      const activeRadius = Math.min(Number(globalThis.__SANSI_QUALITY_PROFILE__?.streamRadius) || effectiveStreamRadius, narrowViewport ? 360 : 560);
      streamScheduler.setMaxDistance(activeRadius);
      if (origin && Number.isFinite(origin.x) && Number.isFinite(origin.z)) {
        streamScheduler.update(origin);
        for (const placement of placements) {
          const distance = Math.hypot(placement.x - origin.x, placement.z - origin.z);
          const loaded = placement.firstScreen || placement.holder.userData.streamLoaded;
          placement.holder.visible = Boolean(loaded && distance <= cullRadius);
        }
        if (seamBiomes.group) seamBiomes.group.visible = Math.hypot(town[0] - origin.x, town[2] - origin.z) <= cullRadius;
      }
    },
    streamSnapshot() {
      return {deferred: deferredChunks.length, ...streamScheduler.snapshot()};
    }
  };
}
