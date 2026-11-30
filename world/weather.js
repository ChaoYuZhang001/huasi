// Dynamic weather & atmospheric engine across the 1758m continent and detail interiors:
// - 4 continuous weather states: clear (晴), mist (山雾), rain (烟雨), snow (飞雪)
// - Smooth transitions of sky cloud deck, fog density, ground wetness sheen, snow dusting,
//   ambient light attenuation, and GPU-lightweight camera-centered 3D rain/snow particles.
// - Pure deterministic state & biome resolver exported for unit tests.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const WEATHER_STATES = Object.freeze({
  clear: Object.freeze({
    id: 'clear',
    name: '晴朗',
    short: '晴',
    cloudCover: 0.34,
    fogScale: 1.0,
    sunScale: 1.0,
    wetness: 0.0,
    snowCover: 0.0,
    rainIntensity: 0.0,
    snowIntensity: 0.0,
    windSpeed: 1.0,
    fogTint: [1.0, 1.0, 1.0]
  }),
  mist: Object.freeze({
    id: 'mist',
    name: '山雾',
    short: '雾',
    cloudCover: 0.68,
    fogScale: 1.95,
    sunScale: 0.72,
    wetness: 0.28,
    snowCover: 0.0,
    rainIntensity: 0.0,
    snowIntensity: 0.0,
    windSpeed: 0.8,
    fogTint: [0.92, 0.96, 0.96]
  }),
  rain: Object.freeze({
    id: 'rain',
    name: '烟雨',
    short: '雨',
    cloudCover: 0.92,
    fogScale: 1.75,
    sunScale: 0.48,
    wetness: 1.0,
    snowCover: 0.0,
    rainIntensity: 1.0,
    snowIntensity: 0.0,
    windSpeed: 1.85,
    fogTint: [0.74, 0.80, 0.84]
  }),
  snow: Object.freeze({
    id: 'snow',
    name: '飞雪',
    short: '雪',
    cloudCover: 0.84,
    fogScale: 1.55,
    sunScale: 0.68,
    wetness: 0.12,
    snowCover: 0.88,
    rainIntensity: 0.0,
    snowIntensity: 1.0,
    windSpeed: 1.45,
    fogTint: [0.91, 0.95, 0.99]
  })
});

export const WEATHER_ORDER = Object.freeze(['clear', 'mist', 'rain', 'snow']);

// Resolve effective biome weather when user hasn't forced a manual weather lock.
export function resolveBiomeWeather(regionId = 'town', pos = null, manual = null) {
  if (manual && Object.hasOwn(WEATHER_STATES, manual)) return manual;
  if (regionId === 'kunlun') return 'snow';
  if (regionId === 'openworld' && pos) {
    if (pos.x < -420 && pos.y > 46) return 'snow';
    if (pos.y > 88) return 'mist';
  }
  return 'clear';
}

export function blendWeatherSample(a, b, k) {
  const t = clamp(Number(k) || 0, 0, 1);
  const s = t * t * (3 - 2 * t);
  return {
    cloudCover: lerp(a.cloudCover, b.cloudCover, s),
    fogScale: lerp(a.fogScale, b.fogScale, s),
    sunScale: lerp(a.sunScale, b.sunScale, s),
    wetness: lerp(a.wetness, b.wetness, s),
    snowCover: lerp(a.snowCover, b.snowCover, s),
    rainIntensity: lerp(a.rainIntensity, b.rainIntensity, s),
    snowIntensity: lerp(a.snowIntensity, b.snowIntensity, s),
    windSpeed: lerp(a.windSpeed, b.windSpeed, s),
    fogTint: [
      lerp(a.fogTint[0], b.fogTint[0], s),
      lerp(a.fogTint[1], b.fogTint[1], s),
      lerp(a.fogTint[2], b.fogTint[2], s)
    ]
  };
}

function hash1(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function createWeatherSystem(THREE, scene, { touch = false } = {}) {
  const uniforms = {
    uWeatherWet: { value: 0 },
    uWeatherSnow: { value: 0 },
    uCloudCover: { value: WEATHER_STATES.clear.cloudCover },
    uRainIntensity: { value: 0 },
    uWindSpeed: { value: 1.0 }
  };

  let manualId = null; // null = biome auto, or explicit weather id
  let currentId = 'clear';
  let targetId = 'clear';
  let blend = 1;
  let state = { ...WEATHER_STATES.clear };
  let clock = 0;

  // --- 1. GPU-lightweight 3D falling rain streaks (single LineSegments draw call) ---
  const rainCount = touch ? 260 : 560;
  const rainSpan = 38;
  const rainHeight = 20;
  const rainPos = new Float32Array(rainCount * 6);
  const rainSeeds = new Float32Array(rainCount * 4);
  for (let i = 0; i < rainCount; i++) {
    const x = (hash1(i * 3 + 1) - 0.5) * rainSpan;
    const y = hash1(i * 3 + 2) * rainHeight;
    const z = (hash1(i * 3 + 3) - 0.5) * rainSpan;
    rainSeeds[i * 4] = x;
    rainSeeds[i * 4 + 1] = y;
    rainSeeds[i * 4 + 2] = z;
    rainSeeds[i * 4 + 3] = 0.78 + hash1(i * 3 + 7) * 0.45;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xd4e4f0,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.name = 'sansi-weather-rain';
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  scene.add(rainMesh);

  // --- 2. Swirling 3D mountain snowfall volume (single Points draw call) ---
  const snowCount = touch ? 240 : 480;
  const snowSpan = 42;
  const snowHeight = 18;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeeds = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (hash1(i * 5 + 11) - 0.5) * snowSpan;
    snowPos[i * 3 + 1] = hash1(i * 5 + 13) * snowHeight;
    snowPos[i * 3 + 2] = (hash1(i * 5 + 17) - 0.5) * snowSpan;
    snowSeeds[i * 3] = hash1(i * 5 + 19) * Math.PI * 2;
    snowSeeds[i * 3 + 1] = 0.7 + hash1(i * 5 + 23) * 0.7;
    snowSeeds[i * 3 + 2] = hash1(i * 5 + 29) * Math.PI * 2;
  }
  let snowTex = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.55, 'rgba(240,248,255,0.75)');
    gr.addColorStop(1, 'rgba(240,248,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    snowTex = new THREE.CanvasTexture(c);
    snowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    map: snowTex,
    color: 0xf4f9ff,
    size: 0.20,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true
  });
  const snowMesh = new THREE.Points(snowGeo, snowMat);
  snowMesh.name = 'sansi-weather-snow';
  snowMesh.frustumCulled = false;
  snowMesh.visible = false;
  scene.add(snowMesh);

  function setTarget(nextId) {
    if (!Object.hasOwn(WEATHER_STATES, nextId) || nextId === targetId) return false;
    // Snapshot current blended values as transition origin
    currentId = targetId;
    targetId = nextId;
    blend = 0;
    return true;
  }

  function setManual(id) {
    if (id === null || id === 'auto') {
      manualId = null;
      return 'auto';
    }
    if (!Object.hasOwn(WEATHER_STATES, id)) return targetId;
    manualId = id;
    setTarget(id);
    return id;
  }

  function cycle() {
    const cur = manualId || targetId;
    const idx = (WEATHER_ORDER.indexOf(cur) + 1) % WEATHER_ORDER.length;
    const next = WEATHER_ORDER[idx];
    manualId = next;
    setTarget(next);
    return WEATHER_STATES[next];
  }

  function update(dt, playerPos, regionId = 'town') {
    const step = clamp(Number(dt) || 0.016, 0.001, 0.08);
    clock += step;
    const desired = resolveBiomeWeather(regionId, playerPos, manualId);
    if (desired !== targetId) setTarget(desired);

    if (blend < 1) {
      blend = Math.min(1, blend + step * 0.42);
      state = blendWeatherSample(WEATHER_STATES[currentId], WEATHER_STATES[targetId], blend);
      if (blend >= 1) currentId = targetId;
    }

    uniforms.uWeatherWet.value = state.wetness;
    uniforms.uWeatherSnow.value = state.snowCover;
    uniforms.uCloudCover.value = state.cloudCover;
    uniforms.uRainIntensity.value = state.rainIntensity;
    uniforms.uWindSpeed.value = state.windSpeed;

    const px = Number.isFinite(playerPos?.x) ? playerPos.x : 0;
    const py = Number.isFinite(playerPos?.y) ? playerPos.y : 0;
    const pz = Number.isFinite(playerPos?.z) ? playerPos.z : 0;

    // Update 3D rain streaks when rain > 0.02
    const rainA = state.rainIntensity;
    rainMesh.visible = rainA > 0.02;
    if (rainMesh.visible) {
      rainMat.opacity = rainA * 0.44;
      const half = rainSpan * 0.5;
      const windX = 1.9 * state.windSpeed;
      const windZ = 0.8 * state.windSpeed;
      const fall = 19.5;
      const attr = rainGeo.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < rainCount; i++) {
        const s = i * 4;
        const spd = rainSeeds[s + 3];
        let x = rainSeeds[s] + windX * step * spd;
        let y = rainSeeds[s + 1] - fall * step * spd;
        let z = rainSeeds[s + 2] + windZ * step * spd;
        if (y < py - 1.5) y += rainHeight;
        else if (y > py + rainHeight) y -= rainHeight;
        if (x - px > half) x -= rainSpan;
        else if (x - px < -half) x += rainSpan;
        if (z - pz > half) z -= rainSpan;
        else if (z - pz < -half) z += rainSpan;
        rainSeeds[s] = x; rainSeeds[s + 1] = y; rainSeeds[s + 2] = z;
        const k = i * 6;
        const len = 0.62 * spd;
        arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
        arr[k + 3] = x - windX * 0.032; arr[k + 4] = y + len; arr[k + 5] = z - windZ * 0.032;
      }
      attr.needsUpdate = true;
    }

    // Update swirling alpine snow when snow > 0.02
    const snowA = state.snowIntensity;
    snowMesh.visible = snowA > 0.02;
    if (snowMesh.visible) {
      snowMat.opacity = snowA * 0.82;
      const half = snowSpan * 0.5;
      const attr = snowGeo.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < snowCount; i++) {
        const idx = i * 3;
        const ph = snowSeeds[idx], spd = snowSeeds[idx + 1], ph2 = snowSeeds[idx + 2];
        arr[idx] += (Math.sin(clock * 0.9 * spd + ph) * 0.85 + 0.55) * step;
        arr[idx + 1] -= (1.55 * spd) * step;
        arr[idx + 2] += Math.cos(clock * 0.75 * spd + ph2) * 0.7 * step;
        if (arr[idx] - px > half) arr[idx] -= snowSpan;
        else if (arr[idx] - px < -half) arr[idx] += snowSpan;
        if (arr[idx + 2] - pz > half) arr[idx + 2] -= snowSpan;
        else if (arr[idx + 2] - pz < -half) arr[idx + 2] += snowSpan;
        if (arr[idx + 1] < py - 0.5) arr[idx + 1] = py + snowHeight;
        else if (arr[idx + 1] > py + snowHeight + 1.5) arr[idx + 1] = py + 0.5;
      }
      attr.needsUpdate = true;
    }

    return state;
  }

  function snapshot() {
    const info = WEATHER_STATES[targetId] || WEATHER_STATES.clear;
    return {
      id: targetId,
      name: info.name,
      short: info.short,
      manual: manualId,
      wetness: +state.wetness.toFixed(2),
      snowCover: +state.snowCover.toFixed(2),
      cloudCover: +state.cloudCover.toFixed(2),
      fogScale: +state.fogScale.toFixed(2),
      rainVisible: rainMesh.visible,
      snowVisible: snowMesh.visible
    };
  }

  return {
    uniforms,
    update,
    cycle,
    setManual,
    snapshot,
    get state() { return state; },
    get id() { return targetId; },
    get info() { return WEATHER_STATES[targetId] || WEATHER_STATES.clear; }
  };
}
