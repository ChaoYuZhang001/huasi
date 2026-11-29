// Verify that the live soundscape changes with time of day and transport.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href);
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:120000});
  await page.waitForFunction(()=>__g.runtimeMetrics().audioLayer.id==='town_day',{timeout:10000});
  const day=await page.evaluate(()=>__g.runtimeMetrics().audioLayer);
  await page.evaluate(()=>{__g.tod.i=2;__g.tod.k=1;});
  await page.waitForFunction(()=>__g.runtimeMetrics().audioLayer.id==='town_evening',{timeout:5000});
  const evening=await page.evaluate(()=>__g.runtimeMetrics().audioLayer);
  await page.evaluate(()=>{const action=__g.IA.find(item=>item.id==='town:board:0');action?.act();});
  await page.waitForFunction(()=>__g.P.mode==='ride'&&__g.runtimeMetrics().audioLayer.id==='carriage_evening',{timeout:5000});
  const carriage=await page.evaluate(()=>({mode:__g.P.mode,layer:__g.runtimeMetrics().audioLayer,cues:__g.feedbackDiagnostics().audio.recentCues.filter(item=>item.name==='layer')}));
  assert.equal(day.id,'town_day',JSON.stringify(day));
  assert.equal(evening.id,'town_evening',JSON.stringify(evening));
  assert.equal(carriage.layer.id,'carriage_evening',JSON.stringify(carriage));
  assert.ok(carriage.cues.length>=3,JSON.stringify(carriage));
  assert.deepEqual(errors,[]);
  console.log('Passed: scene audio layers crossfaded for day, evening and carriage.',JSON.stringify({day,evening,carriage}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
