import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrafficProximity} from '../world/traffic-proximity.js';

function npc(name,x,z,index=0){
  return {p:{x,y:0,z},poi:{c:index},schedule:{name},fixed:false};
}

test('traffic waves pause nearby roaming visitors once per carrier segment',()=>{
  const waves=createTrafficProximity({radius:6,segmentLength:5});
  const people=[npc('甲',2,0,0),npc('乙',5,0,1),npc('乙',4,0,3),npc('丙',20,0,2)];
  const traffic={active:true,kind:'carriage',position:[0,0,0],progress:0};
  const first=waves.tick({regionId:'town',traffic,npcs:people,dt:.016});
  assert.deepEqual(first.map(w=>[w.npc.schedule.name,w.delay]),[['甲',0],['乙',.12],['乙',.24]]);
  assert.equal(waves.tick({regionId:'town',traffic,npcs:people,dt:.016}).length,0);
  traffic.progress=5;traffic.position=[5,0,0];
  const second=waves.tick({regionId:'town',traffic,npcs:people,dt:.016});
  assert.deepEqual(second.map(w=>w.npc.schedule.name),['甲','乙','乙']);
});

test('traffic waves reset when the carrier leaves or changes region',()=>{
  const waves=createTrafficProximity();
  const person=npc('甲',1,0);
  const traffic={active:true,kind:'carriage',position:[0,0,0],progress:0};
  assert.equal(waves.tick({regionId:'town',traffic,npcs:[person]}).length,1);
  traffic.active=false;
  assert.equal(waves.tick({regionId:'town',traffic,npcs:[person]}).length,0);
  traffic.active=true;
  assert.equal(waves.tick({regionId:'roads',traffic,npcs:[person]}).length,1);
});

test('traffic waves preserve carrier kind in the segment key',()=>{
  const waves=createTrafficProximity({radius:6,segmentLength:5});
  const person=npc('甲',2,0);
  for(const kind of ['horse','barge','skiff']){
    const result=waves.tick({regionId:kind,traffic:{active:true,kind,position:[0,0,0],progress:0},npcs:[person]});
    assert.equal(result.length,1);
    assert.match(result[0].key,new RegExp(`^${kind}:${kind}:`));
  }
});
