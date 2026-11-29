// Verify that an active mounted horse participates in the same deterministic
// proximity response used by carriages.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  await page.goto(url);await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:120000});
  await page.evaluate(()=>__g.WORLD.go('roads'));
  await page.waitForFunction(()=>__g.WORLD.id==='roads'&&__g.WORLD.active.carriers?.ready?.()===true,{timeout:120000});
  const horse=await page.evaluate(()=>{
   const action=__g.IA.find(item=>item.id==='roads:saddle');
   action?.act();
   const npc=__g.npcs.find(q=>q.poi&&!q.fixed);
   if(!npc)throw Error('missing roaming road visitor');
   __g.P.pos.set(npc.p.x+2,npc.p.y,npc.p.z);__g.P.camY=__g.P.pos.y;
   __g.WORLD.tick(.1);
   return {mode:__g.P.mode,traffic:__g.WORLD.active.carriers.traffic(),waves:__g.npcs.filter(q=>q.trafficKey).map(q=>({key:q.trafficKey,delay:q.reactionDelay}))};
  });
  assert.equal(horse.mode,'walk');
  // Boarding can still be in the short director handoff; wait for the horse
  // to own the movement state before checking its traffic snapshot.
  await page.waitForFunction(()=>__g.WORLD.transport.mounted===true,{timeout:5000});
  const active=await page.evaluate(()=>{__g.WORLD.tick(.1);return {traffic:__g.WORLD.active.carriers.traffic(),waves:__g.npcs.filter(q=>q.trafficKey).map(q=>({key:q.trafficKey,delay:q.reactionDelay}))};});
  assert.equal(active.traffic.active,true,JSON.stringify(active));
  assert.equal(active.traffic.kind,'horse',JSON.stringify(active));
  assert.ok(active.traffic.key.includes(':horse:'),JSON.stringify(active));
  assert.deepEqual(errors,[]);
  console.log('Passed: mounted horse created a deterministic traffic reaction wave.',JSON.stringify(active));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
