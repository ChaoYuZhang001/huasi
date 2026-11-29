// Verify a streamed Kunlun visit turns the ambient thaw / listening-snow beats
// into player-visible named-NPC reactions, including the saved event clock.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/');
  url.searchParams.set('mp','off');url.searchParams.set('lang','zh');
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url.href);
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:120000});
  // Pin the clock so this regression does not depend on the host's local hour.
  await page.evaluate(()=>{__g.tod.i=1;__g.tod.from=1;__g.tod.k=1;});
  assert.equal(await page.evaluate(()=>__g.WORLD.go('kunlun')),true);
  await page.waitForFunction(()=>__g.WORLD.id==='kunlun'&&__g.P.mode==='walk'&&!__g.WORLD.travelStatus?.busy,{timeout:120000});
  await page.waitForFunction(()=>__g.npcs.some(q=>q.reactionKey==='kunlun:day:kunlun-snow-melt'),{timeout:5000});
  const day=await page.evaluate(()=>{
   const event=__g.WORLD.ambientEvent();
   const reactions=__g.npcs.filter(q=>q.reactionKey==='kunlun:day:kunlun-snow-melt').map(q=>({name:q.f.g.name,delay:q.reactionDelay}));
   const q=__g.npcs.find(n=>n.f.g.name==='守琴人');
   const action=__g.IA.find(a=>a.id==='npc:守琴人'); action?.act();
   return {event,reactions,hasKeeper:!!q,body:document.querySelector('#cBody')?.textContent||''};
  });
  assert.equal(day.event.id,'kunlun-snow-melt',JSON.stringify(day));
  assert.ok(day.reactions.length>=2,JSON.stringify(day));
  assert.equal(day.hasKeeper,true,JSON.stringify(day));
  assert.match(day.body,/水槽|雪水/);
  await page.keyboard.press('Escape');
  const evening=await page.evaluate(()=>{__g.tod.i=2;__g.tod.k=1;__g.WORLD.tick(.016);return {event:__g.WORLD.ambientEvent()};});
  await page.waitForFunction(()=>__g.npcs.some(q=>q.reactionKey==='kunlun:evening:kunlun-listening-snow'),{timeout:5000});
  const eveningState=await page.evaluate(()=>({reactions:__g.npcs.filter(q=>q.reactionKey==='kunlun:evening:kunlun-listening-snow').map(q=>({name:q.f.g.name,delay:q.reactionDelay})),raw:localStorage.getItem('huashan-temple-v1')}));
  assert.equal(evening.event.id,'kunlun-listening-snow',JSON.stringify(evening));
  assert.ok(eveningState.reactions.length>=2,JSON.stringify(eveningState));
  const saved=JSON.parse(eveningState.raw||'{}').journey?.worldEvents||{};
  assert.equal(saved.lastId,'kunlun-listening-snow',JSON.stringify(saved));
  assert.equal(saved.regionId,'kunlun',JSON.stringify(saved));
  assert.deepEqual(errors,[]);
  console.log('Passed: Kunlun ambient beats reach named NPCs in day and evening.',JSON.stringify({day:{event:day.event.id,reactions:day.reactions},evening:{event:evening.event.id,reactions:eveningState.reactions},saved}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
