import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayerProximity} from '../world/player-proximity.js';

const npc=(name,x,z)=>({p:{x,y:0,z},f:{g:{name}},poi:{c:name},fixed:false});

test('approaching nearby people creates one social wave until the player leaves',()=>{
  const waves=createPlayerProximity({radius:4,releaseRadius:6});
  const person=npc('过桥人',3,0),other=npc('看书人',20,0),npcs=[person,other];
  assert.deepEqual(waves.tick({regionId:'town',player:{x:0,y:0,z:0},npcs}).map(w=>[w.npc,w.key,w.delay]),[[person,'town:player:过桥人:1',0]]);
  assert.equal(waves.tick({regionId:'town',player:{x:1,y:0,z:0},npcs}).length,0);
  assert.deepEqual(waves.tick({regionId:'town',player:{x:10,y:0,z:0},npcs}),[]);
  assert.deepEqual(waves.tick({regionId:'town',player:{x:0,y:0,z:0},npcs}).map(w=>w.key),['town:player:过桥人:2']);
});

test('social waves reset when the active region changes',()=>{
  const waves=createPlayerProximity(),person=npc('甲',2,0);
  assert.equal(waves.tick({regionId:'town',player:{x:0,y:0,z:0},npcs:[person]}).length,1);
  assert.equal(waves.tick({regionId:'town',player:{x:0,y:0,z:0},npcs:[person]}).length,0);
  assert.equal(waves.tick({regionId:'wudang',player:{x:0,y:0,z:0},npcs:[person]}).length,1);
});

test('approaching one visitor staggers a nearby roaming group once',()=>{
  const waves=createPlayerProximity({radius:4,releaseRadius:6,groupRadius:7.5,groupReleaseRadius:9});
  const leader=npc('领路人',3,0),companion=npc('同行客',6.5,0),npcs=[leader,companion];
  const first=waves.tick({regionId:'roads',player:{x:0,y:0,z:0},npcs});
  assert.deepEqual(first.map(w=>[w.npc,w.key,w.delay]),[
    [leader,'roads:player:领路人:1',0],
    [companion,'roads:player-group:领路人:同行客:1',.28]
  ]);
  assert.equal(waves.tick({regionId:'roads',player:{x:0,y:0,z:0},npcs}).length,0);
  waves.tick({regionId:'roads',player:{x:20,y:0,z:0},npcs});
  const second=waves.tick({regionId:'roads',player:{x:0,y:0,z:0},npcs});
  assert.deepEqual(second.map(w=>w.key),['roads:player:领路人:2','roads:player-group:领路人:同行客:2']);
});
