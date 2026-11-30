import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../three.module.min.js';

globalThis.__SHANSI_THREE = THREE;

const { WEATHER_STATES, WEATHER_ORDER, resolveBiomeWeather, blendWeatherSample } = await import('../world/weather.js');
const { computeSoundscapeMix } = await import('../world/soundscape.js');
const { OPENWORLD_RESIDENTS, RIVER_TRAFFIC_ROUTES, ROAD_CARAVAN_ROUTES, sampleClosedLoop, computeLoopLength } = await import('../world/openworld-life.js');
const { isClearOfBoxes } = await import('../world/openworld.js');
const { animateLivingFigure } = await import('../world/character-polish.js');

test('weather biome resolver transitions Kunlun and alpine heights to snow/mist unless manually locked', () => {
  assert.equal(WEATHER_ORDER.length, 4);
  assert.equal(resolveBiomeWeather('kunlun', { x: 0, y: 0, z: 0 }), 'snow');
  assert.equal(resolveBiomeWeather('openworld', { x: -680, y: 120, z: -400 }), 'snow');
  assert.equal(resolveBiomeWeather('openworld', { x: 40, y: 105, z: -200 }), 'mist');
  assert.equal(resolveBiomeWeather('openworld', { x: -60, y: 0, z: 170 }), 'clear');
  assert.equal(resolveBiomeWeather('openworld', { x: -680, y: 120, z: -400 }, 'rain'), 'rain');

  const mid = blendWeatherSample(WEATHER_STATES.clear, WEATHER_STATES.rain, 0.5);
  assert.ok(mid.wetness > 0.45 && mid.wetness < 0.55);
  assert.ok(mid.fogScale > 1.3 && mid.fogScale < 1.45);
});

test('spatial soundscape mix adapts cleanly across river, alpine glide, snow and rain', () => {
  const valley = computeSoundscapeMix({ regionId: 'openworld', pos: { x: -50, y: -0.5, z: 175 }, speed: 4 });
  assert.equal(valley.surface, 'grass');
  assert.ok(valley.waterLevel > 0.5, 'near riverfront should hear flowing river');

  const glide = computeSoundscapeMix({ regionId: 'openworld', pos: { x: 100, y: 95, z: -200 }, speed: 58, gliding: true });
  assert.ok(glide.glideRush > 0.85, 'high-speed wind-glide should trigger air rush');
  assert.ok(glide.windFreq > 900);

  const kunlun = computeSoundscapeMix({ regionId: 'openworld', pos: { x: -700, y: 130, z: -420 }, snowIntensity: 0.9 });
  assert.equal(kunlun.surface, 'snow');

  const rain = computeSoundscapeMix({ regionId: 'town', pos: { x: 0, y: 0, z: 20 }, rainIntensity: 1 });
  assert.equal(rain.rainLevel, 1);
});

test('open-world living ecosystem defines residents, sparring masters, river traffic and road caravans', () => {
  assert.ok(OPENWORLD_RESIDENTS.length >= 15);
  const masters = OPENWORLD_RESIDENTS.filter(r => r.spar);
  assert.ok(masters.length >= 6, 'major martial sects should have open-world sparring masters');
  assert.ok(RIVER_TRAFFIC_ROUTES.length >= 3);
  assert.ok(ROAD_CARAVAN_ROUTES.length >= 3);

  const pts = ROAD_CARAVAN_ROUTES[0].points;
  const len = computeLoopLength(pts);
  assert.ok(len > 300, 'continental road loop should span hundreds of metres');
  const p0 = sampleClosedLoop(pts, 0);
  const p1 = sampleClosedLoop(pts, 0.5);
  assert.ok(Number.isFinite(p0.x) && Number.isFinite(p0.z) && Number.isFinite(p0.yaw));
  assert.ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 50);
});

test('building clearance check keeps open-world spawns clear of building wall AABBs', () => {
  const boxes = [{ x0: 100, x1: 120, y0: 0, y1: 12, z0: -460, z1: -440 }];
  assert.equal(isClearOfBoxes(110, -450, boxes, 6.5), false);
  assert.equal(isClearOfBoxes(124, -450, boxes, 6.5), false);
  assert.equal(isClearOfBoxes(110, -430, boxes, 6.5), true);
});

test('animateLivingFigure applies aerodynamic glide posture and mounted rider posture', () => {
  const makeFig = () => ({
    g: { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } },
    upper: { position: { y: 0.95 }, rotation: { x: 0, y: 0, z: 0 } },
    head: { rotation: { x: 0, y: 0 } },
    armR: { rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
    armL: { rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
    elbR: { rotation: { x: 0 } },
    elbL: { rotation: { x: 0 } },
    ponytail: { morphTargetInfluences: [0] },
    sit: 0, bow: 0, palms: 0, moving: true, bk: 0
  });

  const glideFig = makeFig();
  animateLivingFigure(glideFig, { time: 2.0, isPlayer: true, gliding: true, speed: 50, turnRate: 1.5, windSpeed: 1.4 });
  assert.ok(glideFig.upper.rotation.x > 0.3, 'gliding figure should lean forward aerodynamically');
  assert.ok(glideFig.armR.rotation.x > 0.5, 'gliding sleeves should sweep back');
  assert.ok(glideFig.ponytail.morphTargetInfluences[0] > 0.65);

  const rideFig = makeFig();
  animateLivingFigure(rideFig, { time: 1.5, isPlayer: true, mounted: true, speed: 18, turnRate: -1.0 });
  assert.ok(rideFig.armR.rotation.x < -0.5, 'mounted rider should hold reins forward');
  assert.ok(rideFig.elbR.rotation.x < -0.5);
});
