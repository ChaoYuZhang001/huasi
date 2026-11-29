import test from 'node:test';
import assert from 'node:assert/strict';
import {createRouteAudio,routeAudioProfile,routeAudioCue} from '../world/route-audio.js';

test('route profiles use distinct layers for town, temple and water',()=>{
  assert.deepEqual(routeAudioProfile('town'),{cue:'bird',period:9.5});
  assert.deepEqual(routeAudioProfile('temple'),{cue:'bell',period:13});
  assert.deepEqual(routeAudioProfile('sanjiang','skiff'),{cue:'oar',period:3.2});
});

test('route audio emits periodic ambience and a single near-target cue',()=>{
  const events=[];const audio=createRouteAudio(name=>events.push(name));
  audio.tick({regionId:'town',dt:9.5,distance:30});
  assert.deepEqual(events,['bird']);
  audio.tick({regionId:'town',dt:.1,distance:8});
  assert.deepEqual(events,['bird','greet']);
  audio.tick({regionId:'town',dt:.1,distance:7});
  assert.deepEqual(events,['bird','greet']);
  audio.tick({regionId:'town',dt:.1,distance:11});
  audio.tick({regionId:'town',dt:.1,distance:8});
  assert.deepEqual(events,['bird','greet','greet']);
});

test('changing transport profile resets the layer clock',()=>{
  const events=[];const audio=createRouteAudio(name=>events.push(name));
  audio.tick({regionId:'sanjiang',mode:'skiff',dt:3.2});
  assert.deepEqual(events,['oar']);
  audio.tick({regionId:'temple',dt:3.2});
  assert.deepEqual(events,['oar']);
  audio.tick({regionId:'temple',dt:13});
  assert.deepEqual(events,['oar','bell']);
});

test('long suspended frames never replay an ambience backlog',()=>{
  const events=[];const audio=createRouteAudio(name=>events.push(name));
  audio.tick({regionId:'town',dt:95});
  assert.deepEqual(events,['bird']);
  audio.tick({regionId:'town',dt:9.4});
  assert.deepEqual(events,['bird']);
  audio.tick({regionId:'town',dt:.1});
  assert.deepEqual(events,['bird','bird']);
});

test('target cues expose bounded distance falloff and stereo position',()=>{
  assert.deepEqual(routeAudioCue(0,-2),{distance:0,pan:-1,gain:1});
  assert.deepEqual(routeAudioCue(8,.5),{distance:8,pan:.5,gain:.61});
  assert.deepEqual(routeAudioCue(Infinity,99),{distance:Infinity,pan:1,gain:.65});
  const events=[];const audio=createRouteAudio((name,meta)=>events.push({name,meta}));
  audio.tick({regionId:'town',distance:6,pan:-.7});
  assert.deepEqual(events,[{name:'greet',meta:{kind:'target',distance:6,pan:-.7,gain:.676}}]);
});
