// Verify an ambient public event reaches unscheduled passers-by as a visible wave.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.evaluate(()=>localStorage.clear());await page.reload();
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town');
  await page.waitForFunction(()=>__g.npcs.filter(q=>q.crowdReactionKey==='town:day:town-market').length>=2,{timeout:12000});
  const wave=await page.evaluate(()=>__g.npcs.filter(q=>q.crowdReactionKey==='town:day:town-market').map(q=>({fixed:q.fixed,schedule:!!q.schedule,delay:q.reactionDelay,index:q.crowdReactionIndex})).filter(q=>!q.fixed&&!q.schedule));
  assert.ok(wave.length>=2,JSON.stringify(wave));
  const delays=wave.map(q=>q.delay).sort((a,b)=>a-b);
  assert.ok(delays[1]>delays[0],JSON.stringify(wave));
  assert.deepEqual(errors,[]);
  console.log('Passed: town market event produced a deterministic passer-by pause wave.',JSON.stringify(wave));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
