import test from 'node:test';
import assert from 'node:assert/strict';
import {createNpcReactionStore,npcReactionFor,crowdReactionFor} from '../world/npc-reactions.js';

const market={id:'town-market',regionId:'town',phase:'day'};
const lanterns={id:'town-lanterns',regionId:'town',phase:'evening'};
const caravan={id:'road-caravan',regionId:'roads',phase:'day'};
const water={id:'sanjiang-water-mark',regionId:'sanjiang',phase:'day'};

test('ambient town events give only nearby scheduled NPCs a deterministic reaction',()=>{
  const reaction=npcReactionFor(market,'行旅货郎');
  assert.equal(reaction.eventId,'town-market');
  assert.equal(reaction.delay,0);
  assert.deepEqual(reaction.focus,[-3.95,0,39.7]);
  assert.equal(npcReactionFor(market,'抄书人'),null);
  assert.equal(npcReactionFor({id:'road-caravan',regionId:'roads',phase:'day'},'行旅货郎'),null);
  assert.equal(npcReactionFor(caravan,'挑担客').delay,0);
  assert.equal(npcReactionFor(caravan,'听水人').delay,.52);
  assert.equal(npcReactionFor(water,'理缆水手').delay,0);
  assert.equal(npcReactionFor(water,'双溪船娘').delay,.28);
  assert.equal(npcReactionFor(water,'摆渡客'),null);
});

test('reaction store persists event state and consumes each NPC greeting once',()=>{
  const saves=[];const store=createNpcReactionStore({},state=>saves.push(state));
  store.setEvent(market);
  assert.equal(store.peek('南门脚夫').eventId,'town-market');
  assert.equal(store.peek('南门脚夫').delay,.22);
  assert.equal(store.take('南门脚夫').eventId,'town-market');
  assert.equal(store.take('南门脚夫'),null);
  assert.equal(saves.at(-1).seen['南门脚夫'],true);
  const resumed=createNpcReactionStore(store.state,state=>saves.push(state));
  assert.equal(resumed.take('南门脚夫'),null);
  resumed.setEvent(lanterns);
  assert.match(resumed.take('煮茶人').text,/河灯/);
  assert.equal(resumed.state.phase,'evening');
});

test('public events create a deterministic pause wave for unscheduled passers-by',()=>{
  const first=crowdReactionFor(market,0),later=crowdReactionFor(market,3);
  assert.equal(first.key,'town:day:town-market');
  assert.deepEqual(first.focus,[-3.95,0,39.7]);
  assert.ok(later.delay>first.delay);
  assert.equal(crowdReactionFor(lanterns,0),null);
  assert.equal(crowdReactionFor(caravan,0).delay,.62);
});
