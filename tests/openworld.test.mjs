import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../three.module.min.js';
import {WHITEBOX_ANCHORS} from '../world/whitebox-world-manifest.js';

globalThis.__SHANSI_THREE = THREE;
const {SpatialTerrainIndex, nearestOpenWorldPlace} = await import('../world/openworld.js');

test('SpatialTerrainIndex interpolates sloped terrain, ignores vertical walls, and prioritizes bridges over riverbed', () => {
  const index = new SpatialTerrainIndex({ xMin: -100, xMax: 100, zMin: -100, zMax: 100, cellSize: 16 });
  // Sloped hillside quad from z=0 (y=0) to z=20 (y=10)
  index.addTriangle(0, 0, 0, 20, 0, 0, 20, 10, 20, 0);
  index.addTriangle(0, 0, 0, 20, 10, 20, 0, 10, 20, 0);
  // Vertical cliff wall that must be skipped as non-walkable
  index.addTriangle(5, 0, 5, 5, 25, 5, 15, 25, 5, 0);
  // Riverbed below and bridge deck above at x in [-30, -10], z in [-10, 10]
  index.addTriangle(-30, -4, -10, -10, -4, -10, -10, -4, 10, 0);
  index.addTriangle(-30, -4, -10, -10, -4, 10, -30, -4, 10, 0);
  index.addTriangle(-28, 1.2, -4, -12, 1.2, -4, -12, 1.2, 4, 3);
  index.addTriangle(-28, 1.2, -4, -12, 1.2, 4, -28, 1.2, 4, 3);

  assert.ok(Math.abs(index.sampleFloor(10, 10, 50) - 5) < 1e-5);
  assert.ok(Math.abs(index.sampleFloor(5, 16, 50) - 8) < 1e-5);
  // Bridge surface wins over riverbed when reachable
  assert.ok(Math.abs(index.sampleFloor(-20, 0, 5) - 1.2) < 1e-5);
  // Beneath bridge ceiling, riverbed is still found
  assert.ok(Math.abs(index.sampleFloor(-20, 0, 0) - (-4)) < 1e-5);
  // Out of bounds returns -Infinity
  assert.equal(index.sampleFloor(500, 500, 50), -Infinity);
});

test('nearestOpenWorldPlace resolves all 20 authored whitebox anchors accurately', () => {
  for (const [regionId, [x, z]] of Object.entries(WHITEBOX_ANCHORS)) {
    const hit = nearestOpenWorldPlace(x + 3, z - 2);
    assert.ok(hit, `missing anchor match for ${regionId}`);
    assert.equal(hit.place.region, regionId);
    assert.ok(hit.dist < 5);
  }
});
