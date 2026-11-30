// Unified Chinese mineral-ink material shading, player-following snapped shadow
// frustum, and statue PBR surface derivation. All enhancements are reversible,
// preserve source textures intact, and avoid shader recompiles on style toggle.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function shadowHalfExtent({ qualityLevel = 2, touch = false } = {}) {
  if (qualityLevel >= 2 && !touch) return 62;
  if (qualityLevel <= 0) return 44;
  return touch ? 46 : 54;
}

// Compute a texel-snapped shadow target around the player so moving across the
// 1,600 m world keeps crisp shadows everywhere without edge swimming.
export function snapShadowAnchor(playerPos, sunDir, halfExtent, mapSize = 2048) {
  const px = Number.isFinite(playerPos?.x) ? playerPos.x : 0;
  const py = Number.isFinite(playerPos?.y) ? playerPos.y : 0;
  const pz = Number.isFinite(playerPos?.z) ? playerPos.z : 0;
  const dx = Number.isFinite(sunDir?.x) ? sunDir.x : 0.6;
  const dy = Number.isFinite(sunDir?.y) ? sunDir.y : 0.6;
  const dz = Number.isFinite(sunDir?.z) ? sunDir.z : 0.5;
  const len = Math.hypot(dx, dy, dz) || 1;
  const fx = dx / len, fy = dy / len, fz = dz / len;

  // Build an orthonormal light-space basis matching DirectionalLight's lookAt.
  let ux = 0, uy = 1, uz = 0;
  if (Math.abs(fy) > 0.96) { ux = 0; uy = 0; uz = 1; }
  // right = normalize(cross(up, forward))
  let rx = uy * fz - uz * fy;
  let ry = uz * fx - ux * fz;
  let rz = ux * fy - uy * fx;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;
  // orthoUp = cross(forward, right)
  const ox = fy * rz - fz * ry;
  const oy = fz * rx - fx * rz;
  const oz = fx * ry - fy * rx;

  const worldUnitsPerTexel = (2 * halfExtent) / Math.max(256, mapSize || 2048);
  // Quantise slightly coarser than 1 texel (2 texels) so tiny micro-steps do not
  // spam shadow map updates while keeping shadows visually rock-steady.
  const step = worldUnitsPerTexel * 2;
  const projR = px * rx + py * ry + pz * rz;
  const projO = px * ox + py * oy + pz * oz;
  const projF = px * fx + py * fy + pz * fz;
  const snapR = Math.round(projR / step) * step;
  const snapO = Math.round(projO / step) * step;

  return {
    x: snapR * rx + snapO * ox + projF * fx,
    y: snapR * ry + snapO * oy + projF * fy,
    z: snapR * rz + snapO * oz + projF * fz,
    texelStep: step,
    halfExtent
  };
}

export function createShadowTracker(sun, { distance = 200, minMove = 1.6 } = {}) {
  let lastHalf = 0;
  let lastX = Infinity, lastY = Infinity, lastZ = Infinity;

  function update(playerPos, sunDir, { qualityLevel = 2, touch = false, force = false } = {}) {
    const half = shadowHalfExtent({ qualityLevel, touch });
    const mapSize = sun.shadow?.mapSize?.x || 2048;
    const snapped = snapShadowAnchor(playerPos, sunDir, half, mapSize);
    let dirty = false;

    if (half !== lastHalf && sun.shadow?.camera) {
      Object.assign(sun.shadow.camera, {
        left: -half, right: half, top: half, bottom: -half,
        near: 16, far: distance * 2 + 120
      });
      sun.shadow.camera.updateProjectionMatrix();
      lastHalf = half;
      dirty = true;
    }

    const moved = Math.hypot(snapped.x - lastX, snapped.y - lastY, snapped.z - lastZ);
    if (force || dirty || moved >= minMove) {
      sun.target.position.set(snapped.x, snapped.y, snapped.z);
      sun.position.set(
        snapped.x + sunDir.x * distance,
        snapped.y + sunDir.y * distance,
        snapped.z + sunDir.z * distance
      );
      sun.target.updateMatrixWorld();
      lastX = snapped.x; lastY = snapped.y; lastZ = snapped.z;
      dirty = true;
    }
    return { dirty, half, anchor: snapped };
  }

  return { update, get halfExtent() { return lastHalf; } };
}

export function createChineseAtmosphere(THREE) {
  const uniforms = {
    uPolishHd2d: { value: 0 },
    uPolishLamp: { value: 0 },
    uPolishInk: { value: new THREE.Color(0x22302d) },
    uPolishWarm: { value: new THREE.Color(0xf4e3be) }
  };

  function setStyle(style) {
    uniforms.uPolishHd2d.value = style === 'hd2d' ? 1 : 0;
  }

  function setTimeOfDay(lamp, fogColor) {
    uniforms.uPolishLamp.value = clamp(Number(lamp) || 0, 0, 1);
    if (fogColor?.isColor) {
      uniforms.uPolishInk.value.copy(fogColor).multiplyScalar(0.32).lerp(new THREE.Color(0x1e2c2a), 0.55);
    }
  }

  return { uniforms, setStyle, setTimeOfDay };
}

// Role presets:
//  - 'wall': masonry/plaster/red walls — ground-contact dampness/AO + subtle mineral variation
//  - 'wood': pillars/beams/eaves — warm lacquer sheen & base contact grounding
//  - 'ground': stone paving/marble — broad macro variation to break tile repetition
//  - 'roof': grey roof tiles — eave shading & cool celadon-slate harmony
//  - 'cliff': mountain rock — subtle strata/slope mineral harmony
const ROLE_PARAMS = Object.freeze({
  wall:   { baseAo: 0.24, baseHeight: 0.78, macroVar: 0.085, rim: 0.07, sat: 0.94 },
  wood:   { baseAo: 0.20, baseHeight: 0.65, macroVar: 0.065, rim: 0.08, sat: 0.96 },
  ground: { baseAo: 0.00, baseHeight: 0.01, macroVar: 0.095, rim: 0.03, sat: 0.92 },
  roof:   { baseAo: 0.08, baseHeight: 0.45, macroVar: 0.075, rim: 0.11, sat: 0.93 },
  cliff:  { baseAo: 0.05, baseHeight: 1.20, macroVar: 0.105, rim: 0.06, sat: 0.90 }
});

export function enhanceChineseMaterial(material, role, atmosphere) {
  if (!material || !atmosphere?.uniforms || !ROLE_PARAMS[role]) return material;
  if (material.userData?.__sansiPolishRole === role) return material;

  const p = ROLE_PARAMS[role];
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;

  material.userData = material.userData || {};
  material.userData.__sansiPolishRole = role;
  material.customProgramCacheKey = () => `${prevKey ? prevKey.call(material) + '|' : ''}sansi-cn-${role}-v1`;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(material, shader, renderer);
    shader.uniforms.uPolishHd2d = atmosphere.uniforms.uPolishHd2d;
    shader.uniforms.uPolishLamp = atmosphere.uniforms.uPolishLamp;
    shader.uniforms.uPolishInk = atmosphere.uniforms.uPolishInk;
    shader.uniforms.uPolishWarm = atmosphere.uniforms.uPolishWarm;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vCnWPos;
varying vec3 vCnWNrm;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 cnWp = modelMatrix * vec4( transformed, 1.0 );
vec3 cnWn = mat3( modelMatrix ) * objectNormal;
#ifdef USE_INSTANCING
  cnWp = modelMatrix * instanceMatrix * vec4( transformed, 1.0 );
  cnWn = mat3( modelMatrix ) * mat3( instanceMatrix ) * objectNormal;
#endif
vCnWPos = cnWp.xyz;
vCnWNrm = normalize( cnWn );`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uPolishHd2d;
uniform float uPolishLamp;
uniform vec3 uPolishInk;
uniform vec3 uPolishWarm;
varying vec3 vCnWPos;
varying vec3 vCnWNrm;
float cnHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float cnNoise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(cnHash(i),cnHash(i+vec2(1.0,0.0)),f.x),
             mix(cnHash(i+vec2(0.0,1.0)),cnHash(i+vec2(1.0,1.0)),f.x),f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  // Large-scale mineral/weathering modulation breaks visible PBR tile grids.
  float cnMacro = cnNoise(vCnWPos.xz * 0.085 + vCnWPos.y * 0.14) * 0.65
                + cnNoise(vCnWPos.xz * 0.24 - vCnWPos.y * 0.09) * 0.35;
  diffuseColor.rgb *= (1.0 + (cnMacro - 0.5) * ${p.macroVar.toFixed(3)});

  // Subtle vertical ground-contact occlusion & damp stone plinth transition.
  float cnBaseAo = ${p.baseAo.toFixed(3)};
  if (cnBaseAo > 0.001) {
    float cnVert = 1.0 - smoothstep(0.0, ${p.baseHeight.toFixed(3)}, max(0.0, vCnWPos.y));
    float cnWallFace = 1.0 - abs(vCnWNrm.y);
    float cnOcc = cnVert * cnWallFace * cnBaseAo;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.79, 0.76), cnOcc);
    // Slight upward-facing stone dust / eaves shade contrast.
    float cnUnder = clamp(-vCnWNrm.y, 0.0, 1.0);
    diffuseColor.rgb *= (1.0 - cnUnder * 0.14);
  }

  // Gentle mineral-pigment saturation balance (slightly calmer & warmer in HD-2D).
  float cnLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float cnSat = mix(${p.sat.toFixed(3)}, ${(p.sat * 0.88).toFixed(3)}, uPolishHd2d);
  diffuseColor.rgb = mix(vec3(cnLum), diffuseColor.rgb, cnSat);
  if (uPolishHd2d > 0.01) {
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.95, 0.96, 0.92), vec3(1.04, 0.98, 0.88), cnLum), 0.38 * uPolishHd2d);
  }
}`)
      .replace('#include <tonemapping_fragment>', `{
  // Subtle silhouette rim & ink-harmony in deep shadows (linear HDR space, pre-tonemap).
  vec3 cnV = normalize(cameraPosition - vCnWPos);
  float cnFres = pow(1.0 - clamp(abs(dot(normalize(vCnWNrm), cnV)), 0.0, 1.0), 3.0);
  float cnLumOut = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float cnShadowW = (1.0 - smoothstep(0.015, 0.16, cnLumOut)) * (0.14 + 0.18 * uPolishHd2d);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, max(gl_FragColor.rgb, uPolishInk * 0.24), cnShadowW * (1.0 - 0.5 * uPolishLamp));
  float cnRimAmt = (${p.rim.toFixed(3)} + 0.06 * uPolishHd2d) * (1.0 - 0.55 * uPolishLamp) * smoothstep(0.08, 0.65, max(vCnWNrm.y, 0.0) + 0.35);
  gl_FragColor.rgb += uPolishWarm * cnFres * cnRimAmt * 0.22;
}
#include <tonemapping_fragment>`);
  };

  material.needsUpdate = true;
  return material;
}

export function applyChinesePaletteToLibrary(M, atmosphere) {
  if (!M || !atmosphere) return 0;
  const mapping = [
    ['ashlar', 'wall'], ['brick', 'wall'], ['red', 'wall'], ['stele', 'wall'],
    ['wood', 'wood'], ['woodDark', 'wood'], ['eave', 'wood'], ['crate', 'wood'],
    ['paving', 'ground'], ['marble', 'ground'], ['moss', 'ground'],
    ['tile', 'roof'],
    ['cliff', 'cliff'], ['rock', 'cliff']
  ];
  let count = 0;
  for (const [key, role] of mapping) {
    if (M[key]?.isMeshStandardMaterial) {
      enhanceChineseMaterial(M[key], role, atmosphere);
      count++;
    }
  }
  return count;
}

// Pure pixel-buffer derivation for baked statue GLBs: produces Sobel micro-relief
// normal RGBA and packed ORM RGBA (G = roughness, B = metalness). Works in Node
// unit tests as well as browser Canvas2D without network overhead.
export function deriveStatuePbrBuffers(rgba, width, height, { normalStrength = 2.1 } = {}) {
  const n = width * height;
  const lum = new Float32Array(n);
  const orm = new Uint8ClampedArray(n * 4);
  const normal = new Uint8ClampedArray(n * 4);

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const r = rgba[p] / 255;
    const g = rgba[p + 1] / 255;
    const b = rgba[p + 2] / 255;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = l;

    // Detect warm gilded / bronze-gold zones vs painted mineral / carved shadow.
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;
    const warmRatio = chroma > 0.04 ? (g - b) / chroma : 0;
    const isWarmGold = r > g && g > b && chroma > 0.12 && warmRatio > 0.30 && warmRatio < 0.86 && l > 0.30;
    const goldWeight = isWarmGold ? clamp((l - 0.28) * 1.9, 0, 1) * clamp((chroma - 0.12) * 3.4, 0, 1) : 0;

    // Deep crevices stay velvety rough; raised carved surfaces catch softer satin light;
    // gilded zones gain warm metallic reflection so candlelight brings statues alive.
    const crevice = 1 - clamp((l - 0.10) / 0.26, 0, 1);
    const baseRough = clamp(0.84 - (l - 0.35) * 0.24 + crevice * 0.14, 0.54, 0.96);
    const roughness = clamp(baseRough + (0.32 - baseRough) * goldWeight, 0.30, 0.96);
    const metalness = clamp(0.04 + goldWeight * 0.56 * (1 - crevice * 0.7), 0.02, 0.64);
    const ao = clamp(0.55 + l * 0.55, 0.45, 1.0);

    orm[p] = Math.round(ao * 255);
    orm[p + 1] = Math.round(roughness * 255);
    orm[p + 2] = Math.round(metalness * 255);
    orm[p + 3] = 255;
  }

  // 3x3 separable smoothing pass reduces JPEG block noise before Sobel gradient.
  const smooth = new Float32Array(n);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 1), y1 = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - 1), x1 = Math.min(width - 1, x + 1);
      smooth[y * width + x] = (
        lum[y0 * width + x0] + 2 * lum[y0 * width + x] + lum[y0 * width + x1] +
        2 * lum[y * width + x0] + 4 * lum[y * width + x] + 2 * lum[y * width + x1] +
        lum[y1 * width + x0] + 2 * lum[y1 * width + x] + lum[y1 * width + x1]
      ) / 16;
    }
  }

  for (let y = 0; y < height; y++) {
    const ym = Math.max(0, y - 1), yp = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const xm = Math.max(0, x - 1), xp = Math.min(width - 1, x + 1);
      const gx = (
        -smooth[ym * width + xm] + smooth[ym * width + xp]
        - 2 * smooth[y * width + xm] + 2 * smooth[y * width + xp]
        - smooth[yp * width + xm] + smooth[yp * width + xp]
      ) * normalStrength;
      const gy = (
        -smooth[ym * width + xm] - 2 * smooth[ym * width + x] - smooth[ym * width + xp]
        + smooth[yp * width + xm] + 2 * smooth[yp * width + x] + smooth[yp * width + xp]
      ) * normalStrength;
      const invLen = 1 / Math.hypot(gx, gy, 1);
      const p = (y * width + x) * 4;
      normal[p] = Math.round((-gx * invLen * 0.5 + 0.5) * 255);
      normal[p + 1] = Math.round((gy * invLen * 0.5 + 0.5) * 255);
      normal[p + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normal[p + 3] = 255;
    }
  }

  return { normal, orm, width, height };
}

export function buildStatuePbrTextures(THREE, baseMap, { maxSize = 384, normalStrength = 2.0 } = {}) {
  const image = baseMap?.image;
  if (!image || typeof document === 'undefined') return null;
  const sw = image.naturalWidth || image.videoWidth || image.width || 0;
  const sh = image.naturalHeight || image.videoHeight || image.height || 0;
  if (!sw || !sh) return null;

  const scale = Math.min(1, maxSize / Math.max(sw, sh));
  const w = Math.max(32, Math.round(sw * scale));
  const h = Math.max(32, Math.round(sh * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w; srcCanvas.height = h;
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, w, h);
  let rgba;
  try { rgba = ctx.getImageData(0, 0, w, h).data; }
  catch (_) { return null; }

  const { normal, orm } = deriveStatuePbrBuffers(rgba, w, h, { normalStrength });

  const makeTex = pixels => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d');
    const imgData = g.createImageData(w, h);
    imgData.data.set(pixels);
    g.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = baseMap.flipY;
    tex.wrapS = baseMap.wrapS;
    tex.wrapT = baseMap.wrapT;
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  return { normalMap: makeTex(normal), ormMap: makeTex(orm) };
}
