import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../three.module.min.js';
import {
  buildDaxiongAltarEnsemble,
  buildMandorlaAureole,
  buildSanctuarySunbeams,
  mandorlaProfileFor
} from '../world/shrine-sanctuary.js';

test('mandorlaProfileFor resolves major Buddhist and Daoist icons and skips ordinary props', () => {
  assert.ok(mandorlaProfileFor('shaolin/shakyamuni'));
  assert.ok(mandorlaProfileFor('schools/puxian'));
  assert.ok(mandorlaProfileFor('schools/zhenwu'));
  assert.ok(mandorlaProfileFor('schools/zhao-gongming'));
  assert.equal(mandorlaProfileFor('shaolin-damo'), null);
  assert.equal(mandorlaProfileFor('schools/chen'), null);
});

test('buildMandorlaAureole builds multi-ring gilded lotus-flame halo cleanly', () => {
  const halo = buildMandorlaAureole(THREE, mandorlaProfileFor('shaolin/shakyamuni'));
  assert.equal(halo.name, 'sanctuary-mandorla');
  assert.ok(halo.children.length >= 25, `expected layered rings + petals + spokes, got ${halo.children.length}`);
});

test('buildDaxiongAltarEnsemble produces complete Five-Offerings and ritual implements', () => {
  const altar = buildDaxiongAltarEnsemble(THREE, { tableTopY: 1.85, tableZ: -1.6 });
  assert.equal(altar.name, 'shaolin:daxiong-sanctuary-altar');
  let meshCount = 0;
  altar.traverse(o => { if (o.isMesh) meshCount++; });
  assert.ok(meshCount >= 28, `expected rich sculpted altar pieces, got ${meshCount}`);
});

test('buildSanctuarySunbeams handles headless Node safely without document', () => {
  const beams = buildSanctuarySunbeams(THREE, [{ x: 0, y: 4.5, z: -2 }]);
  assert.equal(beams.name, 'sanctuary-sunbeams');
});
