import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../three.module.min.js';
import {WHITEBOX_ANCHORS} from '../world/whitebox-world-manifest.js';

globalThis.__SHANSI_THREE = THREE;
const {classifyWorldPart, projectPlayerToWorldMap} = await import('../world/relief-atlas.js');

test('classifyWorldPart hides debug review stage and separates Qinglü-Shanshui map layers', () => {
  assert.equal(classifyWorldPart('角色 · 八人可选/角色三视图审查台/角色审查台地面', ''), 'review');
  assert.equal(classifyWorldPart('地形骨架/示例基线-00_Topography/00_Topography', ''), 'terrain');
  assert.equal(classifyWorldPart('地形骨架/示例基线-00_SiteSection/00_SiteSection', ''), 'section');
  assert.equal(classifyWorldPart('地形骨架/示例基线-01_River/01_River', ''), 'water');
  assert.equal(classifyWorldPart('地形骨架/示例基线-全境连通古道/中央-少林古道', ''), 'road');
  assert.equal(classifyWorldPart('地形骨架/示例基线-11_Forest_Massing/11_Forest_Massing', ''), 'forest');
  assert.equal(classifyWorldPart('门派贴地基底/少林寺-贴地基底', ''), 'pad');
  assert.equal(classifyWorldPart('building-山路亭/山路亭-坡屋面--1', ''), 'roof');
  assert.equal(classifyWorldPart('供像 · 场景白模/statue-少林三佛/坐像躯干', ''), 'statue');
  assert.equal(classifyWorldPart('交通 · 马车与水运白模/vehicle-马车', ''), 'vehicle');
  assert.equal(classifyWorldPart('legacy', 'mountain'), 'terrain');
  assert.equal(classifyWorldPart('legacy', 'water'), 'water');
});

test('projectPlayerToWorldMap maps live regions onto whitebox anchors and preserves legacy coordinates', () => {
  const townPos = projectPlayerToWorldMap({
    regionId: 'town',
    localPose: [10, 0, -20],
    usingWhitebox: true
  });
  assert.equal(townPos[0], WHITEBOX_ANCHORS.town[0] + 3.5);
  assert.equal(townPos[2], WHITEBOX_ANCHORS.town[1] - 7);
  assert.ok(townPos[1] > 0);

  const shaolinPos = projectPlayerToWorldMap({
    regionId: 'temple',
    localPose: [0, 2, 0],
    usingWhitebox: true
  });
  assert.equal(shaolinPos[0], WHITEBOX_ANCHORS.temple[0]);
  assert.equal(shaolinPos[2], WHITEBOX_ANCHORS.temple[1]);
  assert.ok(shaolinPos[1] > townPos[1]);

  const legacy = projectPlayerToWorldMap({
    regionId: 'town',
    worldPos: [12, 5, 99],
    usingWhitebox: false
  });
  assert.deepEqual(legacy, [12, 5, 99]);
});
