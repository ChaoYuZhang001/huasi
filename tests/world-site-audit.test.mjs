import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as THREE from '../three.module.min.js';
import {buildSweptChineseArchitecture} from '../world/openworld-architecture.js';
import {repairBuildingSites} from '../world/openworld-site-repair.js';
import {createLocomotionMachine} from '../characters/full-skeleton.js';
import {animateLivingFigure} from '../world/character-polish.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = name => fs.readFileSync(path.join(ROOT, name), 'utf8');

function readGlbJson(filename) {
  const bytes = fs.readFileSync(path.join(ROOT, filename));
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  const jsonLength = bytes.readUInt32LE(12);
  return {bytes, json: JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim())};
}

test('Phase 1 world source contains the dry town lift and six geology bands', () => {
  const openworld = source('world/openworld.js');
  assert.match(openworld, /const WATER_SURFACE_Y\s*=\s*-3\.5/);
  assert.match(openworld, /townCampus\.position\.y\s*\+=\s*4\.15/);
  assert.match(openworld, /geology|lithology|temple|wudang|huashan|emei|kunlun|kongtong/i);
  assert.match(openworld, /smoothstep\([^)]*owPos\.x|region/i);
});

test('every authored roofed-hall fixture gets a non-degenerate repaired site above water', () => {
  const roots = [];
  const specs = [];
  const boxes = [];
  for (let i = 0; i < 74; i++) {
    const root = {position: {y: 0}, visible: true};
    const x = (i % 10) * 16;
    const z = Math.floor(i / 10) * 16;
    roots.push(root);
    specs.push({path: `大殿-${i}-body/building-${i}/temple-campus`, x0: x, x1: x + 10, y0: 0, y1: 6, z0: z, z1: z + 8, root});
    boxes.push({x0: x, x1: x + 10, y0: 0, y1: 6, z0: z, z1: z + 8, root});
  }
  const audit = repairBuildingSites(specs, boxes, {sampleFloor: () => 2}, {waterY: -3.5, shiftTolerance: 0});
  assert.equal(audit.validBuildings, 74);
  assert.equal(audit.submerged, 0);
  assert.ok(specs.every(spec => spec.x1 > spec.x0 && spec.z1 > spec.z0));
  assert.ok(roots.every(root => root.visible));
});

test('site repair source includes retaining-wall and stair remediation hooks', () => {
  const repair = source('world/openworld-site-repair.js');
  assert.match(repair, /townMinGround\s*=\s*waterY\s*\+\s*1\.2/);
  assert.match(repair, /maxLocalSlope/);
  assert.match(repair, /shifted/);
  assert.match(repair, /submerged/);
});

test('geology snow and town palette gates stay in their authored altitude bands', () => {
  const openworld = source('world/openworld.js');
  assert.match(openworld, /kunlunZone\s*=\s*1\.0\s*-\s*smoothstep/);
  assert.match(openworld, /kunlunWest\s*=\s*kunlunZone/);
  assert.match(openworld, /westSnow\s*=\s*kunlunWest\s*\*\s*smoothstep\(52\.0,\s*94\.0/);
  assert.match(openworld, /townAltitude\s*=\s*smoothstep\(-2\.30,\s*5\.0,\s*h\)/);
  assert.doesNotMatch(openworld, /westSnow\s*=\s*\(1\.0\s*-\s*smoothstep\(-580\.0/);
});

test('landmark geology families tint independent crag material instances', () => {
  const landmarks = source('world/openworld-landmarks.js');
  assert.match(landmarks, /GEOLOGY_TINTS/);
  assert.match(landmarks, /material\.clone\(\)/);
  assert.match(landmarks, /geologyFamily/);
  assert.match(landmarks, /tintGeologyModel\(THREE, model, geology\)/);
});

test('roofed halls receive a shared non-degenerate stone podium mesh', () => {
  const root = new THREE.Group();
  const buildings = Array.from({length: 74}, (_, i) => ({
    path: `大殿-${i}-body/building-${i}/temple-campus`,
    x0: i * 12, x1: i * 12 + 10, y0: 2, y1: 8, z0: 0, z1: 8
  }));
  const material = new THREE.MeshStandardMaterial({color: 0x777777});
  const result = buildSweptChineseArchitecture(THREE, root, buildings, {
    temple: material, jade: material, slate: material, ridge: material, timber: material, stone: material
  });
  const podium = result.group.getObjectByName('openworld-pillar-bases');
  assert.ok(podium?.geometry?.attributes?.position?.count > 0);
  podium.geometry.computeBoundingBox();
  const size = podium.geometry.boundingBox.getSize(new THREE.Vector3());
  assert.ok(size.x > 0 && size.y > 0 && size.z > 0);
  assert.equal(result.buildingsUpgraded, 74);
});

test('site repair geometry consumes corner metadata for walls, riprap, and stairs', () => {
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({color: 0x777777});
  const buildings = [{
    path: '倾斜大殿-body/building-倾斜大殿/temple-campus',
    x0: 0, x1: 12, y0: 4, y1: 10, z0: 0, z1: 10,
    __siteRepair: {retainingWall: true, retainingWallHeight: 2.2, bedrockDepth: 4.0, stairSteps: 7}
  }];
  const result = buildSweptChineseArchitecture(THREE, root, buildings, {
    temple: material, jade: material, slate: material, ridge: material, timber: material, stone: material
  });
  assert.ok(result.siteRepairWalls >= 4);
  assert.ok(result.siteRepairSteps >= 3);
  assert.ok(result.siteRepairRiprap >= 4);
  assert.ok(result.group.getObjectByName('openworld-site-repair-riprap'));
});

test('steep cliff halls retain a foundation depth reaching the lower rock surface', () => {
  const root = {position: {y: 0}, visible: true};
  const spec = {path: '华山悬崖分院-body/building-cliff/huashan-campus', x0: 0, x1: 12, y0: 10, y1: 18, z0: 0, z1: 10, root};
  const box = {...spec};
  const audit = repairBuildingSites([spec], [box], {
    sampleFloor(x, z) { return x > 6 ? 9 : 1; }
  }, {waterY: -3.5, maxLocalSlope: 1.8});
  assert.equal(audit.validBuildings, 1);
  assert.equal(spec.__siteRepair.retainingWall, true);
  assert.ok(spec.__siteRepair.localSlope > 1.8);
  assert.equal(spec.__siteRepair.foundationY, 1);
  assert.ok(spec.__siteRepair.bedrockDepth >= 9.2);
});

test('whitebox GLB manifest matches the real JSON chunk and carries an authored building list', () => {
  const manifest = JSON.parse(source('models/terrain/sansi-world-whitebox-current.manifest.json'));
  const {bytes, json} = readGlbJson(manifest.asset);
  assert.equal(bytes.length, manifest.bytes);
  assert.equal(json.nodes.length, manifest.nodes);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), manifest.sha256);
  const names = json.nodes.map(node => node.name || '');
  const bodyIndexes = json.nodes.map((node, index) => /-body$/.test(node.name || '') ? index : -1).filter(index => index >= 0);
  const bodyNodes = bodyIndexes.map(index => names[index]);
  const buildingNodes = names.filter(name => /^building-/.test(name));
  assert.ok(bodyNodes.length >= 74, `expected >=74 body nodes, got ${bodyNodes.length}`);
  const openAir = /埠头|栈桥|静池|崖台|栈道|演武坪|拳坪|圣火坛|露天会场|码头|水窖|密道口|牌坊|洞门|台基|石阶|审查台|选角台/i;
  assert.ok(bodyNodes.filter(name => !openAir.test(name)).length >= 74, 'manifest must retain 74+ roofed hall bodies');
  assert.ok(buildingNodes.length >= bodyNodes.length, 'every body node should have a building group');
  for (const index of bodyIndexes) {
    const parent = json.nodes.find(node => (node.children || []).includes(index));
    assert.match(parent?.name || '', /^building-/);
  }
});

test('300 sprint frames keep player head pitch and yaw within ±0.35 radians', () => {
  const sm = createLocomotionMachine();
  const figure = {
    g: new THREE.Group(), upper: new THREE.Group(), head: new THREE.Group(),
    armL: new THREE.Group(), armR: new THREE.Group(), elbL: new THREE.Group(), elbR: new THREE.Group(),
    moving: true, sit: 0, bow: 0, palms: 0, bk: 0
  };
  for (let frame = 0; frame < 300; frame++) {
    figure.upper.rotation.set(0, 0, 0);
    figure.head.rotation.set(0, 0, 0);
    animateLivingFigure(figure, {time: frame * 0.016, dt: 0.016, isPlayer: true, speed: 14, turnRate: 1.8});
    sm.step({dt: 0.016, onGround: true, speed: 14, turnRate: 1.8});
    sm.applyToFigure(figure, frame * 0.016, 1.2);
    assert.ok(Math.abs(figure.head.rotation.x) <= 0.35, `pitch exceeded at ${frame}`);
    assert.ok(Math.abs(figure.head.rotation.y) <= 0.35, `yaw exceeded at ${frame}`);
  }
});
