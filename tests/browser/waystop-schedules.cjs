// Verify a non-town resident keeps a player-visible local schedule after a
// streamed waystop is built, instead of remaining a frozen landmark.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/');
  url.searchParams.set('route','skiff');url.searchParams.set('mp','off');url.searchParams.set('lang','zh');
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url.href);await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='sanjiang',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:120000});
  const day=await page.evaluate(()=>{const q=__g.npcs.find(n=>n.schedule?.name==='理缆水手');return q&&{phase:q.schedule.phase,stock:q.schedule.stock,target:[q.schedule.target[0],q.schedule.target[2]],prompt:__g.IA.find(a=>a.id==='npc:理缆水手')?.label()};});
  assert.deepEqual(day,{phase:'day',stock:'缆绳和水尺回条',target:[20.4,9],prompt:'问候 · 理缆水手'});
  await page.waitForTimeout(25000);
  const evening=await page.evaluate(()=>{const q=__g.npcs.find(n=>n.schedule?.name==='理缆水手');return {phase:q.schedule.phase,stock:q.schedule.stock,target:[q.schedule.target[0],q.schedule.target[2]],position:[+q.p.x.toFixed(1),+q.p.z.toFixed(1)]};});
  assert.equal(evening.phase,'evening');
  assert.equal(evening.stock,'高桩灯号');
  assert.deepEqual(evening.target,[22,9]);
  assert(Math.hypot(evening.position[0]-22,evening.position[1]-9)<1,'Resident did not reach the evening stop: '+JSON.stringify(evening));
  assert.deepEqual(errors,[]);
  console.log('Passed: waystop resident schedule moved from day to evening.',JSON.stringify({day,evening}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
