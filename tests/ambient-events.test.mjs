import assert from 'node:assert/strict';
import test from 'node:test';
import {AMBIENT_EVENTS,AMBIENT_FOCI,createAmbientEventClock} from '../world/ambient-events.js';

test('ambient event clock emits once per region and day phase',()=>{
  const events=[],saved=[];
  const clock=createAmbientEventClock({emit:e=>events.push(e),save:s=>saved.push(s)});
  assert.equal(clock.tick({regionId:'town',phase:'day'}).id,'town-market');
  assert.deepEqual(clock.state.focus,AMBIENT_FOCI['town-market']);
  assert.equal(clock.tick({regionId:'town',phase:'day'}),null);
  assert.equal(clock.tick({regionId:'town',phase:'evening'}).id,'town-lanterns');
  assert.equal(clock.tick({regionId:'roads',phase:'evening'}).id,'road-lamps');
  assert.deepEqual(events.map(e=>e.id),['town-market','town-lanterns','road-lamps']);
  assert.deepEqual(saved.map(s=>s.key),['town:day','town:evening','roads:evening']);
});

test('saved event state restores its message and scene anchor after a reload',()=>{
  const clock=createAmbientEventClock({initial:{key:'town:evening',regionId:'town',phase:'evening',lastId:'town-lanterns',resolution:'helped',consequence:'你替茶棚收好了河灯。'}});
  assert.equal(clock.state.id,'town-lanterns');
  assert.equal(clock.state.message,'暮色归山 · 临水茶棚点起河灯');
  assert.deepEqual(clock.state.focus,AMBIENT_FOCI['town-lanterns']);
  assert.equal(clock.state.resolution,'helped');
  assert.equal(clock.state.consequence,'你替茶棚收好了河灯。');
  assert.equal(clock.tick({regionId:'town',phase:'evening'}),null);
});

test('an event choice is persisted and cleared for the next phase',()=>{
  const saved=[];
  const clock=createAmbientEventClock({save:s=>saved.push(s)});
  clock.tick({regionId:'town',phase:'day'});
  const resolved=clock.resolve('helped','你替南门脚夫把茶篓搬进街内。');
  assert.equal(resolved.resolution,'helped');
  assert.equal(clock.state.consequence,'你替南门脚夫把茶篓搬进街内。');
  assert.equal(saved.at(-1).resolution,'helped');
  assert.equal(saved.at(-1).consequence,'你替南门脚夫把茶篓搬进街内。');
  clock.tick({regionId:'town',phase:'evening'});
  assert.equal(clock.state.resolution,'');
  assert.equal(clock.state.consequence,'');
});

test('waystop events stay region-specific and reset',()=>{
  const clock=createAmbientEventClock({initial:{key:'roads:day'}});
  assert.equal(clock.tick({regionId:'islands',phase:'day'}).id,'islands-tide-mark');
  assert.equal(clock.state.regionId,'islands');
  clock.reset();
  assert.equal(clock.tick({regionId:'town',phase:'day'}).id,AMBIENT_EVENTS.town.day.id);
});

test('school, workshop, and water stop phases have distinct cues',()=>{
  for(const id of ['wudang','ming','sanjiang','whale']){
    const clock=createAmbientEventClock();
    const day=clock.tick({regionId:id,phase:'day'});
    const evening=clock.tick({regionId:id,phase:'evening'});
    assert.notEqual(day.id,evening.id);
    assert.ok(day.message.length>8);
    assert.ok(evening.message.length>8);
  }
});

test('every playable school, bureau, and southern waystop has its own phases',()=>{
  const ids=['town','roads','temple','wudang','emei','huashan','kunlun','kongtong','ming','beggar','escort','persia','vajra','wushan','sanjiang','fist','fivephoenix','eagle','sand','whale','islands'];
  for(const id of ids){
    assert.ok(AMBIENT_EVENTS[id],id);
    assert.ok(AMBIENT_EVENTS[id].day?.id,id);
    assert.ok(AMBIENT_EVENTS[id].evening?.id,id);
    assert.notEqual(AMBIENT_EVENTS[id].day.id,AMBIENT_EVENTS[id].evening.id);
  }
});

test('every ambient event lands on an authored scene anchor',()=>{
  for(const phases of Object.values(AMBIENT_EVENTS))for(const event of Object.values(phases)){
    const focus=AMBIENT_FOCI[event.id];
    assert.ok(Array.isArray(focus)&&focus.length===3,event.id);
    assert.ok(focus.every(Number.isFinite),`${event.id}: ${focus}`);
  }
});
