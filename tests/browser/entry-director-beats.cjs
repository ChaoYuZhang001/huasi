// Verify that the first entry hands the player from scene establishment to
// the first objective before returning control.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('?route=town',process.env.GAME_URL||'http://127.0.0.1:8000/').href);
  await page.evaluate(()=>localStorage.clear());await page.reload();
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind==='entry',{timeout:120000});
  const samples=await page.evaluate(async()=>{
   const out=[];const end=performance.now()+3600;
   while(performance.now()<end&&__g.directorKind==='entry'){
    out.push({phase:__g.directorPhase,progress:__g.directorProgress,fov:__g.camera.fov});
    await new Promise(resolve=>setTimeout(resolve,90));
   }
   return out;
  });
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
  const phases=[...new Set(samples.map(s=>s.phase).filter(Boolean))];
  assert.deepEqual(phases,['establish','objective','handoff'],JSON.stringify(samples));
  assert.ok(samples.every((s,i)=>i===0||s.progress>=samples[i-1].progress-.03),JSON.stringify(samples));
  assert.ok(Math.max(...samples.map(s=>s.fov))-Math.min(...samples.map(s=>s.fov))>2,JSON.stringify(samples));
  assert.deepEqual(errors,[]);
  console.log('Passed: entry director exposed establish → objective → handoff beats.',JSON.stringify({phases,samples:samples.length,progress:[samples[0]?.progress,samples.at(-1)?.progress]}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
