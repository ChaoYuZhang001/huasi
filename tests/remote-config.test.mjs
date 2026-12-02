import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REMOTE_CONFIG_DEFAULTS,
  mergeRemoteConfig,
  validateRemoteConfig,
  isRemoteFeatureEnabled,
  createRemoteConfigStore,
  loadRemoteConfig
} from '../world/remote-config.js';

test('remote config keeps safe defaults while accepting bounded feature values', () => {
  const config = mergeRemoteConfig({
    version: 2,
    revision: 'spring-2027',
    enabled: true,
    flags: {festival: true, unknown: true},
    values: {bossDamageMultiplier: 1.4, bossHealthMultiplier: 99}
  });
  assert.equal(config.version, 2);
  assert.equal(config.flags.festival, true);
  assert.equal(config.flags.unknown, undefined);
  assert.equal(config.values.bossDamageMultiplier, 1.4);
  assert.equal(config.values.bossHealthMultiplier, 1);
});

test('invalid schemas are rejected while returning a normalized fallback', () => {
  const checked = validateRemoteConfig({version: 0, flags: [], values: []});
  assert.equal(checked.valid, false);
  assert.equal(checked.config.flags.brandName, REMOTE_CONFIG_DEFAULTS.flags.brandName);
});

test('feature rollout decisions are deterministic per subject', () => {
  const config = mergeRemoteConfig({flags: {festival: true}, rollouts: {festival: 0.5}});
  const first = isRemoteFeatureEnabled(config, 'festival', {subject: 'visitor-42'});
  assert.equal(first, isRemoteFeatureEnabled(config, 'festival', {subject: 'visitor-42'}));
  assert.equal(isRemoteFeatureEnabled(config, 'missing'), false);
  assert.equal(isRemoteFeatureEnabled({...config, enabled: false}, 'festival', {fallback: true}), true);
});

test('config store supports rollback-safe updates and local cache fallback', async () => {
  const store = createRemoteConfigStore();
  store.set({flags: {festival: true}, values: {bossDamageMultiplier: 1.25}});
  assert.equal(store.enabled('festival'), true);
  assert.equal(store.value('bossDamageMultiplier'), 1.25);
  store.reset();
  assert.equal(store.enabled('festival'), false);

  const storage = new Map();
  const storageApi = {getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value)};
  const remote = await loadRemoteConfig({
    storage: storageApi,
    fetchImpl: async () => ({ok: true, async json() { return {version: 3, flags: {festival: true}, values: {}}; }})
  });
  assert.equal(remote.source, 'remote');
  assert.equal(remote.config.flags.festival, true);
  const fallback = await loadRemoteConfig({storage: storageApi, fetchImpl: async () => ({ok: false, status: 503})});
  assert.equal(fallback.source, 'fallback');
  assert.equal(fallback.config.flags.festival, true);
});
