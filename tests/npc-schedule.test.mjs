import test from 'node:test';
import assert from 'node:assert/strict';
import {createNpcSchedule,advanceNpcSchedule,npcScheduleSnapshot,npcNetworkMemory,syncNpcRelationships,npcRelationshipMemory} from '../world/npc-schedule.js';

test('town duty NPCs get a two-stop day and evening route',()=>{
  for(const name of ['客栈掌柜','煮茶人','抄书人','押镖师傅','行旅货郎','热汤摊主','结伴行路人','南门脚夫']){
    const schedule=createNpcSchedule('town',name);
    assert.ok(schedule);
    assert.equal(schedule.phase,'day');
    assert.equal(schedule.stop,0);
    const evening=advanceNpcSchedule(schedule,24);
    assert.equal(evening.phase,'evening');
    assert.equal(schedule.stop,1);
    assert.notDeepEqual(evening.target,schedule.start);
    assert.match(evening.speech,/。$/);
    assert.ok(evening.stock);
  }
});

test('schedule clock wraps and reports a stable snapshot',()=>{
  const schedule=createNpcSchedule('town','煮茶人');
  advanceNpcSchedule(schedule,24);
  const next=advanceNpcSchedule(schedule,24);
  assert.equal(next.phase,'day');
  assert.equal(schedule.elapsed,0);
  assert.deepEqual(npcScheduleSnapshot(schedule),{
    name:'煮茶人',phase:'day',stop:0,elapsed:0,target:[16.8,.4,11.8],stock:'清茶可试一盏'
  });
});

test('saved elapsed time restores the same day phase after a region rebuild',()=>{
  const schedule=createNpcSchedule('town','客栈掌柜',undefined,{elapsed:24});
  assert.equal(schedule.phase,'evening');
  assert.equal(schedule.stop,1);
  assert.deepEqual(schedule.target,[-18,.51,14]);
  assert.equal(schedule.stock,'灯下只留一间空房');
});

test('market NPCs expose changing stock after the evening move',()=>{
  const vendor=createNpcSchedule('town','行旅货郎');
  const day=advanceNpcSchedule(vendor,0);
  assert.equal(day.stock,'粗绳、火折、路牌');
  const evening=advanceNpcSchedule(vendor,24);
  assert.equal(evening.stock,'灯油、雨布');
  assert.deepEqual(npcScheduleSnapshot(vendor).target,[-9.5,.51,27]);
});

test('route review is remembered by neighboring market NPCs',()=>{
  const journey={riverCase:{route:'detour',routeReview:true}};
  assert.deepEqual(npcNetworkMemory(journey,'抄书人'),{
    stock:'北门旧道路牌抄本可查',
    speech:'抄书人新添了北门旧道的路牌抄本，脚夫来问路时不必再翻全册。'
  });
  assert.deepEqual(npcNetworkMemory({npcMemory:{riverRoute:{route:'negotiated',reviewed:true}}},'行旅货郎'),{
    stock:'赈茶空舱牌和雨布',
    speech:'货郎收到下一班空舱的消息，给赈茶脚夫留了雨布和醒目的空舱牌。'
  });
  assert.deepEqual(npcNetworkMemory({npcMemory:{riverRoute:{route:'ferry',reviewed:true}}},'摆渡客'),{
    stock:'旧船灯、油纸',
    speech:'摆渡客听说东渡的水尺异常，先把旧船灯和油纸摆到后河埠，免得夜里摸黑过水。'
  });
  assert.deepEqual(npcNetworkMemory({riverCase:{route:'negotiated',routeReview:true}},'押镖师傅'),{
    stock:'空舱借渡批注可查',
    speech:'押镖师傅把议价借渡的批注写进空舱单，下一班货队可以照单交接。'
  });
  assert.deepEqual(npcNetworkMemory({riverCase:{route:'ferry',routeReview:true}},'候镖人'),{
    stock:'东渡水尺护送单可查',
    speech:'候镖人听说东渡水尺涨过，接下一趟护送时会先把船账回条压在货单上。'
  });
  assert.equal(npcNetworkMemory({riverCase:{route:'ferry'}},'抄书人'),null);
});

test('route review reaches regional waystop residents',()=>{
  const journey={riverCase:{route:'negotiated',routeReview:true}};
  for(const name of ['理缆水手','候船脚夫','栈头茶娘','岬上巡灯人']){
    const memory=npcNetworkMemory(journey,name);
    assert.ok(memory, name);
    assert.match(memory.stock,/空舱/);
    assert.match(memory.speech,/空舱|议价/);
  }
});

test('waystop residents keep a local day and evening circuit',()=>{
  const resident=createNpcSchedule('sanjiang','理缆水手',[20.4,0,9]);
  assert.ok(resident);
  const day=advanceNpcSchedule(resident,0);
  assert.equal(day.phase,'day');
  assert.equal(day.stock,'缆绳和水尺回条');
  assert.deepEqual(day.target,[20.4,0,9]);
  const evening=advanceNpcSchedule(resident,24);
  assert.equal(evening.phase,'evening');
  assert.equal(evening.stock,'高桩灯号');
  assert.deepEqual(evening.target,[22,0,9]);
});

test('unknown NPCs keep the existing fixed behavior',()=>{
  assert.equal(createNpcSchedule('temple','客栈掌柜',[1,0,1]),null);
  assert.equal(createNpcSchedule('town','陌生旅人',[1,0,1]),null);
  assert.equal(advanceNpcSchedule(null,1),null);
});

test('route review creates a mirrored cross-region relationship commitment',()=>{
  const saved=[];
  const journey={riverCase:{route:'negotiated',routeReview:true}};
  const relationships=syncNpcRelationships(journey,()=>saved.push(structuredClone(journey.npcRelationships)));
  assert.equal(saved.length,1);
  assert.equal(relationships['南门脚夫'].partner,'理缆水手');
  assert.equal(relationships['南门脚夫'].partnerRegion,'sanjiang');
  assert.equal(relationships['南门脚夫'].trust,3);
  assert.match(relationships['南门脚夫'].speech,/空舱印/);
  assert.equal(npcRelationshipMemory(journey,'理缆水手').partner,'南门脚夫');
  assert.equal(npcRelationshipMemory(journey,'理缆水手').trust,3);
  syncNpcRelationships(journey,()=>{throw new Error('unchanged relationship should not save');});
});

test('a helped world event gives the cross-region contact a persistent echo',()=>{
  const saved=[];
  const journey={worldConsequences:{'sanjiang-water-mark':{regionId:'sanjiang',resolution:'helped',consequence:'已协助复核水尺。'}}};
  const relationships=syncNpcRelationships(journey,()=>saved.push(structuredClone(journey.npcRelationships)));
  assert.equal(saved.length,1);
  assert.match(relationships['理缆水手'].eventEcho,/高桩缆位/);
  assert.match(npcRelationshipMemory(journey,'理缆水手').speech,/高桩缆位/);
  assert.equal(npcRelationshipMemory(journey,'南门脚夫'),null);
});
