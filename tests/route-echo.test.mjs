import test from 'node:test';
import assert from 'node:assert/strict';
import {routeEchoSpec} from '../world/route-echo.js';

test('route echoes stay hidden until next-day review and aftercare are complete',()=>{
 assert.equal(routeEchoSpec('roads',{route:'detour',routeReview:true,aftercare:'pending'}),null);
 assert.equal(routeEchoSpec('roads',{route:'detour',routeReview:false,aftercare:'done'}),null);
 assert.equal(routeEchoSpec('roads',{route:'detour',routeReview:true,aftercare:'done'})?.title,'北门旧道 · 新刻线');
});

test('each completed route resolves to its authored physical region and anchor',()=>{
 const cases=[
  ['ferry','sanjiang',[42.15,16.25],'东渡船灯 · 回程记号'],
  ['detour','roads',[0,-31],'北门旧道 · 新刻线'],
  ['negotiated','sanjiang',[20.45,-3.7],'空舱牌 · 交接绳']
 ];
 for(const [route,region,anchor,title] of cases){
  const spec=routeEchoSpec(region,{route,routeReview:true,aftercare:'done'});
  assert.deepEqual(spec?.anchor,anchor);
  assert.equal(spec?.title,title);
  assert.equal(routeEchoSpec(region==='roads'?'sanjiang':'roads',{route,routeReview:true,aftercare:'done'}),null);
 }
});

test('route echo specs are independent of unrelated journey fields',()=>{
 const spec=routeEchoSpec('roads',{route:'detour',routeReview:true,aftercare:'done',day:2,returned:true,purse:{balance:0}});
 assert.equal(spec.route,'detour');
 assert.match(spec.body,/备用绳/);
});
