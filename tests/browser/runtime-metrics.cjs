// Capture the live render-loop evidence used by the gap ladder's performance gate.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.locator('[data-entry=free]:enabled').waitFor({timeout:120000});
  await page.locator('#entryRoute').selectOption('town');
  await page.locator('[data-entry=free]').click();
  await page.waitForFunction(()=>__g.GS.state==='play');
  await page.waitForFunction(()=>__g.WORLD.id==='town'&&(!__g.WORLD.travelStatus||!__g.WORLD.travelStatus().busy),{timeout:120000});
  await page.waitForTimeout(5000);
  const metrics=await page.evaluate(()=>__g.runtimeMetrics());
  assert.ok(metrics.frames>20,JSON.stringify(metrics));
  assert.ok(metrics.sampleSeconds>1,JSON.stringify(metrics));
  assert.ok(metrics.avgFrameMs>0,JSON.stringify(metrics));
  assert.ok(Number.isFinite(metrics.shadowRefreshes),JSON.stringify(metrics));
  assert.ok(metrics.shadowRefreshes<metrics.frames/2,JSON.stringify(metrics));
  assert.equal(metrics.region,'town');
  assert.ok(['idle','ready'].includes(metrics.travel.phase),JSON.stringify(metrics));
  assert.ok(metrics.stream&&['idle','building','previewing','ready'].includes(metrics.stream.state),JSON.stringify(metrics));
  assert.ok(Array.isArray(metrics.stream.cachedRegions),JSON.stringify(metrics));
  assert.deepEqual(errors,[]);
  console.log('Passed: runtime frame evidence.',JSON.stringify(metrics));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
