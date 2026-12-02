// Device-aware render quality profiles and distance-prioritised asset streaming.
// The module is deliberately framework-free so the static ES-module entry point
// can use it before the rest of the world has finished loading.

export const QUALITY_PROFILES = Object.freeze({
  low: Object.freeze({
    id: 'low', level: 0, dprMin: 0.75, dprMax: 1, shadowMapSize: 1024,
    vegetationDistance: 0.55, streamRadius: 360, streamBudget: 1,
    postProcessing: false, targetFps: 45, autoUpdate: false
  }),
  medium: Object.freeze({
    id: 'medium', level: 1, dprMin: 0.9, dprMax: 1.35, shadowMapSize: 2048,
    vegetationDistance: 0.78, streamRadius: 560, streamBudget: 2,
    postProcessing: true, targetFps: 50, autoUpdate: false
  }),
  high: Object.freeze({
    id: 'high', level: 2, dprMin: 1.2, dprMax: 2, shadowMapSize: 4096,
    vegetationDistance: 1, streamRadius: 560, streamBudget: 4,
    postProcessing: true, targetFps: 60, autoUpdate: true
  })
});

const AUTO_DESKTOP_PROFILE = Object.freeze({
  ...QUALITY_PROFILES.medium,
  dprMax: 1.5,
  auto: true
});

const AUTO_NARROW_PROFILE = Object.freeze({
  ...QUALITY_PROFILES.medium,
  dprMin: 0.8,
  dprMax: 1.15,
  shadowMapSize: 1024,
  vegetationDistance: 0.62,
  streamRadius: 360,
  streamBudget: 1,
  auto: true,
  narrow: true
});

const PROFILE_ALIASES = Object.freeze({
  smooth: 'medium',
  detailed: 'high',
  low: 'low',
  medium: 'medium',
  high: 'high'
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function readRendererLimits(renderer) {
  const caps = renderer?.capabilities;
  return {
    maxTextureSize: Number(caps?.maxTextureSize) || 0,
    maxSamples: Number(caps?.maxSamples) || 0,
    rendererName: String(renderer?.info?.render?.renderer || '').toLowerCase()
  };
}

/**
 * Select a conservative profile for the current device. Explicit quality
 * choices should call resolveQualityProfile with a non-auto value instead.
 */
export function detectQualityProfile({
  navigatorRef = typeof navigator !== 'undefined' ? navigator : null,
  renderer = null,
  touch = false,
  viewportWidth = typeof innerWidth === 'number' ? innerWidth : 1280,
  viewportHeight = typeof innerHeight === 'number' ? innerHeight : 720,
  deviceMemory = navigatorRef?.deviceMemory,
  hardwareConcurrency = navigatorRef?.hardwareConcurrency
} = {}) {
  const memory = Number(deviceMemory) || 0;
  const cores = Number(hardwareConcurrency) || 0;
  const limits = readRendererLimits(renderer);
  const area = Math.max(1, Number(viewportWidth) * Number(viewportHeight));
  const compactViewport = area < 900 * 700;
  const rendererLooksWeak = /swiftshader|llvmpipe|software|microsoft basic/i.test(limits.rendererName);
  const lowGpu = limits.maxTextureSize > 0 && limits.maxTextureSize < 4096;
  if (rendererLooksWeak || lowGpu || (touch && memory > 0 && memory <= 3) || (touch && cores > 0 && cores <= 4)) {
    return QUALITY_PROFILES.low;
  }
  if (!touch && memory >= 8 && cores >= 8 && limits.maxTextureSize >= 8192 && !compactViewport) {
    return QUALITY_PROFILES.high;
  }
  if (!touch && memory >= 6 && cores >= 6 && limits.maxTextureSize >= 4096 && !compactViewport) {
    return QUALITY_PROFILES.high;
  }
  return QUALITY_PROFILES.medium;
}

export function resolveQualityProfile(value = 'auto', context = {}) {
  const requested = String(value || 'auto').toLowerCase();
  if (requested === 'auto') return resolveAutoQualityProfile(context);
  const id = PROFILE_ALIASES[requested];
  if (id) return QUALITY_PROFILES[id];
  return detectQualityProfile(context);
}

export function resolveAutoQualityProfile({
  touch = false,
  viewportWidth = typeof innerWidth === 'number' ? innerWidth : 1280,
  viewportHeight = typeof innerHeight === 'number' ? innerHeight : 720
} = {}) {
  const narrow = Boolean(touch) || Number(viewportWidth) <= 820 || Number(viewportHeight) <= 600;
  return narrow ? AUTO_NARROW_PROFILE : AUTO_DESKTOP_PROFILE;
}

/** Apply the profile to a Three.js renderer and an optional directional light. */
export function applyQualityProfile(profileOrValue, {
  renderer = null,
  shadowLight = null,
  viewportWidth = typeof innerWidth === 'number' ? innerWidth : 1280,
  viewportHeight = typeof innerHeight === 'number' ? innerHeight : 720,
  devicePixelRatio = typeof globalThis.devicePixelRatio === 'number' ? globalThis.devicePixelRatio : 1,
  touch = false,
  onVegetationDistance = null
} = {}) {
  const profile = typeof profileOrValue === 'string'
    ? resolveQualityProfile(profileOrValue, {renderer, touch, viewportWidth, viewportHeight})
    : profileOrValue?.id
      ? profileOrValue
      : QUALITY_PROFILES.medium;
  const dpr = clamp(Number(devicePixelRatio) || 1, profile.dprMin, profile.dprMax);
  if (renderer) {
    renderer.setPixelRatio?.(dpr);
    renderer.setSize?.(viewportWidth, viewportHeight, false);
    if ('autoUpdate' in (renderer.shadowMap || {})) renderer.shadowMap.autoUpdate = profile.autoUpdate ?? profile.level >= 2;
  }
  if (shadowLight?.shadow?.mapSize) {
    const current = shadowLight.shadow.mapSize.x;
    if (current !== profile.shadowMapSize) {
      shadowLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      shadowLight.shadow.map?.dispose?.();
    }
  }
  onVegetationDistance?.(profile.vegetationDistance, profile);
  return {profile, dpr};
}

function defaultDistance(a, b) {
  const ax = Number(a?.x ?? a?.[0] ?? 0), az = Number(a?.z ?? a?.[2] ?? 0);
  const bx = Number(b?.x ?? b?.[0] ?? 0), bz = Number(b?.z ?? b?.[2] ?? 0);
  return Math.hypot(ax - bx, az - bz);
}

/**
 * Stream registered chunks from nearest to farthest. loadChunk may return a
 * value or a promise. update() is safe to call once per render frame.
 */
export function createDistanceStreamScheduler({
  loadChunk,
  distance = defaultDistance,
  maxConcurrent = 2,
  maxDistance = Infinity,
  budget = Infinity
} = {}) {
  if (typeof loadChunk !== 'function') throw new TypeError('loadChunk must be a function');
  const chunks = new Map();
  const active = new Set();
  let loaded = 0;
  let failed = 0;

  function register(items = []) {
    for (const item of items) {
      if (!item || item.id == null || chunks.has(item.id)) continue;
      chunks.set(item.id, {item, state: 'queued'});
    }
    return snapshot();
  }

  function pump(origin) {
    if (loaded >= budget) return;
    const room = Math.max(0, Math.min(maxConcurrent - active.size, budget - loaded));
    if (!room) return;
    const candidates = [...chunks.values()]
      .filter(entry => entry.state === 'queued' && distance(origin, entry.item.position ?? entry.item) <= maxDistance)
      .sort((a, b) => distance(origin, a.item.position ?? a.item) - distance(origin, b.item.position ?? b.item));
    for (const entry of candidates.slice(0, room)) {
      entry.state = 'loading';
      active.add(entry.item.id);
      let loadResult;
      try {
        loadResult = loadChunk(entry.item);
      } catch (error) {
        loadResult = Promise.reject(error);
      }
      Promise.resolve(loadResult).then(() => {
        entry.state = 'loaded'; loaded += 1;
      }, () => {
        entry.state = 'failed'; failed += 1;
      }).finally(() => {
        active.delete(entry.item.id);
      });
    }
  }

  function update(origin = {x: 0, z: 0}) {
    pump(origin);
    return snapshot();
  }

  function snapshot() {
    const counts = {queued: 0, loading: active.size, loaded, failed};
    for (const entry of chunks.values()) if (entry.state === 'queued') counts.queued += 1;
    return {total: chunks.size, ...counts};
  }

  function setMaxDistance(value) {
    maxDistance = Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : maxDistance;
    return maxDistance;
  }

  return {register, update, pump: update, setMaxDistance, snapshot};
}

