import test from 'node:test';
import assert from 'node:assert/strict';
import {createNpcSocialScenes,socialSceneSpecs} from '../world/npc-social-scenes.js';

const person=name=>({schedule:{name},p:{x:0,y:0,z:0}});

test('authored social scenes expose two-person regional beats',()=>{
  const specs=socialSceneSpecs('town','day');
  assert.equal(specs.length,1);
  assert.deepEqual(specs[0].people,['煮茶人','南门脚夫']);
});

test('social scene emits a staggered pair beat once per cycle',()=>{
  const scenes=createNpcSocialScenes();
  const npcs=[person('煮茶人'),person('南门脚夫')];
  const first=scenes.tick({regionId:'town',phase:'day',dt:.016,npcs});
  assert.deepEqual(first.map(w=>[w.npc.schedule.name,w.partner,w.delay]),[
    ['煮茶人','南门脚夫',0],['南门脚夫','煮茶人',.24]
  ]);
  assert.equal(scenes.tick({regionId:'town',phase:'day',dt:.016,npcs}).length,0);
  assert.equal(scenes.snapshot().scene,'tea-handoff');
  assert.equal(scenes.tick({regionId:'town',phase:'day',dt:42,npcs}).length,2);
});

test('social scene resets with a streamed region and needs both participants',()=>{
  const scenes=createNpcSocialScenes();
  const one=[person('理缆水手')];
  assert.equal(scenes.tick({regionId:'sanjiang',phase:'day',dt:.016,npcs:one}).length,0);
  const pair=[...one,person('双溪船娘')];
  assert.equal(scenes.tick({regionId:'sanjiang',phase:'day',dt:.016,npcs:pair}).length,2);
  assert.equal(scenes.tick({regionId:'town',phase:'day',dt:.016,npcs:[person('煮茶人'),person('南门脚夫')]}).length,2);
});
