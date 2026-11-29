// Verify a real keyboard interaction starts and expires the non-blocking camera beat.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.evaluate(()=>localStorage.clear());await page.reload();
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play');
  await page.waitForFunction(()=>__g.WORLD.id==='town'&&(!__g.WORLD.travelStatus||!__g.WORLD.travelStatus().busy),{timeout:120000});
  await page.waitForTimeout(3500);
  const target=await page.evaluate(()=>__g.IA.find(a=>a.id==='town:return')?.p.toArray());
  assert.ok(target,'town:return missing');
  await page.evaluate((p)=>{
   const target=__g.IA.find(a=>a.id==='town:return');
   if(!target)throw new Error('town:return missing');
   __g.P.pos.set(target.p.x,target.p.y-1.2,target.p.z+1.2);__g.P.camY=__g.P.pos.y;__g.P.mode='walk';__g.P.view='third';
  },target);
  await page.waitForTimeout(120);
  const before=await page.evaluate(()=>__g.actionBeatRuns);
  await page.keyboard.press('KeyE');
  const during=await page.evaluate((before)=>({before,runs:__g.actionBeatRuns,active:__g.actionBeatActive}),before);
  assert.equal(during.runs,during.before+1,JSON.stringify(during));
  assert.equal(during.active,true,JSON.stringify(during));
  await page.waitForTimeout(850);
  assert.equal(await page.evaluate(()=>__g.actionBeatActive),false);
  assert.deepEqual(errors,[]);
  console.log('Passed: keyboard interaction starts and expires action beat.',JSON.stringify(during));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
