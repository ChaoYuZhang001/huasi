import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QUALITY_PROFILES,
  detectQualityProfile,
  resolveQualityProfile,
  resolveAutoQualityProfile,
  applyQualityProfile,
  createDistanceStreamScheduler
} from '../world/quality-profile.js';

test('quality profiles expose low, medium and high adaptive budgets', () => {
  assert.deepEqual(Object.keys(QUALITY_PROFILES), ['low', 'medium', 'high']);
  assert.ok(QUALITY_PROFILES.low.targetFps >= 45);
  assert.ok(QUALITY_PROFILES.medium.targetFps >= 50);
  assert.ok(QUALITY_PROFILES.high.shadowMapSize > QUALITY_PROFILES.medium.shadowMapSize);
  assert.ok(QUALITY_PROFILES.low.vegetationDistance < QUALITY_PROFILES.high.vegetationDistance);
});

test('profile detection keeps weak mobile devices on the low tier and maps explicit aliases', () => {
  const low = detectQualityProfile({
    touch: true,
    deviceMemory: 2,
    hardwareConcurrency: 4,
    renderer: {capabilities: {maxTextureSize: 2048}, info: {render: {renderer: 'SwiftShader'}}}
  });
  assert.equal(low.id, 'low');
  assert.equal(resolveQualityProfile('smooth').id, 'medium');
  assert.equal(resolveQualityProfile('detailed').id, 'high');
});

test('auto quality keeps a stable medium desktop budget and a narrow low-medium budget', () => {
  const desktop = resolveAutoQualityProfile({touch: false, viewportWidth: 1440, viewportHeight: 900});
  assert.equal(desktop.id, 'medium');
  assert.equal(desktop.shadowMapSize, 2048);
  assert.equal(desktop.dprMax, 1.5);
  assert.equal(desktop.autoUpdate, false);
  const narrow = resolveQualityProfile('auto', {touch: true, viewportWidth: 390, viewportHeight: 844});
  assert.equal(narrow.shadowMapSize, 1024);
  assert.equal(narrow.dprMax, 1.15);
  assert.equal(narrow.autoUpdate, false);
});

test('applyQualityProfile clamps DPR and updates shadow and vegetation settings', () => {
  const calls = [];
  const renderer = {
    shadowMap: {autoUpdate: true},
    setPixelRatio(value) { calls.push(['dpr', value]); },
    setSize(width, height) { calls.push(['size', width, height]); }
  };
  const shadowLight = {shadow: {mapSize: {x: 1, set(x, y) { this.x = x; this.y = y; }}}};
  let vegetation = null;
  const result = applyQualityProfile('low', {
    renderer,
    shadowLight,
    viewportWidth: 800,
    viewportHeight: 600,
    devicePixelRatio: 3,
    onVegetationDistance(value) { vegetation = value; }
  });
  assert.equal(result.profile.id, 'low');
  assert.equal(result.dpr, 1);
  assert.equal(shadowLight.shadow.mapSize.x, 1024);
  assert.equal(vegetation, QUALITY_PROFILES.low.vegetationDistance);
  assert.deepEqual(calls[0], ['dpr', 1]);
});

test('applyQualityProfile preserves auto profile overrides passed as objects', () => {
  const renderer = {shadowMap: {autoUpdate: true}, setPixelRatio() {}, setSize() {}};
  const shadowLight = {shadow: {mapSize: {x: 1, set(x) { this.x = x; }}}};
  const autoNarrow = {...QUALITY_PROFILES.medium, id: 'auto-narrow', dprMax: 1.15, shadowMapSize: 1024, autoUpdate: false};
  const result = applyQualityProfile(autoNarrow, {renderer, shadowLight, devicePixelRatio: 2});
  assert.equal(result.profile.id, 'auto-narrow');
  assert.equal(result.profile.dprMax, 1.15);
  assert.equal(result.profile.shadowMapSize, 1024);
  assert.equal(result.dpr, 1.15);
  assert.equal(renderer.shadowMap.autoUpdate, false);
});

test('distance scheduler loads nearest chunks first and respects concurrency and budget', async () => {
  const started = [];
  const resolvers = [];
  const scheduler = createDistanceStreamScheduler({
    maxConcurrent: 1,
    budget: 2,
    loadChunk(item) {
      started.push(item.id);
      return new Promise(resolve => resolvers.push(resolve));
    }
  });
  scheduler.register([
    {id: 'far', position: {x: 30, z: 0}},
    {id: 'near', position: {x: 2, z: 0}},
    {id: 'mid', position: {x: 10, z: 0}}
  ]);
  scheduler.update({x: 0, z: 0});
  await Promise.resolve();
  assert.deepEqual(started, ['near']);
  resolvers.shift()();
  await new Promise(resolve => setTimeout(resolve, 0));
  scheduler.update({x: 0, z: 0});
  assert.deepEqual(started, ['near', 'mid']);
  resolvers.shift()();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(scheduler.snapshot().loaded, 2);
  scheduler.update({x: 0, z: 0});
  assert.deepEqual(started, ['near', 'mid']);
});
