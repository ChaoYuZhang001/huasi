// Verify a town event reaches the scheduled group in deterministic order.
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
  await page.evaluate(()=>{__g.tod.i=1;__g.tod.k=1;__g.WORLD.tick(.016);});
  await page.waitForFunction(()=>__g.npcs.filter(q=>q.schedule&&q.reactionKey==='town:day:town-market').length>=3,{timeout:10000});
  const waits=await page.evaluate(()=>Object.fromEntries(__g.npcs.filter(q=>q.schedule&&q.reactionKey==='town:day:town-market').map(q=>[q.schedule.name,q.reactionDelay])));
  assert.ok(waits['行旅货郎']<waits['南门脚夫'],JSON.stringify(waits));
  assert.ok(waits['南门脚夫']<waits['热汤摊主'],JSON.stringify(waits));
  assert.deepEqual(errors,[]);
  console.log('Passed: market event reactions arrive in deterministic group order.',JSON.stringify(waits));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
