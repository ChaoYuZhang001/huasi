import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from '../three.module.min.js';

import { createSweptRoofGeometry, classifyHallStyle, isRoofedHall } from '../world/openworld-architecture.js';
import { repairBuildingSites } from '../world/openworld-site-repair.js';
import { resolveLocomotionState, createLocomotionMachine } from '../characters/full-skeleton.js';
import { applyPropImpulse, stepPropPhysics, evaluateSwimming } from '../world/openworld-physics.js';
import { checkTrafficYield, createReputationSystem, ROADSIDE_ENCOUNTERS } from '../world/openworld-ai.js';
import { projectSunToScreen } from '../world/cinematic-pipeline.js';
import { projectRadarPoint } from '../world/openworld-hud.js';
import { classifyNpcTheme, upgradeHeroCharacter, animateHeroCraft } from '../world/character-craft.js';
import { animateLivingFigure } from '../world/character-polish.js';
import { createOpenWorldQuestSystem, OPENWORLD_COMMISSIONS } from '../world/openworld-quests.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('swept Chinese roof geometry lifts corners above mid-eave and classifies sect roof styles', () => {
  const g = createSweptRoofGeometry(THREE, 16, 10, 3.2, 0.85);
  const pos = g.attributes.position;
  assert.ok(pos.count > 100);
  let maxCornerY = -Infinity, minMidEdgeY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i)), y = pos.getY(i), z = Math.abs(pos.getZ(i));
    if (x > 7.8 && z > 4.8) maxCornerY = Math.max(maxCornerY, y);
    if (x < 0.8 && z > 4.8) minMidEdgeY = Math.min(minMidEdgeY, y);
  }
  assert.ok(maxCornerY > minMidEdgeY + 0.5, `corner eaves (${maxCornerY}) should flare above mid-eave (${minMidEdgeY})`);
  assert.equal(classifyHallStyle('山门-body/building-山门/temple-campus'), 'temple');
  assert.equal(classifyHallStyle('金顶-body/wudang-campus'), 'jade');
  assert.equal(classifyHallStyle('客栈-body/town-campus'), 'slate');
  g.dispose();
});

test('full-body locomotion state machine transitions cleanly across idle, sprint, air, land, swim, mount & glide', () => {
  assert.equal(resolveLocomotionState({ speed: 0 }), 'idle');
  assert.equal(resolveLocomotionState({ speed: 12 }), 'sprint');
  assert.equal(resolveLocomotionState({ onGround: false, velY: 4 }), 'jump_rise');
  assert.equal(resolveLocomotionState({ onGround: false, velY: -3 }), 'fall');
  assert.equal(resolveLocomotionState({ swimming: true, speed: 3.5 }), 'swim_stroke');
  assert.equal(resolveLocomotionState({ mounted: true, speed: 18 }), 'mount_gallop');
  assert.equal(resolveLocomotionState({ gliding: true, speed: 45 }), 'glide_soar');

  const sm = createLocomotionMachine();
  sm.step({ dt: 0.016, onGround: false, velY: -8 });
  const landed = sm.step({ dt: 0.016, onGround: true, velY: -8, speed: 0.2 });
  assert.equal(landed.state, 'land_recover');
  assert.ok(landed.landImpulse > 0.5);

  const swim = sm.step({ dt: 0.05, swimming: true, speed: 4.0, onGround: false });
  assert.equal(swim.state, 'swim_stroke');
  assert.ok(swim.swimPhase > 0);
});

test('rigid-body prop physics applies impulse, gravity bounce, and breakage on high-speed impact', () => {
  const prop = { x: 1, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, rxV: 0, rzV: 0, radius: 0.4, mass: 0.7, durability: 1.0, hp: 1.0, broken: false, sleeping: true };
  const gentle = applyPropImpulse(prop, { x: 0.4, y: 0, z: 0 }, { x: 4, z: 0 }, { radius: 0.55 });
  assert.equal(gentle.hit, true);
  assert.equal(gentle.broke, false);
  assert.ok(prop.vx > 2 && prop.vy > 1);

  stepPropPhysics(prop, 0.05, 0);
  assert.ok(prop.x > 1.1 && prop.y > 0);

  const smash = applyPropImpulse(prop, { x: prop.x - 0.3, y: prop.y, z: 0 }, { x: 18, z: 0 }, { radius: 0.9, forceScale: 1.8 });
  assert.equal(smash.hit, true);
  assert.equal(smash.broke, true);
});

test('swimming buoyancy enters water cleanly at depth and climbs onto shallow shore', () => {
  const enter = evaluateSwimming({ floorY: -5.8, playerY: -4.2, waterY: -3.5, swimming: false });
  assert.equal(enter.swimming, true);
  assert.equal(enter.splashed, true);
  assert.ok(Math.abs(enter.targetY - (-4.62)) < 0.05);

  const stay = evaluateSwimming({ floorY: -5.5, playerY: -4.6, waterY: -3.5, swimming: true });
  assert.equal(stay.swimming, true);

  const exit = evaluateSwimming({ floorY: -3.6, playerY: -4.6, waterY: -3.5, swimming: true });
  assert.equal(exit.swimming, false);
  assert.equal(exit.targetY, -3.6);
});

test('systemic traffic AI brakes for obstacles in front lane and reputation tracks heat & chivalry', () => {
  const blocked = checkTrafficYield({ vehiclePos: { x: 0, z: 0 }, vehicleYaw: 0, obstaclePos: { x: 0.5, z: 6 } });
  assert.equal(blocked.yielding, true);
  assert.equal(blocked.factor, 0);

  const clearSide = checkTrafficYield({ vehiclePos: { x: 0, z: 0 }, vehicleYaw: 0, obstaclePos: { x: 8, z: 6 } });
  assert.equal(clearSide.yielding, false);
  assert.equal(clearSide.factor, 1);

  const behind = checkTrafficYield({ vehiclePos: { x: 0, z: 0 }, vehicleYaw: 0, obstaclePos: { x: 0, z: -5 } });
  assert.equal(behind.yielding, false);

  const events = [];
  const rep = createReputationSystem({ onEvent: e => events.push(e) });
  rep.recordPropertyDamage('三四镇');
  assert.equal(rep.snapshot().heat, 1);
  assert.ok(rep.snapshot().chivalry < 0);
  rep.recordHeroicDeed('击退山匪');
  assert.equal(rep.snapshot().heat, 0);
  assert.ok(rep.snapshot().chivalry > 0);
  assert.ok(ROADSIDE_ENCOUNTERS.length >= 3);
  assert.equal(events.length, 2);
});

test('sun screen-space projection reports visible alignment when camera faces sun', () => {
  const cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 2000);
  cam.position.set(0, 10, 0);
  cam.lookAt(0, 20, -100);
  cam.updateMatrixWorld();
  const sunAhead = new THREE.Vector3(0, 0.25, -1).normalize();
  const res = projectSunToScreen(THREE, cam, sunAhead);
  assert.equal(res.visible, true);
  assert.ok(res.alignment > 0.8);

  const sunBehind = new THREE.Vector3(0, 0.25, 1).normalize();
  assert.equal(projectSunToScreen(THREE, cam, sunBehind).visible, false);
});

test('open-air piers, pools and cliff terraces are excluded from roof generation while halls pass', () => {
  assert.equal(isRoofedHall({ path: '河岸埠头-body/building-河岸埠头/town-campus', x0: 0, x1: 12, y0: -4, y1: -1.5, z0: 0, z1: 8 }), false);
  assert.equal(isRoofedHall({ path: '静池-body/building-静池/kunlun-campus', x0: 0, x1: 10, y0: 70, y1: 73, z0: 0, z1: 10 }), false);
  assert.equal(isRoofedHall({ path: '雪崖台-body/building-雪崖台/kunlun-campus', x0: 0, x1: 12, y0: 70, y1: 74, z0: 0, z1: 10 }), false);
  assert.equal(isRoofedHall({ path: '风口栈道-body/building-风口栈道/kunlun-campus', x0: 0, x1: 12, y0: 70, y1: 74, z0: 0, z1: 6 }), false);
  assert.equal(isRoofedHall({ path: '大雄宝殿-body/building-大雄宝殿/temple-campus', x0: 0, x1: 18, y0: 20, y1: 28, z0: 0, z1: 14 }), true);
});

test('building site repair shifts a whole flat hall and rejects a submerged hall', () => {
  const makeRoot = () => ({position: {y: 0}, visible: true});
  const flatRoot = makeRoot();
  const waterRoot = makeRoot();
  const flat = {path: '大雄宝殿-body/building-大雄宝殿/temple-campus', x0: 0, x1: 12, y0: 4, y1: 10, z0: 0, z1: 10, root: flatRoot};
  const water = {path: '客栈-body/building-客栈/town-campus', x0: 30, x1: 42, y0: 2, y1: 8, z0: 30, z1: 40, root: waterRoot};
  const boxes = [
    {x0: 0, x1: 12, y0: 4, y1: 10, z0: 0, z1: 10, root: flatRoot},
    {x0: 30, x1: 42, y0: 2, y1: 8, z0: 30, z1: 40, root: waterRoot}
  ];
  const heightfield = {sampleFloor: (x, z) => (x > 20 ? -3.8 : 6.2)};
  const result = repairBuildingSites([flat, water], boxes, heightfield);
  assert.equal(result.shifted, 1);
  assert.equal(flatRoot.position.y, 2.2);
  assert.equal(boxes[0].y0, 6.2);
  assert.equal(result.submerged, 1);
  assert.equal(water.__siteInvalid, 'submerged');
});

test('circular radar projection maps ahead targets to negative Y and clamps distant targets cleanly', () => {
  const ahead = projectRadarPoint(0, -100, 0, 0, 0, 340, 120);
  assert.ok(ahead.y < -20 && Math.abs(ahead.x) < 1e-6);
  assert.equal(ahead.clamped, false);

  const right = projectRadarPoint(100, 0, 0, 0, 0, 340, 120);
  assert.ok(right.x > 20 && Math.abs(right.y) < 1e-6);

  const far = projectRadarPoint(0, -900, 0, 0, 0, 340, 120);
  assert.equal(far.clamped, true);
  assert.ok(Math.abs(Math.hypot(far.x, far.y) - 120) < 0.01);
});

test('all 14 sculpted next-gen GLB hero assets exist with valid binary glTF headers', () => {
  const assets = [
    'paifang-gate.glb',
    'arch-bridge.glb',
    'shaolin-pagoda.glb',
    'golden-pavilion.glb',
    'ancient-ginkgo.glb',
    'huangshan-pine.glb',
    'weeping-willow.glb',
    'karst-peak.glb',
    'alpine-crag.glb',
    'hero-jian.glb',
    'pagoda-forest.glb',
    'bronze-cauldron-lion.glb',
    'hanging-pavilion.glb',
    'wudang-gold-hall.glb'
  ];
  for (const file of assets) {
    const full = path.join(ROOT, 'models', 'nextgen', file);
    assert.ok(fs.existsSync(full), `missing sculpted GLB asset: ${file}`);
    const buf = fs.readFileSync(full);
    assert.ok(buf.length > 5000, `${file} unexpectedly small (${buf.length} bytes)`);
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${file} missing glTF magic header`);
  }
});

test('300 consecutive sprint frames keep head pitch and torso bank strictly bounded (ZERO 360° head spin)', () => {
  const sm = createLocomotionMachine();
  const fig = {
    g: new THREE.Group(),
    upper: new THREE.Group(),
    head: new THREE.Group(),
    armL: new THREE.Group(),
    armR: new THREE.Group(),
    elbL: new THREE.Group(),
    elbR: new THREE.Group(),
    moving: true,
    sit: 0,
    bow: 0,
    palms: 0,
    bk: 0
  };
  for (let i = 0; i < 300; i++) {
    fig.upper.rotation.set(0, 0, 0);
    fig.head.rotation.set(0, 0, 0);
    animateLivingFigure(fig, { time: i * 0.016, dt: 0.016, isPlayer: true, speed: 14, turnRate: 1.8 });
    sm.step({ dt: 0.016, onGround: true, speed: 14, turnRate: 1.8 });
    sm.applyToFigure(fig, i * 0.016, 1.2);
    assert.ok(Math.abs(fig.head.rotation.x) < 0.30, `head pitch exploded on frame ${i}: ${fig.head.rotation.x}`);
    assert.ok(Math.abs(fig.upper.rotation.z) < 0.35, `torso bank exploded on frame ${i}: ${fig.upper.rotation.z}`);
  }
});

test('open-world sect commissions progress, award tokens, and reputation tracks sect crimes & clears heat', () => {
  const qs = createOpenWorldQuestSystem();
  assert.equal(OPENWORLD_COMMISSIONS.length, 5);
  assert.equal(qs.snapshot().activeId, 'town-spar');
  const firstDone = qs.recordTargetDefeated('spar:town');
  assert.equal(firstDone.id, 'town-spar');
  assert.equal(qs.snapshot().completedCount, 1);
  assert.equal(qs.snapshot().activeId, 'highway-bandit');
  assert.ok(qs.snapshot().tokens.includes('三四镇安民令'));

  const rep = createReputationSystem();
  rep.recordCrime('三四镇', '三四镇镇守司');
  assert.ok(rep.snapshot().heat >= 1);
  rep.clearHeat();
  assert.equal(rep.snapshot().heat, 0);
});

test('character craft classifies sect themes and drives flowing hero ribbons & sword draw', () => {
  assert.equal(classifyNpcTheme({ role: '少林武僧', bald: true }), 'monk');
  assert.equal(classifyNpcTheme({ role: '武当道长', dao: true }), 'daoist');
  assert.equal(classifyNpcTheme({ role: '昆仑守雪人', region: 'kunlun' }), 'alpine');
  assert.equal(classifyNpcTheme({ role: '华山剑客', spar: true }), 'martial');
  assert.equal(classifyNpcTheme({ role: '茶肆掌柜' }), 'civilian');

  const g = new THREE.Group();
  const upper = new THREE.Group();
  const head = new THREE.Group();
  g.add(upper);
  upper.add(head);
  const fig = { g, upper, head };
  upgradeHeroCharacter(THREE, fig);
  assert.ok(fig.heroEnsemble && fig.heroEnsemble.ribbons.length === 4);
  assert.ok(fig.heroEnsemble.swordHolder);

  const restZ = fig.heroEnsemble.swordHolder.rotation.z;
  animateHeroCraft(fig, { time: 1.5, speed: 12, windSpeed: 1.4, gliding: true, slashing: true });
  assert.ok(Number.isFinite(fig.heroEnsemble.swordHolder.rotation.z));
  assert.notEqual(fig.heroEnsemble.swordHolder.rotation.z, restZ);
});
