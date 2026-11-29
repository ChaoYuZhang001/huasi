// Verify a failed streamed destination rolls back cleanly and does not poison the next arrival.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play');
  await page.waitForFunction(()=>__g.WORLD.id==='town'&&(!__g.WORLD.travelStatus||!__g.WORLD.travelStatus().busy),{timeout:120000});
  await page.waitForTimeout(3500);
  const before=await page.evaluate(()=>({id:__g.WORLD.id,pos:__g.P.pos.toArray()}));
  assert.equal(await page.evaluate(()=>__g.WORLD.go('unknown')),false);
  await page.waitForFunction(()=>__g.WORLD.travelStatus().phase==='failed'&&!__g.WORLD.travelStatus().busy,{timeout:120000});
  const failed=await page.evaluate(()=>({id:__g.WORLD.id,pos:__g.P.pos.toArray(),status:__g.WORLD.travelStatus()}));
  assert.equal(failed.id,before.id);
  assert.deepEqual(failed.pos,before.pos);
  assert.match(failed.status.error,/Unknown road/);
  assert.equal(await page.evaluate(()=>__g.WORLD.go('wudang')),true);
  await page.waitForFunction(()=>__g.WORLD.id==='wudang'&&__g.WORLD.travelStatus().phase==='ready'&&!__g.WORLD.travelStatus().busy,{timeout:120000});
  assert.equal(await page.evaluate(()=>__g.WORLD.go('town')),true);
  await page.waitForFunction(()=>__g.WORLD.id==='town'&&__g.WORLD.travelStatus().phase==='ready'&&!__g.WORLD.travelStatus().busy,{timeout:120000});
  assert.deepEqual(errors,[]);
  console.log('Passed: unknown-region rollback preserved pose and next region retry succeeded.',JSON.stringify({before,failed,final:await page.evaluate(()=>({id:__g.WORLD.id,status:__g.WORLD.travelStatus()}))}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
