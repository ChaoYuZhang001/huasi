// Seamless 1:1 playable 3D open main world built directly on the continuous
// 1758m x 960m full-world GLB (models/terrain/sansi-world-whitebox-current.glb).
// Provides:
// - O(1) spatial-grid barycentric triangle heightfield across terrain, pads,
//   bridges, roads and building foundations
// - World-space triplanar Chinese architecture, terrain biome, & animated jade water shaders
//   (100% immune to missing/stretched whitebox UVs, weather-reactive wet/snow surfaces)
// - Streaming near-player swaying grass/wildflower carpet + handcrafted settlement groves
// - All 20 scenic, collision-free settlement spawns + carved steles + detail-interior portals
// - Living open-world ecosystem: patrolling residents, sparring masters, road caravans,
//   river boats, soaring cranes, and personal summonable steed (H) + wind-glide (G)

import {classifyWorldPart} from './relief-atlas.js';
import {whiteboxAnchor} from './whitebox-world-manifest.js';
import {PLACES} from './atlas-data.js';
import {buildOpenWorldLife} from './openworld-life.js';
import {buildSweptChineseArchitecture, extractForestAnchors, buildInstancedForestAndRocks} from './openworld-architecture.js';
import {buildOpenWorldProps} from './openworld-physics.js';
import {createReputationSystem} from './openworld-ai.js';

const OPENWORLD_GLB = '../models/terrain/sansi-world-whitebox-current.glb';
const WATER_SURFACE_Y = -3.5;
const WALKABLE_WATER_FLOOR = -3.28;

// Fast 2D uniform-grid triangle bucket accelerator for exact barycentric height
// sampling across the entire 1758m x 960m open world (O(1) per query).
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
}`;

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
        float slope = 1.0 - smoothstep(0.56, 0.91, up);

        // Multi-scale world noise: valley patchwork, grass clumps, & close-up soil/turf texture
        float macro = owNoise(owPos.xz * 0.012);
        float mid   = owNoise(owPos.xz * 0.075 + vec2(3.7, 1.9));
        float turf  = owNoise(owPos.xz * 0.55 + vec2(11.3, 5.1));
        float micro = owNoise(owPos.xz * 2.8 + vec2(4.2, 8.7));
        float blade = owNoise(owPos.xz * 9.5);
        float detail = macro * 0.34 + mid * 0.28 + turf * 0.20 + micro * 0.12 + blade * 0.06;

        // Richer, deeper sunlit Chinese landscape palette with textured organic turf & moss variation
        vec3 riverBank   = vec3(0.42, 0.38, 0.27);
        vec3 deepMeadow  = vec3(0.16, 0.33, 0.14);
        vec3 sunlitGrass = vec3(0.28, 0.44, 0.19);
        vec3 warmEarth   = vec3(0.36, 0.35, 0.20);
        vec3 teaTerrace  = vec3(0.22, 0.38, 0.19);
        vec3 foothill    = vec3(0.15, 0.30, 0.18);
        vec3 highland    = vec3(0.18, 0.29, 0.25);
        vec3 silkSand    = vec3(0.55, 0.44, 0.29);
        vec3 cliffRock   = vec3(0.40, 0.37, 0.31);
        vec3 snow        = vec3(0.90, 0.94, 0.97);

        // Organic dappled meadow + warm earth/clover patches so 1:1 ground feels alive & richly textured
        float fieldBand = smoothstep(0.32, 0.68, sin(owPos.x * 0.065 + macro * 2.8) * cos(owPos.z * 0.055 - macro * 2.2) * 0.5 + 0.5);
        float earthPatch = smoothstep(0.62, 0.88, mid * 0.6 + turf * 0.4);
        vec3 valley = mix(deepMeadow, sunlitGrass, smoothstep(0.20, 0.80, mid * 0.55 + turf * 0.45));
        valley = mix(valley, teaTerrace, fieldBand * 0.38);
        valley = mix(valley, warmEarth, earthPatch * 0.36);
        // Fine blade-scale mottling breaks up flat color right under the character's shoes
        valley *= 0.78 + 0.38 * (micro * 0.62 + blade * 0.38);

        // Crisp narrow wet riverbank right along water (-3.38..-1.65), then lush green plains!
        vec3 col = mix(riverBank, valley, smoothstep(-3.38, -1.65, h));
        col = mix(col, foothill, smoothstep(10.0, 42.0, h));
        col = mix(col, highland, smoothstep(42.0, 92.0, h));

        // Western Silk Road ochre dry steppes around Persia oasis (far southwest)
        float westSteppe = smoothstep(-460.0, -760.0, owPos.x) * smoothstep(280.0, 60.0, -owPos.z) * (1.0 - smoothstep(22.0, 46.0, h));
        col = mix(col, silkSand, westSteppe * 0.55);

        // Layered mineral cliff strata on mountain faces
        float strata = 0.80 + 0.18 * sin(h * 1.45 + macro * 6.0) + (micro - 0.5) * 0.18;
        col = mix(col, cliffRock * strata, slope * 0.84);

        // Western Kunlun permanent snowfield + global weather snowfall dusting
        float westSnow = smoothstep(-360.0, -640.0, owPos.x) * smoothstep(42.0, 82.0, h + macro * 15.0);
        float highSnow = smoothstep(102.0, 138.0, h + macro * 12.0);
        float weatherDust = uWeatherSnow * smoothstep(0.28, 0.72, up) * (0.58 + 0.32 * mid);
        col = mix(col, snow, clamp(max(max(westSnow, highSnow) * smoothstep(0.44, 0.82, up), weatherDust), 0.0, 0.94));

        // River shoreline dampness + rain darkening
        float damp = max(1.0 - smoothstep(-3.35, -1.75, h), uWeatherWet * 0.45);
        col *= mix(1.0, 0.76, damp);
        col *= 0.78 + 0.40 * detail;

        // Round offshore island coast cleanly around (960, 480)
        float onIslandPad = step(885.0, owPos.x) * step(385.0, owPos.z);
        if (onIslandPad > 0.5) {
          float idist = length(owPos.xz - vec2(960.0, 480.0)) + (macro - 0.5) * 20.0;
          if (idist > 64.0) discard;
        }
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float wetPuddle = uWeatherWet * smoothstep(0.45, 0.78, owNoise(owPos.xz * 0.18)) * smoothstep(0.82, 0.98, abs(owNrm.y));
        roughnessFactor = mix(roughnessFactor, 0.16, clamp(wetPuddle + uWeatherWet * 0.35, 0.0, 0.82));`);
  };
  mat.customProgramCacheKey = () => isPad ? 'sansi-openworld-pad-v2' : 'sansi-openworld-terrain-v2';
  return mat;
}

// Triplanar world-space architectural shaders — ZERO stretched GLB UVs, ZERO blank white walls!
function makeOpenWorldArchMaterial(THREE, variant, weatherUniforms) {
  const defaults = {
    stone:      { rough: 0.86, metal: 0.03 },
    plaster:    { rough: 0.88, metal: 0.01 },
    temple:     { rough: 0.82, metal: 0.03 },
    roofSlate:  { rough: 0.62, metal: 0.10 },
    roofTemple: { rough: 0.56, metal: 0.14 },
    roofJade:   { rough: 0.52, metal: 0.16 },
    roofGold:   { rough: 0.34, metal: 0.62 },
    timber:     { rough: 0.78, metal: 0.04 },
    road:       { rough: 0.88, metal: 0.02 }
  }[variant] || { rough: 0.85, metal: 0.02 };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: defaults.rough,
    metalness: defaults.metal,
    polygonOffset: variant === 'road',
    polygonOffsetFactor: variant === 'road' ? -2 : 0,
    polygonOffsetUnits: variant === 'road' ? -2 : 0
  });

  mat.onBeforeCompile = shader => {
    shader.uniforms.uWeatherWet = weatherUniforms.uWeatherWet;
    shader.uniforms.uWeatherSnow = weatherUniforms.uWeatherSnow;
    shader.vertexShader = `varying vec3 oaPos; varying vec3 oaNrm;\n` + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        oaPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        oaNrm = normalize(mat3(modelMatrix) * objectNormal);`);

    let body = '';
    if (variant === 'stone') {
      body = `
        // World-space ashlar granite masonry courses (immune to stretched whitebox UVs)
        float horiz = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.z : oaPos.x;
        float row = floor(oaPos.y * 2.1);
        float uBrick = horiz * 0.92 + mod(row, 2.0) * 0.5;
        float vBrick = oaPos.y * 2.1;
        float fx = fract(uBrick), fy = fract(vBrick);
        float mortar = step(0.055, fx) * step(0.08, fy);
        float blockTint = 0.84 + 0.24 * owHash(vec2(floor(uBrick), row));
        float topSlab = smoothstep(0.65, 0.92, abs(oaNrm.y));
        // Top paving flagstones
        vec2 puv = oaPos.xz * 0.78;
        float pMortar = step(0.05, fract(puv.x)) * step(0.05, fract(puv.y));
        float pTint = 0.88 + 0.20 * owHash(floor(puv));
        vec3 wallStone = mix(vec3(0.32, 0.30, 0.27), vec3(0.62, 0.59, 0.53) * blockTint, mortar);
        vec3 topStone  = mix(vec3(0.36, 0.34, 0.30), vec3(0.67, 0.64, 0.58) * pTint, pMortar);
        vec3 col = mix(wallStone, topStone, topSlab);
        // Subtle moss on weathered tops & dampness along seams
        float moss = topSlab * smoothstep(0.54, 0.82, owNoise(oaPos.xz * 0.38));
        col = mix(col, vec3(0.30, 0.41, 0.24), moss * 0.38);
        col *= 0.88 + 0.22 * owNoise(oaPos.xz * 1.9 + oaPos.y);
      `;
    } else if (variant === 'plaster' || variant === 'temple') {
      const isTemple = variant === 'temple';
      body = `
        float horiz = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.z : oaPos.x;
        float up = clamp(abs(oaNrm.y), 0.0, 1.0);
        float grain = owNoise(vec2(horiz, oaPos.y) * 1.8) * 0.65 + owNoise(vec2(horiz, oaPos.y) * 7.5) * 0.35;
        // Local repeating architectural elevation rhythm (base plinth -> bay -> lattice window -> eave frieze)
        float storey = mod(oaPos.y, 4.4);
        float isPlinth = 1.0 - smoothstep(0.65, 0.95, storey);
        float isFrieze = smoothstep(3.65, 4.05, storey);
        // Timber bay pilasters every 3.2 metres
        float bayPhase = fract(horiz / 3.2);
        float isPillar = (1.0 - smoothstep(0.04, 0.085, bayPhase)) + smoothstep(0.915, 0.96, bayPhase);
        isPillar = clamp(isPillar, 0.0, 1.0) * (1.0 - up);
        // Carved wooden lattice window bay in middle of each bay
        float inWinX = smoothstep(0.24, 0.27, bayPhase) * (1.0 - smoothstep(0.73, 0.76, bayPhase));
        float inWinY = smoothstep(1.35, 1.48, storey) * (1.0 - smoothstep(2.95, 3.08, storey));
        float isWin = inWinX * inWinY * (1.0 - up);
        float gridX = smoothstep(0.16, 0.24, abs(fract(bayPhase * 10.0) - 0.5));
        float gridY = smoothstep(0.16, 0.24, abs(fract(storey * 3.8) - 0.5));
        float lattice = gridX * gridY;

        vec3 baseWall = ${isTemple ? 'vec3(0.56, 0.20, 0.15)' : 'vec3(0.84, 0.80, 0.72)'} * (0.86 + 0.24 * grain);
        vec3 plinthCol = ${isTemple ? 'vec3(0.54, 0.51, 0.45)' : 'vec3(0.46, 0.47, 0.45)'} * (0.88 + 0.20 * grain);
        vec3 pillarCol = ${isTemple ? 'vec3(0.44, 0.13, 0.10)' : 'vec3(0.30, 0.21, 0.14)'};
        vec3 friezeCol = ${isTemple ? 'vec3(0.16, 0.34, 0.36)' : 'vec3(0.34, 0.25, 0.18)'};
        vec3 winInner  = vec3(0.14, 0.11, 0.09);
        vec3 winFrame  = ${isTemple ? 'vec3(0.56, 0.32, 0.16)' : 'vec3(0.36, 0.25, 0.15)'};

        vec3 col = mix(baseWall, plinthCol, isPlinth * (1.0 - up));
        col = mix(col, friezeCol, isFrieze * (1.0 - up) * 0.72);
        col = mix(col, mix(winFrame, winInner, lattice), isWin * 0.92);
        col = mix(col, pillarCol, isPillar * 0.95);
        // Darken undersides & soften top cap
        col *= mix(1.0, 0.68, clamp(-oaNrm.y, 0.0, 1.0));
      `;
    } else if (variant.startsWith('roof')) {
      const palette = variant === 'roofTemple'
        ? 'vec3(0.46, 0.17, 0.12)'
        : variant === 'roofJade'
          ? 'vec3(0.14, 0.31, 0.33)'
          : variant === 'roofGold'
            ? 'vec3(0.78, 0.60, 0.24)'
            : 'vec3(0.19, 0.24, 0.27)';
      body = `
        // Fluted Chinese barrel-tile ribs & overlapping tile courses in world space
        float ribCoord = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.z : oaPos.x;
        float slopeCoord = abs(oaNrm.x) > abs(oaNrm.z) ? oaPos.x : oaPos.z;
        float flute = 0.78 + 0.22 * sin(ribCoord * 13.5);
        float course = 0.86 + 0.14 * smoothstep(0.0, 0.22, fract(slopeCoord * 2.4 + oaPos.y * 2.2));
        float weather = 0.88 + 0.22 * owNoise(oaPos.xz * 0.45);
        vec3 col = ${palette} * flute * course * weather;
        // Subtle moss / dust along roof valleys + snowfall accumulation on roof slopes
        float up = clamp(oaNrm.y, 0.0, 1.0);
        col = mix(col, vec3(0.90, 0.94, 0.97), uWeatherSnow * smoothstep(0.25, 0.75, up) * 0.82);
      `;
    } else if (variant === 'road') {
      body = `
        // Flagstone & packed-earth ancient imperial post road
        vec2 ruv = oaPos.xz * 0.62;
        float noise = owNoise(oaPos.xz * 0.28) * 0.55 + owNoise(oaPos.xz * 2.4) * 0.45;
        float slabX = step(0.06, fract(ruv.x + floor(ruv.y) * 0.45));
        float slabY = step(0.07, fract(ruv.y));
        float seam = slabX * slabY;
        vec3 earth = vec3(0.56, 0.49, 0.38);
        vec3 stone = vec3(0.68, 0.63, 0.53) * (0.86 + 0.22 * owHash(floor(ruv)));
        vec3 col = mix(earth * 0.74, mix(earth, stone, 0.58), seam) * (0.86 + 0.24 * noise);
      `;
    } else {
      body = `
        float grain = 0.86 + 0.22 * owNoise(vec2(oaPos.x + oaPos.z, oaPos.y * 3.5) * 2.2);
        vec3 col = vec3(0.36, 0.23, 0.14) * grain;
      `;
    }

    shader.fragmentShader = `uniform float uWeatherWet; uniform float uWeatherSnow;
      varying vec3 oaPos; varying vec3 oaNrm;
      ${GLSL_NOISE_HELPERS}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          ${body}
          col *= mix(1.0, 0.80, uWeatherWet * 0.52);
          diffuseColor.rgb = col;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.18, uWeatherWet * 0.62 * smoothstep(0.1, 0.9, abs(oaNrm.y) + 0.3));`);
  };
  mat.customProgramCacheKey = () => `sansi-openworld-arch-${variant}-v2`;
  return mat;
}

// Seamless world-space animated jade-turquoise river & sea shader with REAL planar mirror reflections!
function makeOpenWorldWaterMaterial(THREE, waterUniforms, reflectUniforms = null) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x1e5556,
    roughness: 0.14,
    metalness: 0.24,
    transparent: true,
    opacity: 0.91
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
        float flowB = owNoise(owWatPos.xz * 0.19 - vec2(t * 0.36, -t * 0.19));
        float fineR = owNoise(owWatPos.xz * 0.85 + vec2(t * 0.72, t * 0.41));
        float wave = flowA * 0.48 + flowB * 0.34 + fineR * 0.18;

        float openSea = smoothstep(740.0, 960.0, owWatPos.x);
        vec3 riverDeep = vec3(0.07, 0.24, 0.26);
        vec3 riverJade = vec3(0.14, 0.39, 0.38);
        vec3 seaDeep   = vec3(0.06, 0.20, 0.31);
        vec3 seaMid    = vec3(0.12, 0.33, 0.43);
        vec3 baseDeep = mix(riverDeep, seaDeep, openSea);
        vec3 baseMid  = mix(riverJade, seaMid, openSea);
        vec3 col = mix(baseDeep, baseMid, smoothstep(0.25, 0.78, wave));

        float crest = smoothstep(0.68, 0.90, wave);
        col = mix(col, vec3(0.68, 0.84, 0.83), crest * 0.22);
        diffuseColor.rgb = col;`)
      .replace('#include <tonemapping_fragment>', `{
        vec3 wV = normalize(cameraPosition - owWatPos);
        float t = uWaterTime;
        float nx = (owNoise(owWatPos.xz * 0.28 + vec2(t * 0.45, 0.0)) - 0.5) * 0.20
                 + (owNoise(owWatPos.xz * 1.15 - vec2(0.0, t * 0.8)) - 0.5) * 0.09;
        float nz = (owNoise(owWatPos.xz * 0.28 + vec2(3.7, t * 0.38)) - 0.5) * 0.20
                 + (owNoise(owWatPos.xz * 1.15 + vec2(t * 0.65, 5.1)) - 0.5) * 0.09;
        vec3 wN = normalize(vec3(nx, 1.0, nz));
        float fres = pow(1.0 - clamp(dot(wN, wV), 0.0, 1.0), 2.8);
        vec3 skyRefl = mix(uWaterSky * 0.38, uWaterSky * 0.86, fres);

        // Live Planar Mirror Reflection of mountains, bridges & swept-eave temples distorted by ripples!
        if (uReflectStrength > 0.01 && owRefUv.w > 0.01) {
          vec2 rUv = owRefUv.xy / owRefUv.w + vec2(nx, nz) * 0.14;
          vec3 planarCol = texture2D(uReflectTex, clamp(rUv, vec2(0.01), vec2(0.99))).rgb;
          skyRefl = mix(skyRefl, planarCol, clamp(uReflectStrength, 0.0, 0.85));
        }

        vec3 wH = normalize(normalize(uWaterSun) + wV);
        float spec = pow(max(dot(wN, wH), 0.0), 86.0) * max(uWaterSun.y, 0.06);
        float sheen = pow(max(dot(wN, wH), 0.0), 14.0) * 0.16 * max(uWaterSun.y, 0.06);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, skyRefl, clamp(fres * 0.58 + 0.16, 0.0, 0.72));
        gl_FragColor.rgb += uWaterGlow * (spec * 1.55 + sheen);
      }
      #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => 'sansi-openworld-water-reflect-v3';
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
        float grain = 0.88 + 0.22 * owNoise(ofPos.xz * 1.4 + h);
        vec3 stone = vec3(0.56, 0.53, 0.47);
        vec3 plaster = vec3(0.84, 0.80, 0.72);
        vec3 timber = vec3(0.34, 0.23, 0.15);
        vec3 slateRoof = vec3(0.19, 0.26, 0.29);
        vec3 col = mix(stone, plaster, smoothstep(0.4, 1.5, h));
        float bay = fract((ofPos.x + ofPos.z) / 3.0);
        float timberTrim = (1.0 - smoothstep(0.05, 0.10, bay)) * (1.0 - up);
        col = mix(col, timber, clamp(smoothstep(2.2, 3.1, h) * (1.0 - up) * 0.45 + timberTrim * 0.65, 0.0, 0.85));
        float isRoof = smoothstep(3.2, 4.6, h) * smoothstep(0.30, 0.75, up);
        float flute = 0.82 + 0.18 * sin((ofPos.x + ofPos.z) * 11.0);
        col = mix(col, slateRoof * flute, isRoof);
        col = mix(col, vec3(0.90, 0.94, 0.97), uWeatherSnow * isRoof * 0.78);
        diffuseColor.rgb = col * grain * mix(1.0, 0.82, uWeatherWet * 0.45);`);
  };
  mat.customProgramCacheKey = () => 'sansi-openworld-ferry-v2';
  return mat;
}

function makeOpenWorldForestMaterial(THREE, hex, weatherUniforms) {
  const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88, metalness: 0.0 });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWeatherSnow = weatherUniforms.uWeatherSnow;
    shader.vertexShader = `varying vec3 ofWPos; varying vec3 ofWNrm;\n` + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        ofWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        ofWNrm = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = `uniform float uWeatherSnow; varying vec3 ofWPos; varying vec3 ofWNrm;
      ${GLSL_NOISE_HELPERS}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float leaf = 0.76 + 0.42 * owNoise(ofWPos.xz * 0.55 + ofWPos.y * 0.35);
        float crown = smoothstep(-0.2, 0.85, ofWNrm.y);
        vec3 col = diffuseColor.rgb * leaf * (0.72 + 0.42 * crown);
        float snowCap = max(uWeatherSnow * 0.75, smoothstep(-380.0, -640.0, ofWPos.x) * smoothstep(42.0, 82.0, ofWPos.y));
        col = mix(col, vec3(0.90, 0.94, 0.97), clamp(snowCap * smoothstep(0.35, 0.82, ofWNrm.y), 0.0, 0.86));
        diffuseColor.rgb = col;`);
  };
  mat.customProgramCacheKey = () => 'sansi-openworld-forest-v2';
  return mat;
}

// Dynamic near-player swaying meadow grass & wildflower carpet (strictly on natural meadow terrain ONLY — never on stone bridges/plazas!)
function createStreamingGrassCarpet(THREE, root, heightfield, weatherUniforms, { count = 560, radius = 38 } = {}) {
  let tex = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 16; i++) {
      const bx = 12 + ((i + 0.5) / 16) * 104;
      const h = 54 + (i % 4) * 17;
      const lean = (i % 2 ? 1 : -1) * (10 + (i % 3) * 7);
      const grad = g.createLinearGradient(bx, 128, bx + lean, 128 - h);
      grad.addColorStop(0, '#2a4421');
      grad.addColorStop(0.55, '#4c7036');
      grad.addColorStop(1, '#8aa555');
      g.strokeStyle = grad;
      g.lineWidth = 3.6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(bx, 128);
      g.quadraticCurveTo(bx + lean * 0.45, 128 - h * 0.55, bx + lean, 128 - h);
      g.stroke();
    }
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
  }

  const positions = [], normals = [], uvs = [], indices = [];
  const width = 0.84, height = 0.50;
  for (let p = 0; p < 3; p++) {
    const a = p * (Math.PI / 3);
    const cs = Math.cos(a), sn = Math.sin(a), hw = width * 0.5;
    const base = p * 4;
    positions.push(-hw * cs, 0, -hw * sn, hw * cs, 0, hw * sn, -hw * cs, height, -hw * sn, hw * cs, height, hw * sn);
    for (let k = 0; k < 4; k++) normals.push(0, 1, 0);
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const timeU = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xd8e8c2,
    alphaTest: 0.30,
    roughness: 0.86,
    metalness: 0,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uGrassTime = timeU;
    shader.uniforms.uWindSpeed = weatherUniforms.uWindSpeed;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uGrassTime; uniform float uWindSpeed;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 grWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        float grSway = (sin(uGrassTime * 2.1 + grWp.x * 0.45 + grWp.z * 0.38) * 0.085
                      + cos(uGrassTime * 3.4 + grWp.z * 0.8) * 0.03) * uWindSpeed;
        transformed.x += grSway * uv.y * uv.y;
        transformed.z += grSway * 0.65 * uv.y * uv.y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.22;');
  };
  mat.customProgramCacheKey = () => 'sansi-ow-grass-v1';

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
    // Organic clumped wildgrass distribution (denser near camera, clustered in natural drifts)
    const cluster = Math.floor(i / 4);
    const phi = cluster * 2.3999632;
    const baseR = Math.pow((cluster + 0.5) / (count / 4), 0.62) * radius;
    const h1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(i * 78.233 + 1.3) * 43758.5453) % 1;
    const jitterAng = h1 * Math.PI * 2;
    const jitterR = 0.4 + h2 * 2.2;
    offsets.push({
      dx: Math.cos(phi) * baseR + Math.cos(jitterAng) * jitterR,
      dz: Math.sin(phi) * baseR + Math.sin(jitterAng) * jitterR,
      scale: 0.65 + h1 * 0.92,
      yaw: (i * 1.73) % (Math.PI * 2),
      flower: h2 > 0.88,
      tint: 0.78 + ((i * 7) % 11) * 0.032
    });
  }

  let anchorX = Infinity, anchorZ = Infinity;

  function snapAround(px, pz, boxes) {
    const gx = Math.round(px / 4) * 4;
    const gz = Math.round(pz / 4) * 4;
    if (Math.hypot(gx - anchorX, gz - anchorZ) < 3.8) return;
    anchorX = gx; anchorZ = gz;

    for (let i = 0; i < count; i++) {
      const o = offsets[i];
      const x = gx + o.dx;
      const z = gz + o.dz;
      const hit = heightfield.sampleSurface(x, z, 200);
      const y = hit.y;
      // STRICTLY natural meadow terrain (priority === 0): NEVER sprout grass on stone bridges, plazas, or roads!
      const isNaturalMeadow = hit.priority === 0;
      const inSnow = x < -420 && y > 46;
      const valid = isNaturalMeadow && Number.isFinite(y) && y >= -1.55 && y < 95 && !inSnow && isClearOfBoxes(x, z, boxes, 2.2);
      if (!valid) {
        dummy.position.set(x, -999, z);
        dummy.scale.set(0.001, 0.001, 0.001);
      } else {
        const y2 = heightfield.sampleFloor(x + 1.2, z + 1.2, y + 4);
        if (!Number.isFinite(y2) || Math.abs(y2 - y) > 0.78) {
          dummy.position.set(x, -999, z);
          dummy.scale.set(0.001, 0.001, 0.001);
        } else {
          dummy.position.set(x, y - 0.02, z);
          dummy.rotation.set(0, o.yaw, 0);
          dummy.scale.set(o.scale, o.scale * (0.82 + (i % 3) * 0.16), o.scale);
        }
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (o.flower) col.setRGB(1.06 * o.tint, 1.00 * o.tint, 0.76 * o.tint);
      else col.setRGB(0.84 * o.tint, 0.96 * o.tint, 0.78 * o.tint);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  return {
    mesh,
    update(dt, px, pz, boxes) {
      timeU.value += Math.min(0.06, Math.max(0, dt || 0));
      if (Number.isFinite(px) && Number.isFinite(pz)) snapAround(px, pz, boxes);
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
      scene.updateMatrixWorld(true);
      const heightfield = new SpatialTerrainIndex();
      const bodyBoxes = [];
      const buildingSpecs = [];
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
          if (dx > 2.2 && dz > 2.2 && dy > 1.8 && dx < 65 && dz < 65) {
            bodyBoxes.push({
              x0: box.min.x + 0.35, x1: box.max.x - 0.35,
              y0: box.min.y, y1: box.max.y,
              z0: box.min.z + 0.35, z1: box.max.z - 0.35
            });
            buildingSpecs.push({
              path,
              x0: box.min.x, x1: box.max.x,
              y0: box.min.y, y1: box.max.y,
              z0: box.min.z, z1: box.max.z
            });
          }
        }
      });
      const forestAnchors = extractForestAnchors(THREE, forestMeshes, heightfield, { cell: 15, maxTrees: 1550 });
      return { gltfScene: scene, heightfield, bodyBoxes, buildingSpecs, forestAnchors };
    }).catch(err => {
      cachedAssetPromise = null;
      throw err;
    });
  }
  return cachedAssetPromise;
}

export function createOpenWorldBuilder(asset) {
  return function buildOpenWorld(b, a) {
    const { THREE, M, at, B, C, plaque, lantern, pine, ginkgo, boulder, waterUniforms, weatherUniforms, waterReflectUniforms, soundscape } = b;
    const root = a.root;
    const { gltfScene, heightfield, bodyBoxes, buildingSpecs = [], forestAnchors = [] } = asset;

    const wU = weatherUniforms || {
      uWeatherWet: { value: 0 },
      uWeatherSnow: { value: 0 },
      uCloudCover: { value: 0.34 },
      uRainIntensity: { value: 0 },
      uWindSpeed: { value: 1.0 }
    };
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
      // Hide raw low-poly cone forest massing & boxy whitebox flat roofs (replaced by swept Chinese roofs & instanced forests!)
      if (role === 'review' || role === 'section' || (role === 'forest' && forestAnchors.length > 0)) {
        o.visible = false;
        return;
      }
      if (role === 'roof' && /building-/.test(path) && /坡屋面|屋脊/.test(path)) {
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

    // Upgrade all 79 authored halls with authentic curved Chinese swept-eave roofs, colonnades & glowing lanterns!
    const archStats = buildSweptChineseArchitecture(THREE, root, buildingSpecs, {
      temple: matRoofTemple,
      jade: matRoofJade,
      slate: matRoofSlate,
      ridge: matRoofGold,
      timber: matTimber,
      stone: matStone
    });

    // Replace raw cone forest massing with ~1,550 multi-tier GPU-instanced Chinese trees & 280 cliff boulders!
    const forestStats = buildInstancedForestAndRocks(THREE, root, forestAnchors, heightfield, wU, M);

    // Expansive surrounding sea horizon with real-time planar mirror reflection water shader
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

    // Scenic dry-land & building-clear spawn search: starts 18m south/approach side so arrival
    // always frames the full settlement facade & skyline instead of standing pressed into a wall!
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
      // Fallback with relaxed clearance if perched on a tight mountain ledge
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
      color: 0xffe4a4, emissive: 0xffa73b, emissiveIntensity: 1.0, roughness: 0.32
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

      // Aim camera naturally toward the settlement's architectural landmark center
      const lookX = isTown ? 12 : anchor[0];
      const lookZ = isTown ? 178 : anchor[1];
      const yawToLandmark = Math.atan2(-(lookX - sx), -(lookZ - sz));
      settlementYaws[place.region] = yawToLandmark;

      // Carved stone courtyard stele with dark slate roof cap + warm stone lantern (NO flat yellow neon ring!)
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

      // Plant handcrafted 1:1 landmark trees & natural boulders around every settlement plaza
      if (typeof pine === 'function') {
        const tx1 = sx - 8.2, tz1 = sz - 5.4;
        const ty1 = floorAt(tx1, tz1, sy + 4);
        if (Number.isFinite(ty1) && ty1 > -1.4 && isClearOfBoxes(tx1, tz1, bodyBoxes, 2.4)) {
          pine(tx1, ty1, tz1, place.region === 'kunlun' ? 6.8 : 8.5);
        }
      }
      if (typeof ginkgo === 'function' && ['town', 'temple', 'wudang', 'emei', 'sanjiang', 'huashan'].includes(place.region)) {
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

      // Walk up to any settlement stele and press E to step into its full handcrafted detail interior!
      a.on(
        'openworld:enter:' + place.region,
        new THREE.Vector3(stX, baseSteleY + 1.5, stZ),
        11.0,
        () => `步入「${place.name}」详图`,
        () => a.enterDetail?.(place.region)
      );
    }

    // Streaming 560-tuft organic clumped swaying meadow grass carpet strictly off bridges & stone plazas
    const grassCarpet = createStreamingGrassCarpet(THREE, root, heightfield, wU, { count: 560, radius: 38 });

    // Systemic chivalry / reputation & interactive pushable/destructible props
    const reputation = createReputationSystem({
      onEvent(ev) {
        a.stageLine?.({ speaker: ev.speaker, text: ev.text, duration: 4.5 });
        a.refreshGuide?.();
      }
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

    // Living open-world ecosystem: residents, sparring masters, bandit encounters, traffic AI, cranes & personal steed
    const life = buildOpenWorldLife({
      THREE,
      root,
      a,
      settlementSpawns,
      floorAt,
      waterY: WATER_SURFACE_Y,
      reputation
    });

    // Default spawn on the broad lush 三四镇 riverfront looking east across the grand bridge & northern mountains
    const townAnchor = settlementSpawns.town || [-62, -0.5, 174];
    const spawnPose = { p: [townAnchor[0], townAnchor[1], townAnchor[2]], yaw: settlementYaws.town ?? -1.12 };
    grassCarpet.update(0, townAnchor[0], townAnchor[2], bodyBoxes);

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
      waterReflectionHidden: [...waterMeshes, grassCarpet.mesh],
      archStats: {
        buildingsUpgraded: archStats.buildingsUpgraded,
        lanterns: archStats.lanterns,
        trees: forestStats.trees,
        boulders: forestStats.boulders
      },
      settlementSpawns,
      settlementYaws,
      discovered,
      life,
      props,
      reputation,
      guide: 'WASD 漫游全境 · Shift 疾行 · X 唤马 · G 御风 · R 烟雨晴雪 · 入江可游渡 · 靠近驻地碑按 E 进详图',
      guideText() {
        const rep = reputation.snapshot();
        return `全境山河（${discovered.size}/20 境 · ${rep.rank}）· X 唤马 · G 御风 · R 天时 · 入水可游 · E 进详图`;
      },
      locate(p) {
        const hit = nearestOpenWorldPlace(p.x, p.z);
        if (!hit) return '全境山河';
        if (hit.dist < 72) return `全境山河 · ${hit.place.name}`;
        return `全境山河 · 距${hit.place.name} ${Math.round(hit.dist)} 米`;
      },
      tick(dt) {
        const visitor = a.visitor?.();
        const pos = visitor?.pos;
        reputation.tick(dt);
        if (pos) {
          grassCarpet.update(dt, pos.x, pos.z, bodyBoxes);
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
        }
        life.tick(dt, visitor?.mountState || null);
      }
    };
  };
}
