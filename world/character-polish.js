// Character, NPC, and road-vehicle/prop visual & living-motion polish:
// - Seamless woven Chinese silk/hemp normal maps + grazing cloth Fresnel sheen
// - Warm subsurface-tinted skin & bright corneal catchlights on GLB heads
// - Subtle idle breathing and proximity NPC head-turn gaze tracking
// - Tactile PBR micro-normal & sheen enhancement for carriages, horses, boats & weapons

import {buildStatuePbrTextures} from './visual-polish.js';

const weaveNormalCache = new Map();

function getWeaveNormalCanvas(kind = 'linen') {
  if (weaveNormalCache.has(kind)) return weaveNormalCache.get(kind);
  if (typeof document === 'undefined') return null;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const im = g.createImageData(size, size);
  const h = new Float32Array(size * size);
  let seed = kind === 'leather' ? 5171 : kind === 'silk' ? 2939 : 6701;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };

  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const idx = y * size + x;
    const n = rand() - 0.5;
    if (kind === 'leather') {
      const pebble = Math.sin(x * 0.52 + Math.sin(y * 0.35) * 1.3) * Math.cos(y * 0.52 - Math.cos(x * 0.38) * 1.1);
      h[idx] = 0.5 + pebble * 0.20 + n * 0.14;
    } else if (kind === 'silk') {
      // Fine diagonal twill silk weave
      const twill = Math.sin((x + y) * Math.PI / 2) * 0.38 + Math.sin(x * Math.PI / 2) * 0.24;
      h[idx] = 0.5 + twill * 0.18 + n * 0.06;
    } else {
      // Classic hand-loomed hemp/cotton cloth cross-weave with natural slub threads
      const warp = Math.sin(x * Math.PI / 2);
      const weft = Math.sin(y * Math.PI / 2);
      const over = ((Math.floor(x / 2) + Math.floor(y / 2)) & 1) ? 1 : -1;
      const slub = Math.sin(y * 0.18) * 0.12 + Math.sin(x * 0.14) * 0.09;
      h[idx] = 0.5 + (warp * 0.14 + weft * 0.14) * over + slub + n * 0.10;
    }
  }

  const strength = kind === 'leather' ? 1.8 : kind === 'silk' ? 1.1 : 1.5;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const xm = (x + size - 1) % size, xp = (x + 1) % size;
    const ym = (y + size - 1) % size, yp = (y + 1) % size;
    const gx = (h[y * size + xp] - h[y * size + xm]) * strength;
    const gy = (h[yp * size + x] - h[ym * size + x]) * strength;
    const inv = 1 / Math.hypot(gx, gy, 1);
    const p = (y * size + x) * 4;
    im.data[p] = Math.round((-gx * inv * 0.5 + 0.5) * 255);
    im.data[p + 1] = Math.round((gy * inv * 0.5 + 0.5) * 255);
    im.data[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
    im.data[p + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  weaveNormalCache.set(kind, c);
  return c;
}

export function enhanceCharacterClothMaterial(THREE, material, { kind = 'linen', repeat = 10, sheen = 0.17 } = {}) {
  if (!material || !material.isMeshStandardMaterial) return material;
  if (material.userData?.__sansiClothKind === kind) return material;
  material.userData = material.userData || {};
  material.userData.__sansiClothKind = kind;

  const canvas = getWeaveNormalCanvas(kind);
  if (canvas && !material.normalMap) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 4;
    material.normalMap = tex;
    const ns = kind === 'leather' ? 0.42 : kind === 'silk' ? 0.24 : 0.34;
    material.normalScale?.set(ns, ns);
  }

  // Grazing textile sheen + warm fold bounce lifts dark robes out of crushed shadows.
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${prevKey ? prevKey.call(material) + '|' : ''}sansi-cloth-${kind}-v2`;
  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vChWPos;\nvarying vec3 vChWNrm;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 chWp = modelMatrix * vec4( transformed, 1.0 );
vec3 chWn = mat3( modelMatrix ) * objectNormal;
vChWPos = chWp.xyz;
vChWNrm = normalize( chWn );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vChWPos;\nvarying vec3 vChWNrm;')
      .replace('#include <tonemapping_fragment>', `{
  vec3 chV = normalize(cameraPosition - vChWPos);
  vec3 chN = normalize(vChWNrm) * (gl_FrontFacing ? 1.0 : -1.0);
  float chFres = pow(1.0 - clamp(abs(dot(chN, chV)), 0.0, 1.0), 2.5);
  float chUp = smoothstep(-0.3, 0.75, chN.y + 0.35);
  vec3 chSheenTint = mix(vec3(0.76, 0.80, 0.84), vec3(0.98, 0.91, 0.78), chUp);
  gl_FragColor.rgb *= gl_FrontFacing ? 1.0 : 0.62;
  gl_FragColor.rgb += chSheenTint * chFres * ${sheen.toFixed(3)} * (0.45 + 0.55 * chUp) * (gl_FrontFacing ? 1.0 : 0.25);
}
#include <tonemapping_fragment>`);
  };
  material.needsUpdate = true;
  return material;
}

export function enhancePortraitTemplate(THREE, scene) {
  if (!scene) return scene;
  scene.traverse(node => {
    if (!node.isMesh || !node.material) return;
    const name = (node.name || '').toLowerCase();
    const mat = node.material;
    if (name === 'skin' && mat.isMeshStandardMaterial) {
      mat.roughness = 0.60;
      mat.metalness = 0.02;
      if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 0.95;
      if (!mat.userData?.__sansiSkinSSS) {
        mat.userData = mat.userData || {};
        mat.userData.__sansiSkinSSS = true;
        const prev = mat.onBeforeCompile;
        mat.onBeforeCompile = (sh, r) => {
          if (prev) prev.call(mat, sh, r);
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vSkWPos;\nvarying vec3 vSkWNrm;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSkWPos=(modelMatrix*vec4(transformed,1.0)).xyz;\nvSkWNrm=normalize(mat3(modelMatrix)*objectNormal);');
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vSkWPos;\nvarying vec3 vSkWNrm;')
            .replace('#include <tonemapping_fragment>', `{
              vec3 skV = normalize(cameraPosition - vSkWPos);
              vec3 skN = normalize(vSkWNrm);
              float skRim = pow(1.0 - clamp(abs(dot(skN, skV)), 0.0, 1.0), 2.8);
              float skLum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
              // Soft peach-rose subsurface scatter warms shadow transitions on faces.
              float sssW = (1.0 - smoothstep(0.06, 0.36, skLum)) * 0.16;
              gl_FragColor.rgb += vec3(0.76, 0.36, 0.24) * sssW;
              gl_FragColor.rgb += vec3(0.98, 0.85, 0.72) * skRim * 0.12;
            }
            #include <tonemapping_fragment>`);
        };
        mat.customProgramCacheKey = () => 'sansi-skin-sss-v2';
        mat.needsUpdate = true;
      }
    } else if (name === 'eyes' && mat.isMeshStandardMaterial) {
      mat.roughness = 0.10;
      mat.metalness = 0.08;
      if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 1.45;
      mat.needsUpdate = true;
    } else if ((name.includes('ponytail') || name.includes('part') || name.includes('hair')) && mat.isMeshStandardMaterial) {
      mat.roughness = 0.54;
      mat.metalness = 0.05;
      if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 1.15;
      mat.needsUpdate = true;
    }
  });
  return scene;
}

// Compute smooth head-turn yaw toward a nearby player so standing NPCs feel alive.
export function computeNpcGazeYaw(npcPos, npcYaw, playerPos, { maxRange = 7.5, maxAngle = 0.52 } = {}) {
  if (!npcPos || !playerPos) return 0;
  const dx = playerPos.x - npcPos.x;
  const dz = playerPos.z - npcPos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.4 || d > maxRange) return 0;
  const worldAngle = Math.atan2(dx, dz);
  let rel = worldAngle - (npcYaw || 0);
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  // Only glance when player is within natural ~125-degree front field of view.
  if (Math.abs(rel) > 2.15) return 0;
  const falloff = 1 - Math.max(0, (d - 2.2) / (maxRange - 2.2));
  return Math.max(-maxAngle, Math.min(maxAngle, rel * 0.68)) * (0.45 + 0.55 * falloff);
}

// Subtle breathing rhythm, dynamic wuxia glide/sprint/mount kinematics + natural NPC gaze.
export function animateLivingFigure(f, {
  time = 0,
  dt = 0.016,
  playerPos = null,
  isPlayer = false,
  inCombat = false,
  inDialogue = false,
  gliding = false,
  mounted = false,
  speed = 0,
  turnRate = 0,
  windSpeed = 1.0
} = {}) {
  if (!f || !f.upper || !f.head) return;
  const phase = time * 1.85 + (f.bk || 0) * 2.1;
  const breath = Math.sin(phase);
  const idleFactor = f.moving ? 0.25 : 1.0;

  if (isPlayer && gliding && !inCombat) {
    // Graceful wuxia qinggong wind-glide posture: forward aerodynamic lean, swept-back sleeves, trailing wind flutter
    const flutter = Math.sin(time * 9.5) * 0.06 * Math.max(1, windSpeed);
    const diveLean = Math.min(0.46, 0.24 + speed * 0.0045);
    const bank = Math.max(-0.34, Math.min(0.34, -turnRate * 0.14));
    f.upper.position.y += 0.05 + Math.sin(time * 3.4) * 0.025;
    f.upper.rotation.x += diveLean;
    f.upper.rotation.z += bank;
    f.head.rotation.x = -diveLean * 0.65;
    f.armR.rotation.set(0.68 + flutter, 0, 0.56 + Math.abs(flutter) * 0.4);
    f.armL.rotation.set(0.68 - flutter, 0, -0.56 - Math.abs(flutter) * 0.4);
    if (f.elbR) { f.elbR.rotation.x = -0.32; f.elbL.rotation.x = -0.32; }
    if (f.ponytail?.morphTargetInfluences) {
      f.ponytail.morphTargetInfluences[0] = Math.min(1, 0.85 + Math.sin(time * 11) * 0.15);
    }
    return;
  }

  if (isPlayer && mounted && !inCombat) {
    // Rider astride posture: torso upright with rhythmic gallop counter-bounce & hands holding reins
    const gallopCycle = speed > 0.6 ? Math.sin(time * (speed > 12 ? 12.5 : 8.2)) : 0;
    const lean = Math.min(0.24, speed * 0.011);
    f.upper.position.y += 0.02 + gallopCycle * 0.022;
    f.upper.rotation.x += 0.06 + lean;
    f.upper.rotation.z += Math.max(-0.18, Math.min(0.18, -turnRate * 0.08));
    f.armR.rotation.set(-0.56 - lean * 0.5, 0, -0.14);
    f.armL.rotation.set(-0.56 - lean * 0.5, 0, 0.14);
    if (f.elbR) { f.elbR.rotation.x = -0.68; f.elbL.rotation.x = -0.68; }
    if (f.ponytail?.morphTargetInfluences) {
      f.ponytail.morphTargetInfluences[0] = Math.min(1, 0.25 + speed * 0.04 + gallopCycle * 0.12);
    }
    return;
  }

  if (!inCombat && f.sit < 0.5 && f.bow < 0.1) {
    f.upper.position.y += breath * 0.0075 * idleFactor;
    if (isPlayer && f.moving && speed > 4.5) {
      // Subtle athletic forward momentum lean & banking (strictly bounded, NEVER accumulates!)
      const sprintK = Math.min(1, (speed - 4.5) / 10);
      f.upper.rotation.x = Math.min(0.24, Math.max(-0.2, f.upper.rotation.x + sprintK * 0.08));
      f.upper.rotation.z = Math.max(-0.18, Math.min(0.18, -turnRate * 0.05 * sprintK));
      f.head.rotation.x = Math.max(-0.14, Math.min(0.14, -sprintK * 0.06));
    }
    if (f.palms < 0.15 && !inDialogue) {
      f.armR.rotation.z += breath * 0.014 * idleFactor;
      f.armL.rotation.z -= breath * 0.014 * idleFactor;
    }
  }

  if (!isPlayer && !inCombat && !inDialogue && f.sit < 0.5 && f.bow < 0.1 && playerPos) {
    const targetGaze = computeNpcGazeYaw(f.g.position, f.g.rotation.y, playerPos);
    const cur = Number.isFinite(f.gazeY) ? f.gazeY : 0;
    const next = cur + (targetGaze - cur) * Math.min(1, Math.max(0.01, dt) * 4.5);
    f.gazeY = next;
    f.head.rotation.y = next;
  } else if (!isPlayer && !inCombat && !inDialogue && Number.isFinite(f.gazeY) && Math.abs(f.gazeY) > 0.001) {
    f.gazeY *= Math.max(0, 1 - dt * 5);
    f.head.rotation.y = f.gazeY;
  }
}

// Enhance road GLBs (carriages, horses, boats, weapons) with derived micro-normals
// and material-appropriate roughness/sheen (wood, steel, rattan, equine coat).
export function enhanceRoadPropModel(THREE, scene, key = '') {
  if (!scene) return scene;
  const isHorse = key === 'riding' || key === 'pack';
  const isWeapon = key === 'sabre' || key === 'sword' || key === 'staff' || key === 'shield';
  const isBoat = key === 'skiff' || key === 'barge';

  scene.traverse(node => {
    if (!node.isMesh || !node.material) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat.isMeshStandardMaterial || mat.userData?.__sansiRoadPolished) continue;
      mat.userData = mat.userData || {};
      mat.userData.__sansiRoadPolished = true;
      const mName = String(mat.name || '');

      if (mat.map) {
        mat.map.anisotropy = 4;
        if (!mat.normalMap) {
          const derived = buildStatuePbrTextures(THREE, mat.map, { maxSize: 256, normalStrength: isHorse ? 1.15 : 1.7 });
          if (derived) {
            mat.normalMap = derived.normalMap;
            mat.normalScale?.set(isHorse ? 0.55 : 0.85, isHorse ? 0.55 : 0.85);
          }
        }
      }

      if (isHorse || /马体/.test(mName)) {
        mat.roughness = /鬃尾/.test(mName) ? 0.72 : 0.52;
        mat.metalness = 0.06;
        if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = 1.15;
      } else if (isWeapon && /刀|剑|器械/.test(mName) && key !== 'staff' && key !== 'shield') {
        mat.roughness = 0.30;
        mat.metalness = 0.68;
      } else if (/盾/.test(mName)) {
        mat.roughness = 0.78;
        mat.metalness = 0.06;
      } else if (/篷|帆/.test(mName)) {
        enhanceCharacterClothMaterial(THREE, mat, { kind: 'linen', repeat: 8, sheen: 0.14 });
      } else if (isBoat || /车|轮|舷|架/.test(mName)) {
        mat.roughness = Math.min(mat.roughness || 0.8, 0.74);
        mat.metalness = Math.max(mat.metalness || 0, 0.08);
      }
      mat.needsUpdate = true;
    }
  });
  return scene;
}
