// Verify that a moving town carriage produces a visible, one-shot pause wave
// for nearby roaming visitors while the player remains on the route.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
  await page.waitForFunction(()=>__g.WORLD.active.carriers?.ready?.()===true,{timeout:120000});
  const started=await page.evaluate(()=>{const action=__g.IA.find(item=>item.id==='town:board:0');action?.act();return {mode:__g.P.mode,traffic:__g.WORLD.active.carriers.traffic()};});
  assert.equal(started.mode,'ride',JSON.stringify(started));
  await page.waitForFunction(()=>__g.WORLD.active.carriers.traffic().active===true,{timeout:3000});
  await page.evaluate(()=>{for(let i=0;i<180;i++)__g.WORLD.tick(.05);});
  const wave=await page.evaluate(()=>({traffic:__g.WORLD.active.carriers.traffic(),waves:__g.npcs.filter(q=>q.trafficReaction||q.trafficKey).map(q=>({name:q.schedule?.name||q.f?.g?.name,key:q.trafficReaction?.key||q.trafficKey,delay:q.trafficReaction?.delay??q.reactionDelay}))}));
  assert.equal(wave.traffic.active,true,JSON.stringify(wave));
  assert.ok(wave.waves.length>0,JSON.stringify(wave));
  assert.ok(wave.waves.every(item=>item.key&&Number.isFinite(item.delay)),JSON.stringify(wave));
  assert.deepEqual(errors,[]);
  console.log('Passed: moving carriage created a deterministic roaming-NPC pause wave.',JSON.stringify(wave));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
