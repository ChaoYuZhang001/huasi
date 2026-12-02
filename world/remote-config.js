// Remote feature flags with a deterministic local fallback.
// The game remains playable when the config endpoint is unavailable or invalid.

export const REMOTE_CONFIG_DEFAULTS = Object.freeze({
  version: 1,
  revision: 'local-default',
  enabled: true,
  flags: Object.freeze({
    brandName: true,
    festival: false,
    openWorldCinematic: true,
    seamBiomes: true
  }),
  values: Object.freeze({
    bossDamageMultiplier: 1,
    bossHealthMultiplier: 1
  }),
  rollouts: Object.freeze({}),
  rollback: Object.freeze({enabled: true, version: 1})
});

const FLAG_KEYS = new Set(Object.keys(REMOTE_CONFIG_DEFAULTS.flags));
const VALUE_LIMITS = Object.freeze({
  bossDamageMultiplier: [0.25, 4],
  bossHealthMultiplier: [0.25, 4]
});

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneConfig(config) {
  return {
    ...config,
    flags: {...config.flags},
    values: {...config.values},
    rollouts: {...config.rollouts},
    rollback: {...config.rollback}
  };
}

function sanitiseFlags(candidate, fallback) {
  const flags = {...fallback};
  if (!isObject(candidate)) return flags;
  for (const key of FLAG_KEYS) if (typeof candidate[key] === 'boolean') flags[key] = candidate[key];
  return flags;
}

function sanitiseValues(candidate, fallback) {
  const values = {...fallback};
  if (!isObject(candidate)) return values;
  for (const [key, [min, max]] of Object.entries(VALUE_LIMITS)) {
    const value = Number(candidate[key]);
    if (Number.isFinite(value) && value >= min && value <= max) values[key] = value;
  }
  return values;
}

function sanitiseRollouts(candidate, fallback) {
  const rollouts = {...fallback};
  if (!isObject(candidate)) return rollouts;
  for (const key of FLAG_KEYS) {
    const value = Number(candidate[key]);
    if (Number.isFinite(value) && value >= 0 && value <= 1) rollouts[key] = value;
  }
  return rollouts;
}

export function mergeRemoteConfig(candidate, fallback = REMOTE_CONFIG_DEFAULTS) {
  const base = isObject(fallback) ? fallback : REMOTE_CONFIG_DEFAULTS;
  const incoming = isObject(candidate) ? candidate : {};
  const merged = {
    version: Number.isInteger(incoming.version) && incoming.version > 0 ? incoming.version : base.version,
    revision: typeof incoming.revision === 'string' && incoming.revision.trim() ? incoming.revision.trim() : base.revision,
    enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : base.enabled,
    flags: sanitiseFlags(incoming.flags, base.flags),
    values: sanitiseValues(incoming.values, base.values),
    rollouts: sanitiseRollouts(incoming.rollouts, base.rollouts),
    rollback: {
      enabled: typeof incoming.rollback?.enabled === 'boolean' ? incoming.rollback.enabled : Boolean(base.rollback?.enabled),
      version: Number.isInteger(incoming.rollback?.version) && incoming.rollback.version > 0
        ? incoming.rollback.version : Number(base.rollback?.version) || base.version
    }
  };
  if (merged.rollback.enabled && merged.rollback.version > merged.version) {
    merged.version = merged.rollback.version;
  }
  return merged;
}

export function validateRemoteConfig(candidate) {
  const merged = mergeRemoteConfig(candidate, REMOTE_CONFIG_DEFAULTS);
  const valid = isObject(candidate)
    && (candidate.version == null || (Number.isInteger(candidate.version) && candidate.version > 0))
    && (candidate.enabled == null || typeof candidate.enabled === 'boolean')
    && (candidate.flags == null || isObject(candidate.flags))
    && (candidate.values == null || isObject(candidate.values))
    && (candidate.rollouts == null || isObject(candidate.rollouts))
    && (candidate.rollback == null || isObject(candidate.rollback));
  return {valid, config: merged};
}

function stableBucket(value) {
  let hash = 2166136261;
  for (const char of String(value || 'anonymous')) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export function isRemoteFeatureEnabled(config, key, {subject = 'anonymous', fallback = false} = {}) {
  const source = mergeRemoteConfig(config);
  if (!source.enabled || !FLAG_KEYS.has(key)) return Boolean(fallback);
  if (source.flags[key] !== true) return false;
  const rollout = source.rollouts[key];
  return rollout == null ? true : stableBucket(`${key}:${subject}`) < rollout;
}

export function createRemoteConfigStore(initial = REMOTE_CONFIG_DEFAULTS) {
  let current = mergeRemoteConfig(initial);
  return {
    get() { return cloneConfig(current); },
    set(candidate) { current = mergeRemoteConfig(candidate, current); return this.get(); },
    reset() { current = mergeRemoteConfig(REMOTE_CONFIG_DEFAULTS); return this.get(); },
    enabled(key, options) { return isRemoteFeatureEnabled(current, key, options); },
    value(key, fallback = 1) { return Number.isFinite(current.values[key]) ? current.values[key] : fallback; }
  };
}

export async function loadRemoteConfig({
  url = '/data/remote-config.json',
  fetchImpl = typeof fetch === 'function' ? fetch : null,
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  storageKey = 'sansi-remote-config',
  timeoutMs = 1800,
  fallback = REMOTE_CONFIG_DEFAULTS
} = {}) {
  const safeFallback = mergeRemoteConfig(fallback);
  const readCached = () => {
    try {
      const cached = storage?.getItem(storageKey);
      return cached ? mergeRemoteConfig(JSON.parse(cached), safeFallback) : safeFallback;
    } catch { return safeFallback; }
  };
  if (typeof fetchImpl !== 'function') return {config: readCached(), source: 'fallback', stale: true};
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(url, {cache: 'no-store', signal: controller?.signal});
    if (!response?.ok) throw new Error(`remote config ${response?.status || 'unavailable'}`);
    const parsed = await response.json();
    const checked = validateRemoteConfig(parsed);
    if (!checked.valid) throw new Error('remote config schema invalid');
    try { storage?.setItem(storageKey, JSON.stringify(checked.config)); } catch {}
    return {config: checked.config, source: 'remote', stale: false};
  } catch {
    return {config: readCached(), source: 'fallback', stale: true};
  } finally {
    if (timer) clearTimeout(timer);
  }
}

