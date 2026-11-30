import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../three.module.min.js';
import {
  animateLivingFigure,
  computeNpcGazeYaw,
  enhanceCharacterClothMaterial,
  enhancePortraitTemplate,
  enhanceRoadPropModel
} from '../world/character-polish.js';

test('enhanceCharacterClothMaterial installs idempotent cloth sheen shader hook', () => {
  const mat = new THREE.MeshStandardMaterial({ color: 0x34383a, roughness: 0.92 });
  enhanceCharacterClothMaterial(THREE, mat, { kind: 'linen', sheen: 0.2 });
  assert.equal(mat.userData.__sansiClothKind, 'linen');
  assert.ok(mat.customProgramCacheKey().includes('sansi-cloth-linen'));
  const firstCompile = mat.onBeforeCompile;
  enhanceCharacterClothMaterial(THREE, mat, { kind: 'linen', sheen: 0.2 });
  assert.equal(mat.onBeforeCompile, firstCompile);
});

test('enhancePortraitTemplate applies SSS to skin and gloss to eyes', () => {
  const group = new THREE.Group();
  const skin = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.9 }));
  skin.name = 'skin';
  const eyes = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.9 }));
  eyes.name = 'eyes';
  group.add(skin, eyes);
  enhancePortraitTemplate(THREE, group);
  assert.equal(skin.material.userData.__sansiSkinSSS, true);
  assert.ok(skin.material.roughness <= 0.65);
  assert.ok(eyes.material.roughness <= 0.15);
});

test('computeNpcGazeYaw tracks nearby players in front arc and ignores distant or rear positions', () => {
  const yaw = computeNpcGazeYaw({ x: 0, z: 0 }, 0, { x: 2.2, z: 3.0 });
  assert.ok(yaw > 0.15 && yaw <= 0.52, `expected rightward glance, got ${yaw}`);
  const behind = computeNpcGazeYaw({ x: 0, z: 0 }, 0, { x: 0, z: -3.0 });
  assert.equal(behind, 0);
  const far = computeNpcGazeYaw({ x: 0, z: 0 }, 0, { x: 1, z: 18 });
  assert.equal(far, 0);
});

test('animateLivingFigure breathes smoothly and damps NPC head gaze without NaN', () => {
  const f = {
    g: new THREE.Group(),
    upper: new THREE.Group(),
    head: new THREE.Group(),
    armL: new THREE.Group(),
    armR: new THREE.Group(),
    sit: 0, bow: 0, palms: 0, moving: false, bk: 0.5
  };
  f.upper.position.y = 0.95;
  animateLivingFigure(f, { time: 0.4, dt: 0.05, playerPos: { x: 2, z: 3 }, isPlayer: false });
  assert.ok(Number.isFinite(f.upper.position.y));
  assert.ok(Math.abs(f.upper.position.y - 0.95) > 0.0005);
  assert.ok(f.head.rotation.y > 0.01);
});

test('enhanceRoadPropModel upgrades horse coat and weapon metallic response', () => {
  const horse = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: '马体与四肢', roughness: 0.95 }));
  horse.add(body);
  enhanceRoadPropModel(THREE, horse, 'riding');
  assert.ok(body.material.roughness <= 0.6);

  const sabre = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: '练习器械', roughness: 0.85, metalness: 0.1 }));
  sabre.add(blade);
  enhanceRoadPropModel(THREE, sabre, 'sabre');
  assert.ok(blade.material.metalness >= 0.6);
});
