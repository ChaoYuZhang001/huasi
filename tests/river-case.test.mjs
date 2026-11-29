import test from 'node:test';
import assert from 'node:assert/strict';
import {openRiverCase,riverObjective,riverProgress,riverJournal,riverRouteReview,riverAftercareReview,riverAftercareGoods,riverOutcomeSnapshot,riverOutcomeDiff} from '../world/river-case.js';
import {openLedger} from '../world/trade.js';

function play(saved={}) {
  const journey=structuredClone(saved),ledger=openLedger(journey,()=>{});
  let card,evening=false;const messages=[];
  const game=openRiverCase(journey,ledger,()=>{},item=>card=item,()=>{},()=>{evening=false;},()=>evening,message=>messages.push(message));
  const act=game.interact;
  const pick=index=>card.onPick(index);
  return {journey,game,act,pick,get card(){return card;},get cash(){return ledger.purse.balance;},messages,night(){evening=true;}};
}

test('the two-bank tea order, elective advance, and personal verdict survive reload and stale choices',()=>{
  const p=play();
  p.act('shen');const accept=p.card.onPick;accept(0);accept(0);assert.equal(p.cash,30);
  const buy=p.card.onPick;buy(0);buy(0);assert.equal(p.cash,12);assert.ok(p.game.bridgeClosed());
  p.act('yun');p.pick(0);
  p.act('ferry');const load=p.card.onPick;load(0);load(0);assert.equal(p.cash,8);
  p.act('clerk');const sell=p.card.onPick;sell(0);sell(0);assert.equal(p.cash,36);
  assert.deepEqual(p.messages,['赈茶已签收 · +28 文']);
  p.act('clerk');p.pick(0);assert.equal(p.cash,34);
  p.act('archive');p.act('ferry');p.pick(0);p.act('yun');p.act('shen');p.pick(1);
  const r=play(p.journey);
  r.act('shen');const repay=r.card.onPick;repay(0);repay(0);assert.equal(r.cash,36);
  assert.equal(r.game.state.promise,'kept');assert.equal(r.game.state.credit,'settled');
  r.act('hearing');r.pick(0);r.pick(1);assert.equal(r.game.state.end,'');
  r.pick(0);r.pick(0);assert.ok(!r.game.bridgeClosed());r.night();assert.ok(r.game.bridgeClosed());
  r.act('shen');assert.ok(r.game.state.returned);
  assert.deepEqual(r.messages,['天衡之局完成 · 分时行水']);
  assert.match(riverJournal(r.game.state).join(' '),/次日从碗底收回/);
});

test('mission progress advances through the route and persists the optional consequence archive',()=>{
  const stages=[
    [{},0,'接下茶单'],
    [{opened:true,order:'offered'},1,'茶篓出货'],
    [{opened:true,order:'shipped'},2,'北岸签收'],
    [{opened:true,order:'delivered'},3,'查水尺'],
    [{opened:true,order:'delivered',water:true},4,'查旧票'],
    [{opened:true,order:'delivered',water:true,paper:true},5,'议定水约'],
    [{opened:true,order:'delivered',water:true,paper:true,end:'rotate'},6,'归档后果'],
    [{opened:true,order:'delivered',water:true,paper:true,end:'rotate',aftercare:'done'},7,'已完成']
  ];
  for(const [state,done,next] of stages)assert.deepEqual(riverProgress(state),{done,total:7,next,complete:done===7});
});

test('an overnight cargo order retains its cargo, pays the late price and permits both other water settlements',()=>{
  const p=play();p.act('shen');p.pick(0);p.pick(0);p.act('yun');p.pick(0);
  p.act('shen');p.pick(1);assert.equal(p.game.state.promise,'late');
  const resumed=play(p.journey);
  assert.deepEqual(riverObjective(resumed.game.state)[0],'ferry');
  resumed.act('ferry');resumed.pick(0);resumed.pick(0);resumed.act('clerk');resumed.pick(0);
  assert.equal(resumed.cash,30);assert.equal(resumed.game.state.receipt,22);
  resumed.act('hearing');assert.equal(resumed.card.opts,undefined);
  resumed.act('ferry');resumed.pick(0);resumed.act('archive');
  for(const [option,key,closed] of [[1,'protect',true],[2,'market',false]]){
    const branch=play(resumed.journey);branch.act('hearing');branch.pick(option);branch.pick(0);
    assert.equal(branch.game.state.end,key);assert.equal(branch.game.bridgeClosed(),closed);
  }
});

test('detour and negotiated transport routes change the settlement and journal',()=>{
  const detour=play();
  detour.act('shen');detour.pick(0);detour.pick(0);detour.act('ferry');detour.pick(1);detour.pick(0);
  assert.equal(detour.game.state.route,'detour');
  assert.equal(detour.game.state.order,'shipped');
  assert.equal(detour.game.state.routeEvent,'marker-repaired');
  assert.match(riverObjective(detour.game.state)[1],/北门旧道/);
  detour.act('clerk');assert.match(detour.card.body,/二十四文/);detour.pick(0);
  assert.equal(detour.game.state.receipt,24);
  assert.match(riverJournal(detour.game.state).join(' '),/绕北门旧道/);

  const negotiated=play();
  negotiated.act('shen');negotiated.pick(0);negotiated.pick(0);negotiated.act('ferry');negotiated.pick(2);negotiated.pick(0);
  assert.equal(negotiated.game.state.route,'negotiated');
  assert.equal(negotiated.game.state.routeEvent,'ledger-covered');
  assert.match(riverObjective(negotiated.game.state)[1],/东石桥/);
  negotiated.act('clerk');assert.match(negotiated.card.body,/二十六文/);negotiated.pick(0);
  assert.equal(negotiated.game.state.receipt,26);
  assert.match(riverJournal(negotiated.game.state).join(' '),/议价/);
});

test('each route incident offers a recoverable skip branch',()=>{
  for(const [routeIndex,route,event] of [[0,'ferry','ferry-rushed'],[1,'detour','marker-marked'],[2,'negotiated','ledger-wet']]){
    const p=play();
    p.act('shen');p.pick(0);p.pick(0);p.act('ferry');p.pick(routeIndex);p.pick(1);
    assert.equal(p.game.state.route,route);
    assert.equal(p.game.state.routeEvent,event);
    assert.equal(p.game.state.order,'shipped');
    assert.match(riverJournal(p.game.state).join(' '),/途中插曲/);
    const resumed=play(p.journey);
    assert.equal(resumed.game.state.routeEvent,event);
    resumed.act('clerk');resumed.pick(0);
    assert.equal(resumed.game.state.order,'delivered');
  }
});

function finishNextDay(routeIndex) {
  const p=play();
  p.act('shen');p.pick(0);p.pick(0);p.act('ferry');p.pick(routeIndex);p.pick(0);
  p.act('clerk');p.pick(0);p.act('ferry');p.pick(0);p.act('archive');
  const before=structuredClone(p.game.state);
  p.act('shen');p.pick(1);
  const resumed=play(p.journey);
  resumed.act('hearing');resumed.pick(0);resumed.pick(0);
  resumed.act('shen');
  return {p,resumed,before};
}

test('each transport route survives the overnight rebuild and leaves a route-specific next-day review',()=>{
  for(const [index,route,review,receipt] of [[0,'ferry','付清东渡船钱',28],[1,'detour','绕北门旧道送到茶',24],[2,'negotiated','记下船账',26]]){
    const {resumed,before}=finishNextDay(index);
    assert.equal(resumed.game.state.route,route);
    assert.equal(resumed.game.state.routeReview,true);
    assert.equal(resumed.journey.npcMemory.riverRoute.route,route);
    assert.equal(resumed.journey.npcMemory.riverRoute.receipt,receipt);
    assert.equal(resumed.journey.npcMemory.riverRoute.event,route==='ferry'?'ferry-secured':route==='detour'?'marker-repaired':'ledger-covered');
    assert.deepEqual(resumed.journey.npcMemory.riverRoute,{route,receipt,event:route==='ferry'?'ferry-secured':route==='detour'?'marker-repaired':'ledger-covered',end:'rotate',reviewed:true});
    assert.match(resumed.card.body, new RegExp(review));
    assert.match(riverJournal(resumed.game.state).join(' '),/路线回访/);
    assert.match(riverRouteReview(resumed.game.state),new RegExp(review));
    const beforeSnapshot=riverOutcomeSnapshot(before),after=riverOutcomeSnapshot(resumed.game.state);
    const diff=riverOutcomeDiff(beforeSnapshot,after);
    assert.deepEqual(diff,{day:{before:1,after:2},end:{before:'',after:'rotate'},returned:{before:false,after:true},routeReview:{before:false,after:true}});
    const persisted=play(resumed.journey);
    assert.equal(persisted.game.state.receipt,receipt);
    assert.equal(persisted.game.state.route,route);
    assert.equal(persisted.game.state.routeReview,true);
    assert.equal(persisted.game.state.returned,true);
  }
});

test('saved route receipts keep their route-specific amount',()=>{
  for(const [index,route,receipt] of [[0,'ferry',28],[1,'detour',24],[2,'negotiated',26]]){
    const p=play();p.act('shen');p.pick(0);p.pick(0);p.act('ferry');p.pick(index);p.pick(0);p.act('clerk');p.pick(0);
    const resumed=play(p.journey);
    assert.equal(resumed.game.state.route,route);
    assert.equal(resumed.game.state.receipt,receipt);
  }
});

test('a completed route exposes one persisted, route-specific aftermath follow-up',()=>{
  for(const [index,route,short] of [[0,'ferry','旧船账'],[1,'detour','旧道路牌'],[2,'negotiated','空舱牌']]){
    const {resumed}=finishNextDay(index);
    assert.equal(resumed.game.state.route,route);
    assert.equal(resumed.game.state.aftercare,'pending');
    assert.equal(riverAftercareReview(resumed.game.state).short,short);
    const before=resumed.cash;
    resumed.game.aftercare();
    assert.equal(resumed.game.state.aftercare,'done');
    assert.equal(resumed.cash,before+3);
    assert.match(resumed.card.title,/后果/);
    assert.match(riverJournal(resumed.game.state).join(' '),/路线后果/);
    const persisted=play(resumed.journey);
    assert.equal(persisted.game.state.aftercare,'done');
    assert.equal(persisted.cash,before+3);
    assert.equal(persisted.game.aftercareLabel(),null);
  }
});

test('archived route exposes a physical handoff item only after aftercare',()=>{
  assert.equal(riverAftercareGoods({route:'detour',aftercare:'pending'}),null);
  assert.deepEqual(riverAftercareGoods({route:'detour',aftercare:'done'}),{
    title:'北门路牌 · 备用绳',description:'北门旧道的拓记和备用绳放在台边。绕行的茶箱到了岔口，可以照新刻线接着走。'
  });
  assert.equal(riverAftercareGoods({route:'negotiated',aftercare:'done'}).title,'空舱牌 · 交接绳');
});

test('a short purse leaves the ferry choice recoverable and stale payment cannot ship cargo',()=>{
  const p=play({riverCase:{opened:true,order:'carrying',route:'ferry'},purse:{balance:3}});
  p.act('ferry');p.pick(0);
  assert.equal(p.game.state.order,'carrying');
  assert.match(p.card.body,/杜艄公先替你留着舱位/);
  p.journey.purse.balance=4;
  p.act('ferry');p.pick(0);p.pick(0);
  assert.equal(p.game.state.order,'shipped');
  assert.equal(p.game.state.route,'ferry');
});
