// Seamless 1:1 playable 3D open main world built directly on the continuous
// 1758m x 960m full-world GLB (models/terrain/sansi-world-whitebox-current.glb).
// Features:
// - O(1) spatial-grid barycentric triangle heightfield across terrain, pads, bridges & roads
// - Domain-warped world-space PBR terrain shader with procedural bump normals (ZERO cliff banding!)
// - Imperial Chinese architecture shader with deep Forbidden-City vermilion, snow-dusted Kunlun
//   flagstones, carved timber friezes, and warm glowing shoji paper windows at dusk & night
// - Anti-aliased 5-tap HDR planar mirror reflection water with Gerstner sparkle glints
// - 6,500-instance (~58,500 curved 3D tapered blades!) rolling wind-wave meadow grass ocean
//   with interactive player & horse hoof trampling
// - 3,000+ painted alpha-cutout botanical trees, 900 shrubs, 260 craggy boulders, market stalls,
//   GPU wind-fluttering silk banners, bridge lanterns, interactive rigid-body props & living crowds

import {classifyWorldPart} from './relief-atlas.js';
import {whiteboxAnchor} from './whitebox-world-manifest.js';
import {PLACES} from './atlas-data.js';
import {buildOpenWorldLife} from './openworld-life.js';
import {
  NON_ROOFED_STRUCT_RE,
  isRoofedHall,
  buildSweptChineseArchitecture,
  extractForestAnchors,
  buildInstancedForestAndRocks,
  buildSettlementStreetscape
} from './openworld-architecture.js';
import {buildOpenWorldProps} from './openworld-physics.js';
import {createReputationSystem} from './openworld-ai.js';
import {buildSculptedOpenWorldLandmarks} from './openworld-landmarks.js';
import {createOpenWorldQuestSystem} from './openworld-quests.js';
import {repairBuildingSites} from './openworld-site-repair.js';
export {repairBuildingSites} from './openworld-site-repair.js';
export {buildSeamBiomes} from './seam-biomes.js';

const OPENWORLD_GLB = '../models/terrain/sansi-world-whitebox-current.glb';
export const WATER_SURFACE_Y = -3.5;
const WALKABLE_WATER_FLOOR = -3.28;

// Geological bands are authored in the same world-space coordinate frame as
// WHITEBOX_ANCHORS.  Keeping the centres/radii in one exported table makes
// the shader palette, site audit and offline sculpting tools agree on where a
// mountain begins, even when the whitebox GLB is replaced.
export const GEOLOGY_BANDS = Object.freeze({
  temple: Object.freeze({ center: [110, -450], radius: [235, 205], rock: 'gray-brown quartzite' }),
  wudang: Object.freeze({ center: [520, -380], radius: [220, 190], rock: 'deep blue-gray metamorphic rock' }),
  huashan: Object.freeze({ center: [-120, -390], radius: [205, 205], rock: 'pale white jointed granite' }),
  emei: Object.freeze({ center: [630, -310], radius: [220, 195], rock: 'dark columnar basalt' }),
  kunlun: Object.freeze({ center: [-720, -430], radius: [250, 220], rock: 'obsidian frozen rock and glacier' }),
  kongtong: Object.freeze({ center: [-380, -500], radius: [210, 200], rock: 'purple-red Danxia sandstone' }),
  town: Object.freeze({ center: [0, 220], radius: [185, 165], rock: 'bluestone flood embankment' })
});

export function classifyOpenWorldGeology(x, z, y = 0, slope = 0) {
  let best = { region: 'valley', weight: 0, elevationBand: 'foothill', slopeBand: slope > 0.52 ? 'cliff' : 'slope' };
  for (const [region, band] of Object.entries(GEOLOGY_BANDS)) {
    const dx = (x - band.center[0]) / band.radius[0];
    const dz = (z - band.center[1]) / band.radius[1];
    const distance = Math.hypot(dx, dz);
    const weight = Math.max(0, Math.min(1, 1 - distance));
    if (weight > best.weight) best = {
      region,
      weight,
      elevationBand: y >= 96 ? 'summit' : y >= 32 ? 'highland' : 'foothill',
      slopeBand: slope > 0.72 ? 'cliff' : slope > 0.34 ? 'slope' : 'basin'
    };
  }
  return best;
}

export class SpatialTerrainIndex {
  constructor({ xMin = -960, xMax = 1080, zMin = -580, zMax = 620, cellSize = 16 } = {}) {
    this.xMin = xMin;
    this.zMin = zMin;
    this.cellSize = cellSize;
    this.cols = Math.ceil((xMax - xMin) / cellSize);
    this.rows = Math.ceil((zMax - zMin) / cellSize);
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
    this.tris = [];
  }

  addTriangle(ax, ay, az, bx, by, bz, cx, cy, cz, priority = 0) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-6) return;
    if (Math.abs(ny) / len < 0.36) return;

    const minX = Math.min(ax, bx, cx);
    const maxX = Math.max(ax, bx, cx);
    const minZ = Math.min(az, bz, cz);
    const maxZ = Math.max(az, bz, cz);
    const idx = this.tris.length;
    this.tris.push({ ax, ay, az, bx, by, bz, cx, cy, cz, minX, maxX, minZ, maxZ, priority });

    const c0 = Math.max(0, Math.min(this.cols - 1, Math.floor((minX - this.xMin) / this.cellSize)));
    const c1 = Math.max(0, Math.min(this.cols - 1, Math.floor((maxX - this.xMin) / this.cellSize)));
    const r0 = Math.max(0, Math.min(this.rows - 1, Math.floor((minZ - this.zMin) / this.cellSize)));
    const r1 = Math.max(0, Math.min(this.rows - 1, Math.floor((maxZ - this.zMin) / this.cellSize)));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        this.cells[r * this.cols + c].push(idx);
      }
    }
  }

  addMesh(mesh, THREE, priority = 0) {
    const geo = mesh?.geometry;
    const pos = geo?.attributes?.position;
    if (!pos) return;
    mesh.updateWorldMatrix(true, false);
    const mat = mesh.matrixWorld;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const index = geo.index;
    const triCount = index ? index.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(mat);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mat);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mat);
      this.addTriangle(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, priority);
    }
  }

  sampleSurface(x, z, ymax = Infinity) {
    const col = Math.floor((x - this.xMin) / this.cellSize);
    const row = Math.floor((z - this.zMin) / this.cellSize);
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return { y: -Infinity, priority: -1 };
    const bucket = this.cells[row * this.cols + col];
    let best = -Infinity;
    let bestPriority = -1;

    for (let k = 0; k < bucket.length; k++) {
      const tr = this.tris[bucket[k]];
      if (x < tr.minX - 0.02 || x > tr.maxX + 0.02 || z < tr.minZ - 0.02 || z > tr.maxZ + 0.02) continue;
      const v0x = tr.cx - tr.ax, v0z = tr.cz - tr.az;
      const v1x = tr.bx - tr.ax, v1z = tr.bz - tr.az;
      const v2x = x - tr.ax, v2z = z - tr.az;
      const dot00 = v0x * v0x + v0z * v0z;
      const dot01 = v0x * v1x + v0z * v1z;
      const dot02 = v0x * v2x + v0z * v2z;
      const dot11 = v1x * v1x + v1z * v1z;
      const dot12 = v1x * v2x + v1z * v2z;
      const denom = dot00 * dot11 - dot01 * dot01;
      if (Math.abs(denom) < 1e-8) continue;
      const inv = 1 / denom;
      const u = (dot11 * dot02 - dot01 * dot12) * inv;
      const v = (dot00 * dot12 - dot01 * dot02) * inv;
      if (u < -0.015 || v < -0.015 || u + v > 1.015) continue;
      const y = tr.ay + u * (tr.cy - tr.ay) + v * (tr.by - tr.ay);
      if (y > ymax) continue;
      if (y > best + 0.02 || (Math.abs(y - best) <= 0.02 && tr.priority > bestPriority)) {
        best = y;
        bestPriority = tr.priority;
      }
    }
    return { y: best, priority: bestPriority };
  }

  sampleFloor(x, z, ymax = Infinity) {
    return this.sampleSurface(x, z, ymax).y;
  }
}

export function nearestOpenWorldPlace(x, z, places = PLACES) {
  let best = null, bestDist = Infinity;
  for (const place of places) {
    if (!place.region) continue;
    const anchor = whiteboxAnchor(place.region);
    if (!anchor) continue;
    const d = Math.hypot(x - anchor[0], z - anchor[1]);
    if (d < bestDist) {
      bestDist = d;
      best = { place, anchor, dist: d };
    }
  }
  return best;
}

export function isClearOfBoxes(x, z, boxes, clearance = 6.5) {
  for (const b of boxes) {
    if (x >= b.x0 - clearance && x <= b.x1 + clearance && z >= b.z0 - clearance && z <= b.z1 + clearance) {
      return false;
    }
  }
  return true;
}

function ancestryOf(node) {
  const names = [];
  let cur = node;
  while (cur) {
    if (cur.name) names.push(cur.name);
    cur = cur.parent;
  }
  return names.join('/');
}

const GLSL_NOISE_HELPERS = `
float owHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float owNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(owHash(i),owHash(i+vec2(1.,0.)),f.x),mix(owHash(i+vec2(0.,1.)),owHash(i+vec2(1.,1.)),f.x),f.y);
}
float owFbm(vec2 p){
  float v=0.0, a=0.52;
  mat2 m=mat2(0.8,-0.6,0.6,0.8);
  for(int i=0;i<3;i++){v+=a*owNoise(p);p=m*p*2.07+vec2(11.3,7.1);a*=0.48;}
  return v;
}`;

// Next-gen PBR world-space terrain material with domain-warped granite crags,
// emerald mossy meadow turf & screen-space derivative micro-normal mapping (ZERO zebra stripes!)
function makeOpenWorldTerrainMaterial(THREE, weatherUniforms, { isPad = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.90, metalness: 0.02, side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWeatherWet = weatherUniforms.uWeatherWet;
    shader.uniforms.uWeatherSnow = weatherUniforms.uWeatherSnow;
    shader.vertexShader = `varying vec3 owPos; varying vec3 owNrm;\n` + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        owPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        owNrm = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = `uniform float uWeatherWet; uniform float uWeatherSnow;
      varying vec3 owPos; varying vec3 owNrm;
      ${GLSL_NOISE_HELPERS}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float h = owPos.y;
        ${isPad ? 'if (h < -2.42) discard;' : ''}
        float up = clamp(abs(owNrm.y), 0.0, 1.0);
        float slope = 1.0 - smoothstep(0.54, 0.90, up);

        // Domain-warped organic multi-octave ground noise (ZERO horizontal contour striping!)
        float macro = owFbm(owPos.xz * 0.011);
        float mid   = owFbm(owPos.xz * 0.068 + vec2(macro * 2.4, -macro * 1.9));
        float turf  = owNoise(owPos.xz * 0.62 + vec2(11.3, 5.1));
        float micro = owNoise(owPos.xz * 3.4 + vec2(4.2, 8.7));
        float fine  = owNoise(owPos.xz * 12.5);
        float detail = macro * 0.30 + mid * 0.28 + turf * 0.22 + micro * 0.13 + fine * 0.07;

        // Lush vibrant Chinese mountain & river valley palette matching grass ocean roots!
        vec3 riverSand   = vec3(0.36, 0.33, 0.23);
        vec3 deepMeadow  = vec3(0.09, 0.24, 0.08);
        vec3 sunlitGrass = vec3(0.22, 0.40, 0.12);
        vec3 mossClover  = vec3(0.15, 0.33, 0.13);
        vec3 soilPatch   = vec3(0.24, 0.22, 0.13);
        vec3 foothill    = vec3(0.10, 0.25, 0.13);
        vec3 highland    = vec3(0.13, 0.23, 0.19);
        vec3 silkSand    = vec3(0.52, 0.41, 0.26);
        vec3 graniteDark = vec3(0.21, 0.21, 0.20);
        vec3 graniteLite = vec3(0.42, 0.40, 0.36);
        vec3 rockMoss    = vec3(0.15, 0.27, 0.13);
        vec3 snow        = vec3(0.92, 0.95, 0.98);

        float meadowMix = smoothstep(0.22, 0.78, mid * 0.58 + turf * 0.42);
        vec3 valley = mix(deepMeadow, sunlitGrass, meadowMix);
        valley = mix(valley, mossClover, smoothstep(0.38, 0.74, macro) * 0.45);
        valley = mix(valley, soilPatch, smoothstep(0.74, 0.92, mid * 0.55 + micro * 0.45) * 0.38);
        valley *= 0.80 + 0.38 * (micro * 0.58 + fine * 0.42);

        vec3 col = mix(riverSand, valley, smoothstep(-3.36, -1.55, h));
        col = mix(col, foothill, smoothstep(12.0, 46.0, h));
        col = mix(col, highland, smoothstep(46.0, 96.0, h));

        // Western Silk Road ochre dry steppes around Persia oasis (valid edge0 < edge1 smoothstep!)
        float westSteppe = (1.0 - smoothstep(-760.0, -460.0, owPos.x)) * (1.0 - smoothstep(60.0, 280.0, -owPos.z)) * (1.0 - smoothstep(22.0, 46.0, h));
        col = mix(col, silkSand * (0.84 + 0.32 * detail), westSteppe * 0.58);

        // Organic fractured granite cliff rock with moss crevices (NO zebra stripes!)
        float cragA = owFbm(vec2(owPos.x * 0.055 + owPos.z * 0.045, h * 0.075 + macro * 2.2));
        float cragB = owNoise(vec2(owPos.x * 0.28 - owPos.z * 0.22, h * 0.32));
        float crack = smoothstep(0.22, 0.62, abs(cragB - 0.5) * 2.0);
        vec3 cliffCol = mix(graniteDark, graniteLite, smoothstep(0.25, 0.78, cragA)) * (0.72 + 0.36 * crack);
        cliffCol = mix(cliffCol, rockMoss, smoothstep(0.55, 0.85, mid) * (1.0 - smoothstep(32.0, 75.0, h)) * 0.42);
        col = mix(col, cliffCol, slope * 0.90);

        // Real-world geology bands keyed by world-space region coordinates.
        // Elevation and face slope modulate each palette so basins, talus and
        // exposed cliffs read as one continuous C1 terrain surface.
        float gTemple = 1.0 - smoothstep(0.08, 1.0, length((owPos.xz - vec2(110.0, -450.0)) / vec2(235.0, 205.0)));
        float gWudang = 1.0 - smoothstep(0.08, 1.0, length((owPos.xz - vec2(520.0, -380.0)) / vec2(220.0, 190.0)));
        float gHuashan = 1.0 - smoothstep(0.08, 1.0, length((owPos.xz - vec2(-120.0, -390.0)) / vec2(205.0, 205.0)));
        float gEmei = 1.0 - smoothstep(0.08, 1.0, length((owPos.xz - vec2(630.0, -310.0)) / vec2(220.0, 195.0)));
        float gKunlun = 1.0 - smoothstep(0.08, 1.0, length((owPos.xz - vec2(-720.0, -430.0)) / vec2(250.0, 220.0)));
        float gKongtong = 1.0 - smoothstep(0.08, 1.0, length((owPos.xz - vec2(-380.0, -500.0)) / vec2(210.0, 200.0)));
        float gTown = 1.0 - smoothstep(0.08, 1.0, length((owPos.xz - vec2(0.0, 220.0)) / vec2(185.0, 165.0)));
        float geoSum = max(max(max(gTemple, gWudang), max(gHuashan, gEmei)), max(max(gKunlun, gKongtong), gTown));
        float geoSlope = clamp(slope * 1.32, 0.0, 1.0);
        float quartzStrata = 0.56 + 0.44 * smoothstep(0.30, 0.80, 0.5 + 0.5 * sin(owPos.y * 0.46 + owPos.x * 0.028));
        float graniteJoints = smoothstep(0.35, 0.76, owNoise(vec2(owPos.x * 0.12, owPos.z * 0.045)));
        float basaltColumns = smoothstep(0.18, 0.72, 0.5 + 0.5 * sin(owPos.x * 0.17 + owPos.y * 0.08));
        float danxiaLayers = smoothstep(0.18, 0.86, 0.5 + 0.5 * sin(owPos.y * 0.24 + owPos.z * 0.018));
        vec3 templeQuartz = mix(vec3(0.27, 0.25, 0.22), vec3(0.52, 0.48, 0.40), quartzStrata);
        vec3 wudangMetamorphic = mix(vec3(0.10, 0.15, 0.18), vec3(0.23, 0.29, 0.32), graniteJoints);
        vec3 huashanGranite = mix(vec3(0.54, 0.55, 0.54), vec3(0.82, 0.83, 0.80), graniteJoints);
        vec3 emeiBasalt = mix(vec3(0.08, 0.11, 0.12), vec3(0.18, 0.23, 0.23), basaltColumns);
        vec3 kunlunObsidian = mix(vec3(0.035, 0.055, 0.075), vec3(0.16, 0.23, 0.28), graniteJoints);
        vec3 kunlunGlacier = mix(kunlunObsidian, vec3(0.72, 0.84, 0.91), smoothstep(34.0, 78.0, h) * (0.52 + 0.48 * up));
        vec3 kongtongDanxia = mix(vec3(0.30, 0.10, 0.075), vec3(0.62, 0.22, 0.14), danxiaLayers);
        vec3 townBluestone = mix(vec3(0.29, 0.33, 0.34), vec3(0.48, 0.52, 0.51), smoothstep(0.18, 0.78, detail));
        vec3 geology = valley;
        geology = mix(geology, templeQuartz, gTemple);
        geology = mix(geology, wudangMetamorphic, gWudang);
        geology = mix(geology, huashanGranite, gHuashan);
        // Emei's east-facing basaltic SheShen cliff is darker and steeper,
        // while the west-facing tea slopes retain a mossy green transition.
        float emeiEast = smoothstep(0.20, 0.78, (owPos.x - 590.0) / 160.0) * geoSlope;
        geology = mix(geology, emeiBasalt, gEmei * (0.46 + 0.54 * emeiEast));
        geology = mix(geology, kunlunGlacier, gKunlun);
        geology = mix(geology, kongtongDanxia, gKongtong * (0.60 + 0.40 * geoSlope));
        // Town bluestone is a metre-scale flood embankment palette. Keep the
        // band above the dry-waterline instead of using a unitless altitude.
        float townAltitude = smoothstep(-2.30, 5.0, h);
        geology = mix(geology, townBluestone, gTown * townAltitude);
        col = mix(col, geology, clamp(geoSum * (0.58 + 0.42 * geoSlope), 0.0, 0.94));

        // Kunlun's western high-altitude snow basin. The regional mask keeps
        // snow off the western Silk Road and lower river valleys.
        float kunlunZone = 1.0 - smoothstep(0.42, 1.0, length((owPos.xz - vec2(-720.0, -430.0)) / vec2(250.0, 220.0)));
        float kunlunWest = kunlunZone * (1.0 - smoothstep(-760.0, -560.0, owPos.x));
        float westSnow = kunlunWest * smoothstep(52.0, 94.0, h + macro * 12.0);
        float highSnow = smoothstep(96.0, 132.0, h + macro * 12.0);
        float weatherDust = uWeatherSnow * smoothstep(0.26, 0.72, up) * (0.60 + 0.32 * mid);
        float snowAmt = clamp(max(max(westSnow, highSnow) * smoothstep(0.35, 0.78, up), weatherDust), 0.0, 0.95);
        col = mix(col, snow, snowAmt);

        float damp = max(1.0 - smoothstep(-3.35, -1.75, h), uWeatherWet * 0.48);
        col *= mix(1.0, 0.74, damp);
        col *= 0.80 + 0.36 * detail;

        float onIslandPad = step(885.0, owPos.x) * step(385.0, owPos.z);
        if (onIslandPad > 0.5) {
          float idist = length(owPos.xz - vec2(960.0, 480.0)) + (macro - 0.5) * 20.0;
          if (idist > 64.0) discard;
        }
        diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Pure smooth analytical world-space gradient bump (ZERO 2x2 dFdx/dFdy pixel blocks!)
          float camDist = length(cameraPosition - owPos);
          float distFade = 1.0 - smoothstep(18.0, 95.0, camDist);
          if (distFade > 0.01) {
            float e = 0.24;
            float hC = owNoise(owPos.xz * 0.42) * 0.62 + owNoise(owPos.xz * 1.85) * 0.38;
            float hX = owNoise((owPos.xz + vec2(e, 0.0)) * 0.42) * 0.62 + owNoise((owPos.xz + vec2(e, 0.0)) * 1.85) * 0.38;
            float hZ = owNoise((owPos.xz + vec2(0.0, e)) * 0.42) * 0.62 + owNoise((owPos.xz + vec2(0.0, e)) * 1.85) * 0.38;
            float bStr = mix(0.10, 0.34, 1.0 - smoothstep(0.55, 0.90, abs(owNrm.y))) * distFade;
            vec3 wPerturb = vec3((hC - hX) * bStr / e, 0.0, (hC - hZ) * bStr / e);
            normal = normalize(normal + (viewMatrix * vec4(wPerturb, 0.0)).xyz);
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float wetPuddle = uWeatherWet * smoothstep(0.44, 0.76, owNoise(owPos.xz * 0.18)) * smoothstep(0.82, 0.98, abs(owNrm.y));
        roughnessFactor = mix(roughnessFactor, 0.14, clamp(wetPuddle + uWeatherWet * 0.38, 0.0, 0.84));`);
  };
  mat.customProgramCacheKey = () => isPad ? 'sansi-openworld-pad-v4' : 'sansi-openworld-terrain-v4';
  return mat;
}

// Photoreal triplanar Chinese architectural shader:
// - Deep Forbidden-City vermilion & aged Suzhou plaster (ZERO pastel pink!)
// - Warm illuminated amber paper lattice windows glowing automatically at dusk & night!
// - Weathered irregular stone flagstones with alpine snow-drift accumulation on Kunlun!
// - Analytical micro-bump normals on masonry, carved wood & barrel roof tiles!
function makeOpenWorldArchMaterial(THREE, variant, weatherUniforms) {
  const defaults = {
    stone:      { rough: 0.86, metal: 0.03 },
    plaster:    { rough: 0.88, metal: 0.01 },
    temple:     { rough: 0.82, metal: 0.03 },
    roofSlate:  { rough: 0.58, metal: 0.12 },
    roofTemple: { rough: 0.50, metal: 0.18 },
    roofJade:   { rough: 0.46, metal: 0.20 },
    roofGold:   { rough: 0.30, metal: 0.68 },
    timber:     { rough: 0.78, metal: 0.04 },
    road:       { rough: 0.86, metal: 0.02 }
  }[variant] || { rough: 0.85, metal: 0.02 };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: defaults.rough,
    metalness: defaults.metal,
    side: /^roof/.test(variant) ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: variant === 'road',
    polygonOffsetFactor: variant === 'road' ? -2 : 0,
    polygonOffsetUnits: variant === 'road' ? -2 : 0
  });

  mat.onBeforeCompile = shader => {
    shader.uniforms.uWeatherWet = weatherUniforms.uWeatherWet;
    shader.uniforms.uWeatherSnow = weatherUniforms.uWeatherSnow;
    shader.uniforms.uLamp = weatherUniforms.uLamp || { value: 0.6 };
    shader.vertexShader = `varying vec3 oaPos; varying vec3 oaNrm;\n` + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        oaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        oaNrm = normalize(mat3(modelMatrix) * objectNormal);`);

    let body = '';
    let emissiveHook = '';
    if (variant === 'stone') {
      body = `
        float horiz = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.z : oaPos.x;
        float row = floor(oaPos.y * 2.1);
        float uBrick = horiz * 0.92 + mod(row, 2.0) * 0.5;
        float vBrick = oaPos.y * 2.1;
        float fx = fract(uBrick), fy = fract(vBrick);
        float mortar = step(0.055, fx) * step(0.08, fy);
        float blockTint = 0.80 + 0.28 * owHash(vec2(floor(uBrick), row));
        float topSlab = smoothstep(0.65, 0.92, abs(oaNrm.y));
        // Irregular weathered granite flagstone paving
        vec2 puv = oaPos.xz * 0.56;
        float pRow = floor(puv.y);
        float px = puv.x + mod(pRow, 2.0) * 0.45 + (owHash(vec2(pRow, 3.1)) - 0.5) * 0.25;
        float pMortar = step(0.045, fract(px)) * step(0.045, fract(puv.y));
        float pTint = 0.82 + 0.28 * owHash(vec2(floor(px), pRow));
        vec3 wallStone = mix(vec3(0.24, 0.23, 0.21), vec3(0.54, 0.52, 0.47) * blockTint, mortar);
        vec3 topStone  = mix(vec3(0.28, 0.27, 0.25), vec3(0.58, 0.56, 0.51) * pTint, pMortar);
        vec3 col = mix(wallStone, topStone, topSlab);
        float moss = topSlab * smoothstep(0.50, 0.80, owFbm(oaPos.xz * 0.24));
        col = mix(col, vec3(0.22, 0.34, 0.18), moss * 0.42);
        // Sparkling alpine snow drifts across Kunlun stone terraces & seams (valid edge0 < edge1!)
        float kunlunZone = 1.0 - smoothstep(0.42, 1.0, length((oaPos.xz - vec2(-720.0, -430.0)) / vec2(250.0, 220.0)));
        float alpineWest = kunlunZone * (1.0 - smoothstep(-760.0, -560.0, oaPos.x));
        float alpineSnow = alpineWest * smoothstep(52.0, 94.0, oaPos.y);
        float snowDrift = max(uWeatherSnow * 0.82, alpineSnow * 0.94) * topSlab;
        float seamSnow = clamp(snowDrift * (1.28 - pMortar * 0.42) * (0.58 + 0.62 * owFbm(oaPos.xz * 0.14)), 0.0, 0.92);
        col = mix(col, vec3(0.91, 0.95, 0.99), seamSnow);
        col *= 0.86 + 0.24 * owNoise(oaPos.xz * 2.1 + oaPos.y);
      `;
    } else if (variant === 'plaster' || variant === 'temple') {
      const isTemple = variant === 'temple';
      body = `
        float horiz = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.z : oaPos.x;
        float up = clamp(abs(oaNrm.y), 0.0, 1.0);
        float grain = owNoise(vec2(horiz, oaPos.y) * 1.9) * 0.62 + owNoise(vec2(horiz, oaPos.y) * 8.2) * 0.38;
        float storey = mod(oaPos.y, 4.4);
        float isPlinth = 1.0 - smoothstep(0.62, 0.92, storey);
        float isFrieze = smoothstep(3.55, 3.98, storey);
        float bayIdx = floor(horiz / 3.2);
        float bayPhase = fract(horiz / 3.2);
        float isPillar = (1.0 - smoothstep(0.04, 0.09, bayPhase)) + smoothstep(0.91, 0.96, bayPhase);
        isPillar = clamp(isPillar, 0.0, 1.0) * (1.0 - up);
        float inWinX = smoothstep(0.24, 0.27, bayPhase) * (1.0 - smoothstep(0.73, 0.76, bayPhase));
        float inWinY = smoothstep(1.38, 1.50, storey) * (1.0 - smoothstep(2.92, 3.04, storey));
        float isWin = inWinX * inWinY * (1.0 - up);
        float gridX = smoothstep(0.14, 0.23, abs(fract(bayPhase * 10.0) - 0.5));
        float gridY = smoothstep(0.14, 0.23, abs(fract(storey * 3.8) - 0.5));
        float lattice = gridX * gridY;

        // Deep rich Forbidden-City vermilion & warm aged Suzhou plaster with ground damp weathering
        vec3 baseWall = ${isTemple ? 'vec3(0.36, 0.072, 0.056)' : 'vec3(0.76, 0.72, 0.63)'} * (0.82 + 0.28 * grain);
        float dampBase = 1.0 - smoothstep(0.85, 2.2, storey);
        baseWall *= mix(1.0, 0.84, dampBase * (1.0 - up));
        vec3 plinthCol = ${isTemple ? 'vec3(0.45, 0.43, 0.39)' : 'vec3(0.38, 0.39, 0.38)'} * (0.86 + 0.22 * grain);
        vec3 pillarCol = ${isTemple ? 'vec3(0.28, 0.058, 0.045)' : 'vec3(0.24, 0.16, 0.10)'};
        // Polychrome Suzhou/Imperial painted wood frieze (彩画)
        float friezePat = 0.78 + 0.22 * sin(horiz * 7.5);
        vec3 friezeCol = ${isTemple ? 'vec3(0.08, 0.26, 0.30)' : 'vec3(0.26, 0.19, 0.13)'} * friezePat;
        vec3 winPaper  = mix(vec3(0.16, 0.13, 0.10), vec3(0.78, 0.58, 0.32), clamp(uLamp * 0.65, 0.0, 1.0));
        vec3 winFrame  = ${isTemple ? 'vec3(0.40, 0.18, 0.10)' : 'vec3(0.28, 0.19, 0.11)'};

        vec3 col = mix(baseWall, plinthCol, isPlinth * (1.0 - up));
        col = mix(col, friezeCol, isFrieze * (1.0 - up) * 0.82);
        col = mix(col, mix(winFrame, winPaper, lattice), isWin * 0.94);
        col = mix(col, pillarCol, isPillar * 0.96);
        col *= mix(1.0, 0.62, clamp(-oaNrm.y, 0.0, 1.0));
      `;
      // Warm amber interior lantern glow shining through paper lattice windows at dusk & night!
      emissiveHook = `
        {
          float horizE = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.z : oaPos.x;
          float upE = clamp(abs(oaNrm.y), 0.0, 1.0);
          float stE = mod(oaPos.y, 4.4);
          float bayId = floor(horizE / 3.2) + floor(oaPos.y / 4.4) * 13.0;
          float bayPh = fract(horizE / 3.2);
          float wX = smoothstep(0.25, 0.28, bayPh) * (1.0 - smoothstep(0.72, 0.75, bayPh));
          float wY = smoothstep(1.40, 1.52, stE) * (1.0 - smoothstep(2.90, 3.02, stE));
          float gX = smoothstep(0.16, 0.25, abs(fract(bayPh * 10.0) - 0.5));
          float gY = smoothstep(0.16, 0.25, abs(fract(stE * 3.8) - 0.5));
          float litChance = step(0.28, owHash(vec2(bayId, floor(oaPos.x * 0.1 + oaPos.z * 0.1))));
          float glowAmt = wX * wY * gX * gY * (1.0 - upE) * litChance * clamp(uLamp, 0.0, 2.2);
          totalEmissiveRadiance += vec3(1.18, 0.62, 0.18) * glowAmt * 0.85;
        }`;
    } else if (variant.startsWith('roof')) {
      const palette = variant === 'roofTemple'
        ? 'vec3(0.42, 0.13, 0.09)'
        : variant === 'roofJade'
          ? 'vec3(0.10, 0.28, 0.30)'
          : variant === 'roofGold'
            ? 'vec3(0.82, 0.62, 0.22)'
            : 'vec3(0.14, 0.19, 0.23)';
      body = `
        float ribCoord = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.z : oaPos.x;
        float slopeCoord = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.x : oaPos.z;
        float flute = 0.72 + 0.28 * sin(ribCoord * 14.5);
        float course = 0.82 + 0.18 * smoothstep(0.0, 0.24, fract(slopeCoord * 2.5 + oaPos.y * 2.3));
        float weather = 0.86 + 0.24 * owNoise(oaPos.xz * 0.45);
        vec3 col = ${palette} * flute * course * weather;
        float up = clamp(oaNrm.y, 0.0, 1.0);
        float kunlunZone = 1.0 - smoothstep(0.42, 1.0, length((oaPos.xz - vec2(-720.0, -430.0)) / vec2(250.0, 220.0)));
        float alpineWest = kunlunZone * (1.0 - smoothstep(-760.0, -560.0, oaPos.x));
        float alpineSnow = alpineWest * smoothstep(52.0, 94.0, oaPos.y);
        float snowCap = clamp(max(uWeatherSnow * 0.84, alpineSnow * 0.92) * smoothstep(0.22, 0.72, up), 0.0, 0.92);
        col = mix(col, vec3(0.92, 0.95, 0.98), snowCap);
      `;
    } else if (variant === 'road') {
      body = `
        // Weathered ancient stone flagstone imperial road with mossy crevices & alpine snow!
        vec2 ruv = oaPos.xz * 0.55;
        float rRow = floor(ruv.y);
        float rx = ruv.x + mod(rRow, 2.0) * 0.45;
        float noise = owFbm(oaPos.xz * 0.24) * 0.55 + owNoise(oaPos.xz * 2.8) * 0.45;
        float slabX = step(0.055, fract(rx));
        float slabY = step(0.065, fract(ruv.y));
        float seam = slabX * slabY;
        vec3 earth = vec3(0.36, 0.33, 0.27);
        vec3 stone = vec3(0.56, 0.53, 0.47) * (0.82 + 0.28 * owHash(vec2(floor(rx), rRow)));
        vec3 col = mix(earth * 0.72, mix(earth, stone, 0.68), seam) * (0.84 + 0.28 * noise);
        float kunlunZone = 1.0 - smoothstep(0.42, 1.0, length((oaPos.xz - vec2(-720.0, -430.0)) / vec2(250.0, 220.0)));
        float alpineWest = kunlunZone * (1.0 - smoothstep(-760.0, -560.0, oaPos.x));
        float alpineSnow = alpineWest * smoothstep(52.0, 94.0, oaPos.y);
        float snowAmt = clamp(max(uWeatherSnow * 0.78, alpineSnow * 0.92) * (1.22 - seam * 0.38) * (0.55 + 0.62 * owFbm(oaPos.xz * 0.16)), 0.0, 0.92);
        col = mix(col, vec3(0.91, 0.95, 0.98), snowAmt);
      `;
    } else {
      body = `
        float grain = 0.82 + 0.26 * owNoise(vec2(oaPos.x + oaPos.z, oaPos.y * 3.8) * 2.4);
        vec3 col = vec3(0.30, 0.18, 0.11) * grain;
      `;
    }

    shader.fragmentShader = `uniform float uWeatherWet; uniform float uWeatherSnow; uniform float uLamp;
      varying vec3 oaPos; varying vec3 oaNrm;
      ${GLSL_NOISE_HELPERS}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          ${body}
          col *= mix(1.0, 0.78, uWeatherWet * 0.52);
          diffuseColor.rgb = col;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${emissiveHook}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.16, uWeatherWet * 0.64 * smoothstep(0.1, 0.9, abs(oaNrm.y) + 0.3));`);
  };
  mat.customProgramCacheKey = () => `sansi-openworld-arch-${variant}-v4`;
  return mat;
}

// AAA world-space animated jade-turquoise river & sea shader with 5-tap softened HDR planar reflections!
function makeOpenWorldWaterMaterial(THREE, waterUniforms, reflectUniforms = null) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x134448,
    roughness: 0.10,
    metalness: 0.28,
    transparent: true,
    opacity: 0.93
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWaterTime = waterUniforms.uWaterTime;
    shader.uniforms.uWaterSun = waterUniforms.uWaterSun;
    shader.uniforms.uWaterSky = waterUniforms.uWaterSky;
    shader.uniforms.uWaterGlow = waterUniforms.uWaterGlow;
    shader.uniforms.uReflectTex = reflectUniforms?.uReflectTex || { value: null };
    shader.uniforms.uReflectMatrix = reflectUniforms?.uReflectMatrix || { value: new THREE.Matrix4() };
    shader.uniforms.uReflectStrength = reflectUniforms?.uReflectStrength || { value: 0.0 };

    shader.vertexShader = `uniform mat4 uReflectMatrix; varying vec3 owWatPos; varying vec4 owRefUv;\n` + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 owWp4 = modelMatrix * vec4(transformed, 1.0);
        owWatPos = owWp4.xyz;
        owRefUv = uReflectMatrix * owWp4;`);
    shader.fragmentShader = `uniform float uWaterTime; uniform vec3 uWaterSun; uniform vec3 uWaterSky; uniform vec3 uWaterGlow;
      uniform sampler2D uReflectTex; uniform float uReflectStrength;
      varying vec3 owWatPos; varying vec4 owRefUv;
      ${GLSL_NOISE_HELPERS}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float t = uWaterTime;
        float flowA = owNoise(owWatPos.xz * 0.055 + vec2(t * 0.24, t * 0.08));
        float flowB = owNoise(owWatPos.xz * 0.20 - vec2(t * 0.36, -t * 0.19));
        float fineR = owNoise(owWatPos.xz * 0.92 + vec2(t * 0.74, t * 0.42));
        float wave = flowA * 0.46 + flowB * 0.34 + fineR * 0.20;

        float openSea = smoothstep(720.0, 960.0, owWatPos.x);
        vec3 riverDeep = vec3(0.04, 0.18, 0.22);
        vec3 riverJade = vec3(0.10, 0.34, 0.34);
        vec3 seaDeep   = vec3(0.03, 0.14, 0.26);
        vec3 seaMid    = vec3(0.08, 0.28, 0.40);
        vec3 baseDeep = mix(riverDeep, seaDeep, openSea);
        vec3 baseMid  = mix(riverJade, seaMid, openSea);
        vec3 col = mix(baseDeep, baseMid, smoothstep(0.24, 0.78, wave));

        float crest = smoothstep(0.70, 0.92, wave);
        col = mix(col, vec3(0.72, 0.88, 0.90), crest * 0.26);
        diffuseColor.rgb = col;`)
      .replace('#include <tonemapping_fragment>', `{
        vec3 wV = normalize(cameraPosition - owWatPos);
        float t = uWaterTime;
        float nx = (owNoise(owWatPos.xz * 0.26 + vec2(t * 0.42, 0.0)) - 0.5) * 0.18
                 + (owNoise(owWatPos.xz * 1.18 - vec2(0.0, t * 0.78)) - 0.5) * 0.085
                 + (owNoise(owWatPos.xz * 3.1 + vec2(t * 1.1, -t * 0.7)) - 0.5) * 0.04;
        float nz = (owNoise(owWatPos.xz * 0.26 + vec2(3.7, t * 0.35)) - 0.5) * 0.18
                 + (owNoise(owWatPos.xz * 1.18 + vec2(t * 0.62, 5.1)) - 0.5) * 0.085
                 + (owNoise(owWatPos.xz * 3.1 + vec2(-t * 0.85, t * 1.05)) - 0.5) * 0.04;
        vec3 wN = normalize(vec3(nx, 1.0, nz));
        float fres = pow(1.0 - clamp(dot(wN, wV), 0.0, 1.0), 3.0);
        vec3 skyRefl = mix(uWaterSky * 0.32, uWaterSky * 0.92, fres);

        // 5-tap softened HDR planar mirror reflection (smooth, anti-aliased ripples!)
        if (uReflectStrength > 0.01 && owRefUv.w > 0.01) {
          vec2 baseUv = owRefUv.xy / owRefUv.w + vec2(nx, nz) * 0.11;
          vec2 eps = vec2(0.0022, 0.0042);
          vec3 p0 = texture2D(uReflectTex, clamp(baseUv, vec2(0.01), vec2(0.99))).rgb;
          vec3 p1 = texture2D(uReflectTex, clamp(baseUv + vec2(eps.x, 0.0), vec2(0.01), vec2(0.99))).rgb;
          vec3 p2 = texture2D(uReflectTex, clamp(baseUv - vec2(eps.x, 0.0), vec2(0.01), vec2(0.99))).rgb;
          vec3 p3 = texture2D(uReflectTex, clamp(baseUv + vec2(0.0, eps.y), vec2(0.01), vec2(0.99))).rgb;
          vec3 p4 = texture2D(uReflectTex, clamp(baseUv - vec2(0.0, eps.y), vec2(0.01), vec2(0.99))).rgb;
          vec3 planarCol = p0 * 0.36 + (p1 + p2 + p3 + p4) * 0.16;
          skyRefl = mix(skyRefl, planarCol, clamp(uReflectStrength, 0.0, 0.88));
        }

        vec3 wH = normalize(normalize(uWaterSun) + wV);
        float spec = pow(max(dot(wN, wH), 0.0), 110.0) * max(uWaterSun.y, 0.08);
        float sheen = pow(max(dot(wN, wH), 0.0), 16.0) * 0.22 * max(uWaterSun.y, 0.08);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, skyRefl, clamp(fres * 0.64 + 0.18, 0.0, 0.78));
        gl_FragColor.rgb += uWaterGlow * (spec * 2.2 + sheen);
      }
      #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => 'sansi-openworld-water-reflect-v5';
  return mat;
}

function makeOpenWorldFerryMaterial(THREE, weatherUniforms) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.04 });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWeatherWet = weatherUniforms.uWeatherWet;
    shader.uniforms.uWeatherSnow = weatherUniforms.uWeatherSnow;
    shader.vertexShader = `varying vec3 ofPos; varying vec3 ofNrm;\n` + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        ofPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        ofNrm = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = `uniform float uWeatherWet; uniform float uWeatherSnow;
      varying vec3 ofPos; varying vec3 ofNrm;
      ${GLSL_NOISE_HELPERS}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float h = ofPos.y;
        float up = clamp(abs(ofNrm.y), 0.0, 1.0);
        float grain = 0.86 + 0.24 * owNoise(ofPos.xz * 1.5 + h);
        vec3 stone = vec3(0.48, 0.46, 0.41);
        vec3 plaster = vec3(0.76, 0.72, 0.64);
        vec3 timber = vec3(0.28, 0.18, 0.11);
        vec3 slateRoof = vec3(0.14, 0.20, 0.24);
        vec3 col = mix(stone, plaster, smoothstep(0.4, 1.5, h));
        float bay = fract((ofPos.x + ofPos.z) / 3.0);
        float timberTrim = (1.0 - smoothstep(0.05, 0.10, bay)) * (1.0 - up);
        col = mix(col, timber, clamp(smoothstep(2.2, 3.1, h) * (1.0 - up) * 0.45 + timberTrim * 0.65, 0.0, 0.85));
        float isRoof = smoothstep(3.2, 4.6, h) * smoothstep(0.30, 0.75, up);
        float flute = 0.78 + 0.22 * sin((ofPos.x + ofPos.z) * 12.0);
        col = mix(col, slateRoof * flute, isRoof);
        col = mix(col, vec3(0.90, 0.94, 0.97), uWeatherSnow * isRoof * 0.78);
        diffuseColor.rgb = col * grain * mix(1.0, 0.80, uWeatherWet * 0.45);`);
  };
  mat.customProgramCacheKey = () => 'sansi-openworld-ferry-v3';
  return mat;
}

// TRUE OCEAN OF 6,500 GPU-INSTANCED CURVED 3D TAPERED GRASS BLADE CLUSTERS (~58,500 BLADES in 1 draw call!)
// Features rolling Ghost-of-Tsushima wind waves, sunlit golden tips, scattered wildflowers,
// seamless outer radial taper, AND interactive player & horse hoof trampling!
function createStreamingGrassCarpet(THREE, root, heightfield, weatherUniforms, { count = 6500, radius = 46 } = {}) {
  // Build a genuine 3D curved multi-blade tuft geometry (9 arched tapered blades per instance!)
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const bladesPerTuft = 9;
  let vBase = 0;

  for (let b = 0; b < bladesPerTuft; b++) {
    const ang = (b / bladesPerTuft) * Math.PI * 2 + (b % 3) * 0.31;
    const radial = 0.08 + (b % 3) * 0.16;
    const ox = Math.cos(ang) * radial;
    const oz = Math.sin(ang) * radial;
    const bh = 0.36 + ((b * 37) % 10) * 0.038;
    const bw = 0.048 + (b % 2) * 0.014;
    const lean = 0.10 + (b % 4) * 0.055;
    const cs = Math.cos(ang), sn = Math.sin(ang);
    const tx = -sn, tz = cs;

    // 3-tier curved tapered blade: base -> mid -> pointed tip (5 verts, 3 tris per blade)
    const x0 = ox, z0 = oz;
    const x1 = ox + cs * lean * 0.42, y1 = bh * 0.52, z1 = oz + sn * lean * 0.42;
    const x2 = ox + cs * lean,        y2 = bh,        z2 = oz + sn * lean;

    positions.push(
      x0 - tx * bw, 0,  z0 - tz * bw,
      x0 + tx * bw, 0,  z0 + tz * bw,
      x1 - tx * bw * 0.55, y1, z1 - tz * bw * 0.55,
      x1 + tx * bw * 0.55, y1, z1 + tz * bw * 0.55,
      x2, y2, z2
    );
    for (let k = 0; k < 5; k++) normals.push(cs * 0.18, 0.96, sn * 0.18);
    uvs.push(0, 0, 1, 0, 0, 0.52, 1, 0.52, 0.5, 1.0);
    indices.push(
      vBase, vBase + 1, vBase + 2,
      vBase + 1, vBase + 3, vBase + 2,
      vBase + 2, vBase + 3, vBase + 4
    );
    vBase += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const timeU = { value: 0 };
  const actorPosU = { value: new THREE.Vector3(0, -999, 0) };
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uGrassTime = timeU;
    shader.uniforms.uWindSpeed = weatherUniforms.uWindSpeed;
    shader.uniforms.uActorPos = actorPosU;
    shader.uniforms.uSunDir = weatherUniforms.uSunDir || { value: new THREE.Vector3(0.6, 0.4, -0.4).normalize() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uGrassTime; uniform float uWindSpeed; uniform vec3 uActorPos;\nvarying float vBladeH; varying float vWindWave; varying vec3 vGrWPos;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBladeH = uv.y;
        vec4 grWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        // Rolling wind wave rippling organically across the meadow!
        float macroWave = sin(uGrassTime * 2.0 + grWp.x * 0.17 + grWp.z * 0.13) * 0.65
                        + cos(uGrassTime * 3.1 + grWp.x * 0.34 - grWp.z * 0.29) * 0.35;
        vWindWave = macroWave * 0.5 + 0.5;
        float sway = (macroWave * 0.16 + 0.04) * uWindSpeed * uv.y * uv.y;
        transformed.x += sway;
        transformed.z += sway * 0.62;
        transformed.y -= abs(sway) * 0.28;

        // Interactive player & horse hoof trampling (bends grass cleanly outward underfoot!)
        vec2 toBlade = grWp.xz - uActorPos.xz;
        float distA = length(toBlade);
        float push = (1.0 - smoothstep(0.25, 1.95, distA)) * step(abs(grWp.y - uActorPos.y), 2.4);
        if (push > 0.001) {
          vec2 dir = toBlade / max(distA, 0.05);
          transformed.x += dir.x * push * 0.42 * uv.y;
          transformed.z += dir.y * push * 0.42 * uv.y;
          transformed.y -= push * 0.24 * uv.y;
        }
        vGrWPos = grWp.xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nvarying float vBladeH; varying float vWindWave; varying vec3 vGrWPos;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Rich soil-matched root -> vibrant emerald mid -> sunlit golden-jade wind-rippled tip!
        vec3 rootC = vec3(0.08, 0.18, 0.06);
        vec3 midC  = vec3(0.18, 0.38, 0.11);
        vec3 tipC  = mix(vec3(0.34, 0.54, 0.18), vec3(0.56, 0.62, 0.24), vWindWave * 0.65);
        vec3 grad = mix(rootC, midC, smoothstep(0.0, 0.52, vBladeH));
        grad = mix(grad, tipC, smoothstep(0.45, 1.0, vBladeH));
        diffuseColor.rgb *= grad;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 grV = normalize(cameraPosition - vGrWPos);
        float backlit = pow(clamp(dot(-normalize(uSunDir), grV), 0.0, 1.0), 3.0) * vBladeH;
        totalEmissiveRadiance += diffuseColor.rgb * (0.14 * vBladeH + 0.38 * backlit);`);
  };
  mat.customProgramCacheKey = () => 'sansi-ow-grass-ocean-v3';

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'openworld-grass-carpet';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const offsets = [];
  for (let i = 0; i < count; i++) {
    // Golden-angle Vogel disk distribution: ultra-dense lush carpet near camera, smooth fade to 46m!
    const phi = i * 2.3999632;
    const norm = (i + 0.5) / count;
    const baseR = Math.pow(norm, 0.56) * radius;
    const h1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(i * 78.233 + 1.3) * 43758.5453) % 1;
    const fadeRim = 1.0 - Math.max(0, (baseR - radius * 0.78) / (radius * 0.22)) * 0.62;
    offsets.push({
      dx: Math.cos(phi) * baseR + (h1 - 0.5) * 0.85,
      dz: Math.sin(phi) * baseR + (h2 - 0.5) * 0.85,
      scale: (0.72 + h1 * 0.78) * fadeRim,
      yaw: (i * 1.73) % (Math.PI * 2),
      flower: h2 > 0.94,
      flowerKind: i % 3,
      tint: 0.82 + ((i * 7) % 11) * 0.032
    });
  }

  let anchorX = Infinity, anchorZ = Infinity;

  function snapAround(px, pz, boxes) {
    const gx = Math.round(px / 3.5) * 3.5;
    const gz = Math.round(pz / 3.5) * 3.5;
    if (Math.hypot(gx - anchorX, gz - anchorZ) < 3.4) return;
    anchorX = gx; anchorZ = gz;

    for (let i = 0; i < count; i++) {
      const o = offsets[i];
      const x = gx + o.dx;
      const z = gz + o.dz;
      const hit = heightfield.sampleSurface(x, z, 200);
      const y = hit.y;
      const isNaturalMeadow = hit.priority === 0;
      const inSnow = x < -360 && y > 44;
      const valid = isNaturalMeadow && Number.isFinite(y) && y >= -1.55 && y < 88 && !inSnow && isClearOfBoxes(x, z, boxes, 2.0);
      if (!valid) {
        dummy.position.set(x, -999, z);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const y2 = heightfield.sampleFloor(x + 1.0, z + 1.0, y + 4);
        if (!Number.isFinite(y2) || Math.abs(y2 - y) > 0.82) {
          dummy.position.set(x, -999, z);
          dummy.scale.set(0.001, 0.001, 0.001);
        } else {
          dummy.position.set(x, y - 0.03, z);
          dummy.rotation.set(0, o.yaw, 0);
          dummy.scale.set(o.scale, o.scale * (0.82 + (i % 3) * 0.16), o.scale);
        }
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (o.flower) {
        if (o.flowerKind === 0) col.setRGB(1.45, 1.32, 0.72);
        else if (o.flowerKind === 1) col.setRGB(1.38, 1.36, 1.28);
        else col.setRGB(1.22, 0.96, 1.34);
      } else {
        col.setRGB(0.88 * o.tint, 1.02 * o.tint, 0.84 * o.tint);
      }
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  return {
    mesh,
    update(dt, px, pz, boxes, py = 0) {
      timeU.value += Math.min(0.06, Math.max(0, dt || 0));
      if (Number.isFinite(px) && Number.isFinite(pz)) {
        actorPosU.value.set(px, py || 0, pz);
        snapAround(px, pz, boxes);
      }
    }
  };
}

let cachedAssetPromise = null;

export async function preloadOpenWorldAsset(THREE) {
  if (!cachedAssetPromise) {
    globalThis.__SHANSI_THREE = THREE;
    cachedAssetPromise = import('../vendor/GLTFLoader.js').then(({ GLTFLoader }) => {
      const loader = new GLTFLoader();
      return loader.loadAsync(new URL(OPENWORLD_GLB, import.meta.url).href);
    }).then(gltf => {
      const scene = gltf.scene;
      // Lift drowned town-campus (三四镇广场 was at y=-6.4 below river y=-3.5!) onto a dry carved
      // Jiangnan bluestone canal embankment (+4.15m -> plaza at y=-2.25m, 1.25m high & dry above water!)
      const townCampus = scene.getObjectByName('town-campus');
      if (townCampus && !townCampus.userData.__owDryLifted) {
        townCampus.userData.__owDryLifted = true;
        townCampus.position.y += 4.15;
      }
      scene.updateMatrixWorld(true);
      const heightfield = new SpatialTerrainIndex();
      const bodyBoxes = [];
      const buildingSpecs = [];
      const openTerraceSpecs = [];
      const terraceSlabBoxes = [];
      const forestMeshes = [];
      const box = new THREE.Box3();

      scene.traverse(o => {
        const path = ancestryOf(o);
        if (/角色\s*·\s*八人可选|角色三视图审查台|选角台/.test(path)) {
          o.visible = false;
          return;
        }
        if (!o.isMesh) return;
        const hadNoNormals = !o.geometry?.attributes?.normal;
        if (hadNoNormals && o.geometry?.attributes?.position) {
          o.geometry.computeVertexNormals();
        }
        o.userData.__owHadNoNormals = hadNoNormals;
        o.userData.__owPath = path;
        const matName = Array.isArray(o.material) ? (o.material[0]?.name || '') : (o.material?.name || '');
        const role = classifyWorldPart(path, matName);
        o.userData.__owRole = role;
        if (role === 'review' || role === 'section') {
          o.visible = false;
          return;
        }
        // Record every thin mountain terrace slab & town canal plaza so we dress each one with
        // deep carved stone retaining walls (高台挡墙护坡) reaching cleanly into bedrock/riverbed!
        if (/台地|三四镇中心广场/.test(o.name || '')) {
          box.setFromObject(o);
          const dx = box.max.x - box.min.x, dz = box.max.z - box.min.z;
          if (dx >= 6 && dz >= 6 && dx <= 120 && dz <= 120) {
            terraceSlabBoxes.push({
              name: o.name || '',
              x0: box.min.x, x1: box.max.x,
              y0: box.min.y, y1: box.max.y,
              z0: box.min.z, z1: box.max.z
            });
          }
        }
        if (role === 'forest') {
          forestMeshes.push(o);
        } else if (role === 'terrain' || role === 'pad') {
          heightfield.addMesh(o, THREE, role === 'pad' ? 1 : 0);
        } else if (role === 'road' || role === 'stone' || /04_Bridges|05_Yanhui_Ferry/.test(path)) {
          heightfield.addMesh(o, THREE, /04_Bridges/.test(path) ? 3 : 2);
        } else if (hadNoNormals && /^(西域织市|石关驿|峡口山寨|双溪渡|柳巷拳馆|竹溪铁铺|芦湾水驿|盐湾集|海门船行|海岛远行)$/.test(path)) {
          heightfield.addMesh(o, THREE, 1);
        } else if (role === 'wall' && /body/.test(path)) {
          box.setFromObject(o);
          const dx = box.max.x - box.min.x, dy = box.max.y - box.min.y, dz = box.max.z - box.min.z;
          const buildingRoot = o.parent?.name?.startsWith('building-') ? o.parent : null;
          const spec = {
            path,
            x0: box.min.x, x1: box.max.x,
            y0: box.min.y, y1: box.max.y,
            z0: box.min.z, z1: box.max.z,
            root: buildingRoot
          };
          if (NON_ROOFED_STRUCT_RE.test(path)) {
            openTerraceSpecs.push(spec);
          } else if (dx > 2.2 && dz > 2.2 && dy > 1.8 && dx < 65 && dz < 65) {
            bodyBoxes.push({
              x0: box.min.x + 0.35, x1: box.max.x - 0.35,
              y0: box.min.y, y1: box.max.y,
              z0: box.min.z + 0.35, z1: box.max.z - 0.35,
              root: buildingRoot
            });
            buildingSpecs.push(spec);
          }
        }
      });

      // Reconcile whole building groups against the final terrain index after
      // all terrain/pad/road meshes have been registered.  Invalid submerged
      // halls are hidden and removed from collision; stable sites are shifted
      // as one group so walls, eaves, thresholds and foundations stay together.
      const siteRepair = repairBuildingSites(buildingSpecs, bodyBoxes, heightfield, {waterY: WATER_SURFACE_Y});
      for (const spec of buildingSpecs) {
        if (!spec.__siteInvalid) continue;
        spec.root.visible = false;
      }
      const liveBodyBoxes = bodyBoxes.filter(box => box.root?.visible !== false);

      const forestAnchors = extractForestAnchors(THREE, forestMeshes, heightfield, {
        cell: 13,
        maxTrees: 3200,
        bodyBoxes: liveBodyBoxes,
        terraceSlabBoxes
      });
      return { gltfScene: scene, heightfield, bodyBoxes: liveBodyBoxes, buildingSpecs, openTerraceSpecs, terraceSlabBoxes, forestAnchors, siteRepair };
    }).catch(err => {
      cachedAssetPromise = null;
      throw err;
    });
  }
  return cachedAssetPromise;
}

export function createOpenWorldBuilder(asset) {
  return function buildOpenWorld(b, a) {
    const { THREE, M, at, B, C, plaque, lantern, pine, ginkgo, boulder, waterUniforms, weatherUniforms, waterReflectUniforms, soundscape, remoteConfig } = b;
    const root = a.root;
    const { gltfScene, heightfield, bodyBoxes, buildingSpecs = [], openTerraceSpecs = [], terraceSlabBoxes = [], forestAnchors = [], siteRepair = {shifted: 0, submerged: 0, retainingWalls: 0, steppedSites: 0, townSitesRaised: 0, validBuildings: buildingSpecs.length} } = asset;

    const wU = weatherUniforms || {
      uWeatherWet: { value: 0 },
      uWeatherSnow: { value: 0 },
      uCloudCover: { value: 0.34 },
      uRainIntensity: { value: 0 },
      uWindSpeed: { value: 1.0 }
    };
    if (!wU.uWindTime) wU.uWindTime = { value: 0 };
    if (!wU.uLamp) wU.uLamp = { value: 0.6 };
    if (!wU.uSunDir) wU.uSunDir = waterUniforms?.uWaterSun || { value: new THREE.Vector3(0.6, 0.4, -0.4).normalize() };

    const watU = waterUniforms || {
      uWaterTime: { value: 0 },
      uWaterSun: { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() },
      uWaterSky: { value: new THREE.Color(0x9bc0d6) },
      uWaterGlow: { value: new THREE.Color(0xffe0aa) }
    };

    const worldModel = gltfScene.clone(true);
    worldModel.name = 'openworld-continent';

    const matTerrain = makeOpenWorldTerrainMaterial(THREE, wU, { isPad: false });
    const matPad     = makeOpenWorldTerrainMaterial(THREE, wU, { isPad: true });
    const matFerry   = makeOpenWorldFerryMaterial(THREE, wU);
    const matWater   = makeOpenWorldWaterMaterial(THREE, watU, waterReflectUniforms);
    const matRoad       = makeOpenWorldArchMaterial(THREE, 'road', wU);
    const matRoofTemple = makeOpenWorldArchMaterial(THREE, 'roofTemple', wU);
    const matRoofJade   = makeOpenWorldArchMaterial(THREE, 'roofJade', wU);
    const matRoofSlate  = makeOpenWorldArchMaterial(THREE, 'roofSlate', wU);
    const matRoofGold   = makeOpenWorldArchMaterial(THREE, 'roofGold', wU);
    const matWallPlaster= makeOpenWorldArchMaterial(THREE, 'plaster', wU);
    const matWallTemple = makeOpenWorldArchMaterial(THREE, 'temple', wU);
    const matStone      = makeOpenWorldArchMaterial(THREE, 'stone', wU);
    const matTimber     = makeOpenWorldArchMaterial(THREE, 'timber', wU);
    const matGold       = M.gold || matRoofGold;

    const waterMeshes = [];
    let rIdx = 0;
    worldModel.traverse(o => {
      if (!o.isMesh) return;
      const path = o.userData.__owPath || ancestryOf(o);
      const role = o.userData.__owRole || classifyWorldPart(path, '');
      const hadNoNormals = Boolean(o.userData.__owHadNoNormals);

      // Hide raw low-poly cone forest massing, boxy whitebox roofs & stray roofs on docks/pools/terraces!
      if (role === 'review' || role === 'section' || (role === 'forest' && forestAnchors.length > 0)) {
        o.visible = false;
        return;
      }
      if (role === 'roof' && (/坡屋面|屋脊|前檐|门楼檐|脊饰/.test(path) || NON_ROOFED_STRUCT_RE.test(path))) {
        o.visible = false;
        return;
      }
      // Hide un-textured overhanging raw whitebox cloister slabs & legacy eaves across sects
      if (/前院[东西]廊|紫霄宫[东西]廊|峨眉[东西]廊|玉泉院西廊|前檐|门楼檐|脊饰/.test(path)) {
        o.visible = false;
        return;
      }
      o.castShadow = role !== 'water' && role !== 'road' && role !== 'pad' && role !== 'terrain';
      o.receiveShadow = true;

      if (/05_Yanhui_Ferry/.test(path) || (hadNoNormals && /^(西域织市|石关驿|峡口山寨|双溪渡|柳巷拳馆|竹溪铁铺|芦湾水驿|盐湾集|海门船行|海岛远行)$/.test(path))) {
        o.material = matFerry;
      } else if (role === 'terrain') {
        o.material = matTerrain;
      } else if (role === 'pad') {
        o.material = matPad;
        if (/竹溪铁铺/.test(path)) o.position.y -= 0.16;
      } else if (role === 'water') {
        o.material = matWater;
        if (rIdx++ > 0) o.position.y += 0.12;
        waterMeshes.push(o);
      } else if (role === 'road') {
        o.material = matRoad;
        o.position.y += 0.16;
      } else if (role === 'roof') {
        if (/屋脊/.test(path)) o.material = matRoofGold;
        else if (/武当|wudang-campus|峨眉|emei-campus/i.test(path)) o.material = matRoofJade;
        else if (/少林|temple-campus|石灯院|ming-campus/i.test(path)) o.material = matRoofTemple;
        else o.material = matRoofSlate;
      } else if (role === 'timber') {
        o.material = matTimber;
      } else if (role === 'wall') {
        o.material = /少林|temple-campus|石灯院|ming-campus|财神/i.test(path) ? matWallTemple : matWallPlaster;
      } else if (role === 'stone') {
        o.material = matStone;
      } else if (role === 'statue') {
        o.material = matGold;
      } else {
        o.material = matTimber;
      }
    });
    root.add(worldModel);

    // Upgrade true enclosed halls with swept Chinese roofs, ridges, Dougong brackets, palace portals,
    // deep bedrock retaining podiums, and carved mountain terrace retaining walls (ZERO floating slabs or flooded homes!)
    const liveBuildingSpecs = buildingSpecs.filter(spec => !spec.__siteInvalid);
    const archStats = buildSweptChineseArchitecture(THREE, root, liveBuildingSpecs, {
      temple: matRoofTemple,
      jade: matRoofJade,
      slate: matRoofSlate,
      ridge: matRoofGold,
      timber: matTimber,
      stone: matStone
    }, openTerraceSpecs, terraceSlabBoxes);

    // Replace raw cone forests with 3,000+ painted alpha-cutout trees, 900 shrubs & 260 craggy boulders!
    const forestStats = buildInstancedForestAndRocks(THREE, root, forestAnchors, heightfield, wU, M);

    const sea = new THREE.Mesh(new THREE.PlaneGeometry(5200, 3800).rotateX(-Math.PI / 2), matWater);
    sea.name = 'openworld-sea';
    sea.position.set(160, WATER_SURFACE_Y - 0.12, 80);
    sea.receiveShadow = true;
    root.add(sea);
    waterMeshes.push(sea);

    for (const box of bodyBoxes) a.obstacle(box);

    const rawFloorAt = (x, z, ymax = Infinity) => {
      const onIsland = Math.hypot(x - 960, z - 480) <= 68;
      if (!onIsland && (x < -895 || x > 1030 || z < -500 || z > 540)) return -Infinity;
      const y = heightfield.sampleFloor(x, z, ymax);
      return Number.isFinite(y) ? y : -Infinity;
    };

    const floorAt = (x, z, ymax = Infinity) => {
      const y = rawFloorAt(x, z, ymax);
      if (!Number.isFinite(y)) return -Infinity;
      if (y < WALKABLE_WATER_FLOOR) return -Infinity;
      return y;
    };

    const safeGroundAt = (anchorX, anchorZ, { preferSouth = true } = {}) => {
      const rings = preferSouth ? [18, 24, 32, 12, 42, 56, 74, 96] : [0, 14, 24, 36, 52, 74, 96];
      const baseAngles = [
        Math.PI * 0.5, Math.PI * 0.35, Math.PI * 0.65, Math.PI * 0.2, Math.PI * 0.8,
        0, Math.PI, -Math.PI * 0.25, -Math.PI * 0.75, -Math.PI * 0.5
      ];
      for (const r of rings) {
        const angles = r === 0 ? [0] : baseAngles;
        for (const ang of angles) {
          const cx = anchorX + Math.cos(ang) * r;
          const cz = anchorZ + Math.sin(ang) * r;
          const cy = floorAt(cx, cz, 240);
          if (!Number.isFinite(cy) || cy < -1.55) continue;
          if (!isClearOfBoxes(cx, cz, bodyBoxes, 7.2)) continue;
          let solid = true;
          for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
            const ny = floorAt(cx + dx, cz + dz, 240);
            if (!Number.isFinite(ny) || ny < -2.3 || Math.abs(ny - cy) > 2.2) { solid = false; break; }
          }
          if (solid) return [cx, cy, cz];
        }
      }
      for (const r of [14, 24, 38, 60]) {
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2;
          const cx = anchorX + Math.cos(ang) * r;
          const cz = anchorZ + Math.sin(ang) * r;
          const cy = floorAt(cx, cz, 240);
          if (Number.isFinite(cy) && cy >= -1.55 && isClearOfBoxes(cx, cz, bodyBoxes, 3.8)) {
            return [cx, cy, cz];
          }
        }
      }
      const raw = heightfield.sampleFloor(anchorX, anchorZ, 240);
      return [anchorX, Number.isFinite(raw) ? Math.max(-1.0, raw) : 2.0, anchorZ];
    };

    const lanternGlowM = new THREE.MeshStandardMaterial({
      color: 0xffe4a4, emissive: 0xffa73b, emissiveIntensity: 1.5, roughness: 0.32
    });
    const settlementSpawns = {};
    const settlementYaws = {};
    const discovered = new Set(['town']);

    for (const place of PLACES) {
      if (!place.region) continue;
      const anchor = whiteboxAnchor(place.region);
      if (!anchor) continue;
      const isTown = place.region === 'town';
      const probeX = isTown ? -62 : anchor[0];
      const probeZ = isTown ? 174 : anchor[1];
      const [sx, sy, sz] = safeGroundAt(probeX, probeZ, { preferSouth: !isTown });
      settlementSpawns[place.region] = [sx, sy, sz];

      const lookX = isTown ? 12 : anchor[0];
      const lookZ = isTown ? 178 : anchor[1];
      const yawToLandmark = Math.atan2(-(lookX - sx), -(lookZ - sz));
      settlementYaws[place.region] = yawToLandmark;

      // Carved stone courtyard stele + warm stone lantern
      const stX = sx + 4.4, stZ = sz - 2.6;
      const stY = floorAt(stX, stZ, sy + 3);
      const baseSteleY = Number.isFinite(stY) && Math.abs(stY - sy) < 2.0 ? stY : sy;
      at(stX, baseSteleY, stZ);
      C(1.25, 1.38, 0.16, 0, 0, 0, M.ashlar, false, 8);
      B(1.02, 0.24, 0.80, 0, 0.16, 0, M.ashlar, false);
      B(0.72, 2.55, 0.40, 0, 0.40, 0, M.stele, false);
      B(1.20, 0.16, 0.88, 0, 2.95, 0, matRoofSlate, false);
      B(0.86, 0.14, 0.44, 0, 3.11, 0, matRoofSlate, false);
      plaque(place.name, 0, 1.84, 0.24, { h: 1.48, vertical: true, bg: '#2c362e', fg: '#f6e6bb' });

      const lanX = sx - 4.0, lanZ = sz - 2.2;
      const lanY = floorAt(lanX, lanZ, sy + 3);
      const baseLanY = Number.isFinite(lanY) && Math.abs(lanY - sy) < 2.0 ? lanY : sy;
      lantern(lanX, baseLanY, lanZ);
      const glowBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lanternGlowM);
      glowBulb.position.set(lanX, baseLanY + 2.15, lanZ);
      root.add(glowBulb);

      const hasSculptedHeroPine = ['town', 'temple', 'kunlun', 'wudang', 'huashan'].includes(place.region);
      const hasSculptedHeroGinkgo = ['town', 'temple'].includes(place.region);
      if (typeof pine === 'function' && !hasSculptedHeroPine) {
        const tx1 = sx - 8.2, tz1 = sz - 5.4;
        const ty1 = floorAt(tx1, tz1, sy + 4);
        if (Number.isFinite(ty1) && ty1 > -1.4 && isClearOfBoxes(tx1, tz1, bodyBoxes, 2.4)) {
          pine(tx1, ty1, tz1, place.region === 'kunlun' ? 6.8 : 8.5);
        }
      }
      if (typeof ginkgo === 'function' && !hasSculptedHeroGinkgo && ['wudang', 'emei', 'sanjiang', 'huashan'].includes(place.region)) {
        const gx1 = sx + 9.2, gz1 = sz - 5.2;
        const gy1 = floorAt(gx1, gz1, sy + 4);
        if (Number.isFinite(gy1) && gy1 > -1.4 && isClearOfBoxes(gx1, gz1, bodyBoxes, 2.8)) {
          ginkgo(gx1, gy1, gz1, 7.6);
        }
      }
      if (typeof boulder === 'function') {
        const bx1 = sx + 6.4, bz1 = sz + 3.2;
        const by1 = floorAt(bx1, bz1, sy + 3);
        if (Number.isFinite(by1) && by1 > -1.5 && isClearOfBoxes(bx1, bz1, bodyBoxes, 2.0)) {
          boulder(bx1, by1, bz1, 0.95);
        }
      }

      a.on(
        'openworld:enter:' + place.region,
        new THREE.Vector3(stX, baseSteleY + 1.5, stZ),
        11.0,
        () => `步入「${place.name}」详图`,
        () => a.enterDetail?.(place.region)
      );
    }

    // Bustling market stalls, GPU fluttering silk banners & bridge lamp posts!
    const streetStats = buildSettlementStreetscape(THREE, root, settlementSpawns, floorAt, wU, {
      timber: matTimber,
      stone: matStone
    });

    // Real-world-inspired sculpted 3D landmarks (Paifang, 3-arch bridge, 7-tier pagoda, lakeside pavilion,
    // ancient sculpted ginkgo/pine/weeping willows & geological granite/snow mountain crag spires!)
    const landmarks = buildSculptedOpenWorldLandmarks({
      THREE,
      root,
      settlementSpawns,
      floorAt,
      waterY: WATER_SURFACE_Y,
      weatherUniforms: wU,
      seamBiomesEnabled: remoteConfig?.enabled?.('seamBiomes', {fallback: true}) ?? true
    });

    // True ocean of 6,500 GPU-instanced curved 3D grass clusters (~58,500 tapered wind-rippling blades!)
    const grassCarpet = createStreamingGrassCarpet(THREE, root, heightfield, wU, { count: 6500, radius: 46 });

    const reputation = createReputationSystem({
      onEvent(ev) {
        a.stageLine?.({ speaker: ev.speaker, text: ev.text, duration: 4.5 });
        a.refreshGuide?.();
      }
    });
    const quests = createOpenWorldQuestSystem({
      onUpdate() { a.refreshGuide?.(); }
    });
    const props = buildOpenWorldProps({
      THREE,
      root,
      settlementSpawns,
      floorAt,
      M,
      onImpact(prop, res) {
        soundscape?.playPropImpact?.(prop.sound, res.broke);
      },
      onBreak(prop) {
        const place = PLACES.find(p => p.region === prop.region);
        reputation.recordPropertyDamage(place?.name || '镇集');
      }
    });

    const life = buildOpenWorldLife({
      THREE,
      root,
      a,
      settlementSpawns,
      floorAt,
      waterY: WATER_SURFACE_Y,
      reputation,
      quests
    });

    const townAnchor = settlementSpawns.town || [-62, -0.5, 174];
    const spawnPose = { p: [townAnchor[0], townAnchor[1], townAnchor[2]], yaw: settlementYaws.town ?? -1.12 };
    grassCarpet.update(0, townAnchor[0], townAnchor[2], bodyBoxes, townAnchor[1]);

    let lastZoneId = 'town';

    return {
      id: 'openworld',
      name: '全境山河',
      subtitle: '1758 米无缝 3D 大世界 · 二十处门派与水乡',
      isOpenWorld: true,
      spawn: spawnPose,
      floorAt,
      rawFloorAt,
      waterY: WATER_SURFACE_Y,
      waterReflectionHidden: [
        ...waterMeshes,
        root.getObjectByName('openworld-grass-carpet'),
        root.getObjectByName('openworld-living-ecosystem')
      ].filter(Boolean),
      archStats: {
        buildingsUpgraded: archStats.buildingsUpgraded,
        buildingSiteShifted: siteRepair.shifted,
        buildingSitesSubmerged: siteRepair.submerged,
        buildingRetainingWalls: siteRepair.retainingWalls || 0,
        buildingSteppedSites: siteRepair.steppedSites || 0,
        townSitesRaised: siteRepair.townSitesRaised || 0,
        siteRepairWalls: archStats.siteRepairWalls || 0,
        siteRepairSteps: archStats.siteRepairSteps || 0,
        siteRepairRiprap: archStats.siteRepairRiprap || 0,
        buildingSitesValid: siteRepair.validBuildings,
        lanterns: archStats.lanterns + streetStats.streetLanterns,
        trees: forestStats.trees,
        shrubs: forestStats.shrubs,
        boulders: forestStats.boulders,
        stalls: streetStats.stalls,
        landmarks: landmarks.count,
        seamBiomes: landmarks.seamBiomes?.count || 0
      },
      settlementSpawns,
      settlementYaws,
      discovered,
      seamBiomes: landmarks.seamBiomes,
      streamSnapshot: landmarks.streamSnapshot,
      life,
      props,
      reputation,
      quests,
      getActiveQuestTarget() {
        const cur = quests.currentCommission();
        if (!cur) return null;
        const live = life.getObjectiveTargetPos?.(cur.targetKey);
        if (live) return live;
        const sp = settlementSpawns?.[cur.region];
        return sp ? { x: sp[0], y: sp[1], z: sp[2] } : null;
      },
      guide: 'WASD 漫游 · F 拔剑实战 · Q 瞬步 · X 唤马 · G 御风 · E 切磋/议事/进详图',
      guideText() {
        const rep = reputation.snapshot();
        const qs = quests.snapshot();
        return `全境山河（${discovered.size}/20 境 · 江湖令 ${qs.completedCount}/${qs.total} · ${rep.rank}）· F 实战 · Q 瞬步 · E 切磋`;
      },
      locate(p) {
        const hit = nearestOpenWorldPlace(p.x, p.z);
        if (!hit) return '全境山河';
        if (hit.dist < 72) return `全境山河 · ${hit.place.name}`;
        return `全境山河 · 距${hit.place.name} ${Math.round(hit.dist)} 米`;
      },
      tick(dt) {
        wU.uWindTime.value += Math.min(0.06, Math.max(0, dt || 0));
        const visitor = a.visitor?.();
        const pos = visitor?.pos;
        reputation.tick(dt);
        if (pos) {
          grassCarpet.update(dt, pos.x, pos.z, bodyBoxes, pos.y);
          props.tick(dt, pos, visitor.vel, { mounted: Boolean(visitor.steed) });
          const near = nearestOpenWorldPlace(pos.x, pos.z);
          if (near && near.dist < 62 && near.place.region !== lastZoneId) {
            lastZoneId = near.place.region;
            const isNew = !discovered.has(lastZoneId);
            if (isNew) {
              discovered.add(lastZoneId);
              a.refreshGuide?.();
              a.stageLine?.({
                speaker: `踏勘新境 · ${near.place.name}`,
                text: `已踏勘 ${discovered.size} / 20 处山河地界 · 靠近界碑按 E 可步入详图`,
                duration: 4.4
              });
            } else {
              a.message?.(`已步入「${near.place.name}」地界 · 靠近界碑按 E 可进详图`);
            }
          } else if (near && near.dist > 88 && lastZoneId) {
            lastZoneId = '';
          }
          const repSnap = reputation.snapshot();
          const curQ = quests.currentCommission();
          const qTarget = curQ
            ? (life.getObjectiveTargetPos?.(curQ.targetKey) || (settlementSpawns?.[curQ.region] ? { x: settlementSpawns[curQ.region][0], z: settlementSpawns[curQ.region][2] } : null))
            : null;
          quests.updateHud({
            visible: true,
            region: near?.place?.region || 'town',
            playerPos: pos,
            targetPos: qTarget,
            heat: repSnap.heat,
            chivalry: repSnap.chivalry
          });
        }
        landmarks.tick?.(dt, pos);
        landmarks.seamBiomes?.tick(dt);
        life.tick(dt, visitor?.mountState || null);
      }
    };
  };
}
