import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../three.module.min.js';
import {
  atmosphereProfile,
  createAmbientAtmosphere,
  isClearOfRects,
  sampleMeadowTufts
} from '../world/world-detail.js';

test('isClearOfRects and sampleMeadowTufts keep grass strictly off paved streets and canal', () => {
  const streets = [[0, 30, 8, 50], [-23, 17, 24, 22]];
  assert.equal(isClearOfRects(0, 20, streets, 1), false);
  assert.equal(isClearOfRects(-18, 16, streets, 1), false);
  assert.equal(isClearOfRects(18, 35, streets, 1), true);

  const tufts = sampleMeadowTufts({ excludeRects: streets });
  assert.ok(tufts.length > 80, `expected generous meadow coverage, got ${tufts.length}`);
  for (const t of tufts) {
    assert.ok(t.z < -11.5 || t.z > -2.5, `tuft inside canal at z=${t.z}`);
    assert.equal(isClearOfRects(t.x, t.z, streets, 1.0), true);
  }
});

test('atmosphereProfile selects Kunlun snow, evening fireflies, petals, and daytime motes', () => {
  assert.equal(atmosphereProfile('kunlun', 0.1).kind, 'snow');
  assert.equal(atmosphereProfile('town', 1.0).kind, 'firefly');
  assert.equal(atmosphereProfile('temple', 0.1).kind, 'petal');
  assert.equal(atmosphereProfile('town', 0.1).kind, 'mote');
});

test('createAmbientAtmosphere wraps particles around player without NaN', () => {
  const scene = new THREE.Scene();
  const atm = createAmbientAtmosphere(THREE, scene, { count: 24, span: 20, height: 8 });
  assert.equal(atm.points.name, 'sansi-ambient-atmosphere');
  atm.update(0.03, { x: 10, y: 0, z: -15 }, 'town', 0.1);
  assert.equal(atm.kind, 'mote');
  atm.update(0.03, { x: 10, y: 0, z: -15 }, 'town', 1.2);
  assert.equal(atm.kind, 'firefly');
  const arr = atm.points.geometry.attributes.position.array;
  for (let i = 0; i < arr.length; i++) assert.ok(Number.isFinite(arr[i]));
});
