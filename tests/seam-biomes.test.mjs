import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../three.module.min.js';
import { buildSeamBiomes, sampleSeamPoint, SEAM_BIOMES } from '../world/seam-biomes.js';

test('Phase 1 seam definitions expose both C1 wonder belts and their story entrances', () => {
  assert.deepEqual(SEAM_BIOMES.map(seam => seam.id), ['mist-bridge-waterfall', 'red-cliff-ice-gate']);
  assert.ok(SEAM_BIOMES[0].featureKeys.includes('water-curtain-cave'));
  assert.ok(SEAM_BIOMES[0].featureKeys.includes('thousand-buddha-grotto'));
  assert.ok(SEAM_BIOMES[1].featureKeys.includes('iron-chain-bridge'));
  const start = sampleSeamPoint(SEAM_BIOMES[0], null, () => 0, 0);
  const end = sampleSeamPoint(SEAM_BIOMES[0], null, () => 0, 1);
  assert.deepEqual(start, [0, 0.22, 220]);
  assert.deepEqual(end, [110, 0.22, -450]);
});

test('buildSeamBiomes creates smooth centerline metadata and finite lightweight geometry', () => {
  const root = new THREE.Group();
  const built = buildSeamBiomes({
    THREE,
    root,
    settlementSpawns: {
      town: [0, 0, 220],
      temple: [110, 25, -450],
      huashan: [-120, 22, -390],
      kunlun: [-720, 72, -430]
    },
    floorAt: (x, z) => 1.5 + Math.sin(x * 0.01) * 0.2 + Math.cos(z * 0.01) * 0.2
  });
  assert.equal(built.count, 2);
  assert.equal(built.featureCount, 11);
  assert.equal(root.children[0].name, 'openworld-seam-biomes');
  assert.ok(built.seams.every(seam => seam.continuity === 'C1' && seam.pointCount === 33));
  for (const seamGroup of root.children[0].children) {
    const centerline = seamGroup.userData.centerline;
    assert.equal(centerline.length, 33);
    for (let i = 1; i < centerline.length; i++) {
      assert.ok(Number.isFinite(centerline[i][1]));
      assert.ok(Math.hypot(centerline[i][0] - centerline[i - 1][0], centerline[i][2] - centerline[i - 1][2]) > 0);
    }
    assert.ok(seamGroup.children.length >= 4);
  }
  built.tick(1 / 60);
});

test('seam structures stay upright, sampled to terrain, and include waterfall rockwork', () => {
  const root = new THREE.Group();
  const floorAt = (x, z) => 2 + Math.sin(x * 0.01) * 0.25 + Math.cos(z * 0.01) * 0.25;
  const built = buildSeamBiomes({
    THREE,
    root,
    floorAt,
    segments: 24
  });
  const waterfall = root.children[0].children.find(group => group.name === 'seam:mist-bridge-waterfall');
  const all = [];
  waterfall.traverse(node => all.push(node));
  const arch = all.find(node => node.name === 'seam-stone-arch');
  const grotto = all.find(node => node.name === 'thousand-buddha-grotto');
  const curtain = all.find(node => node.name === 'water-curtain-cave');
  assert.ok(arch && grotto && curtain);
  assert.equal(arch.rotation.x, 0);
  assert.equal(grotto.rotation.x, 0);
  assert.equal(curtain.rotation.x, 0);
  for (const node of [arch, grotto, curtain]) {
    const sampled = floorAt(node.position.x, node.position.z);
    assert.ok(Math.abs(node.userData.baseY - sampled) < 1e-6);
    assert.ok(node.position.y >= sampled);
  }
  assert.ok(all.some(node => node.name === 'seam-waterfall-rock-wall'));
  assert.ok(all.some(node => node.name === 'seam-waterfall-pool'));
  assert.ok(all.some(node => node.name === 'seam-whitewater-foam'));
  assert.ok(all.some(node => node.name === 'water-curtain-cave:interior'));
  const rockBatches = all.filter(node => node.userData?.staticRockBatch);
  assert.ok(rockBatches.length <= 4);
  assert.ok(all.every(node => node.name !== 'seam-waterfall-black-pillar'));
  const spray = all.find(node => node.name === 'seam-waterfall-spray');
  assert.ok(spray);
  for (const value of spray.geometry.attributes.position.array) assert.ok(Number.isFinite(value));

  const ice = root.children[0].children.find(group => group.name === 'seam:red-cliff-ice-gate');
  const iceNodes = [];
  ice.traverse(node => iceNodes.push(node));
  const deck = iceNodes.find(node => node.name === 'seam-chain-cloud-deck');
  const tablet = iceNodes.find(node => node.name === 'cliff-remnant-tablet');
  assert.ok(deck?.userData.floorSampled);
  assert.ok(tablet?.userData.floorSampled);
  assert.ok(tablet.position.y >= floorAt(tablet.position.x, tablet.position.z));
  assert.ok(iceNodes.filter(node => node.name === 'seam-iron-chain').length === 2);
  assert.equal(built.featureCount, 11);
});

test('waterfall chooses a dry highland flank and embeds its skirt below the river bed', () => {
  const root = new THREE.Group();
  const floorAt = (x, z) => (x > 100 && z < -130 && z > -330 ? 8.5 : -3.5);
  buildSeamBiomes({THREE, root, floorAt, segments: 32});
  const waterfall = root.children[0].children.find(group => group.name === 'seam:mist-bridge-waterfall');
  const sheet = waterfall.getObjectByName('seam-waterfall-sheet');
  const skirt = waterfall.getObjectByName('seam-waterfall-cliff-skirt');
  assert.ok(sheet && skirt);
  assert.ok(sheet.userData.highlandT >= 0.55 && sheet.userData.highlandT <= 0.80);
  assert.ok(sheet.userData.baseY > 4);
  assert.ok(sheet.userData.topY <= sheet.userData.ridgeY - 3 + 1e-6);
  assert.ok(skirt.userData.embedBottomY <= Math.min(sheet.userData.baseY, -3.5) - 4 + 1e-6);
});

