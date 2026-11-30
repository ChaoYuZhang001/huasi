// Verify a road ambient event reaches roaming NPCs after a real region change.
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
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
  assert.equal(await page.evaluate(()=>__g.WORLD.go('roads')),true);
  await page.waitForFunction(()=>__g.WORLD.id==='roads'&&__g.npcs.some(q=>q.reactionKey==='roads:day:road-caravan'),{timeout:120000});
  const reactions=await page.evaluate(()=>Object.fromEntries(__g.npcs.filter(q=>q.reactionKey==='roads:day:road-caravan').map(q=>[q.f.g.name||q.schedule?.name||q.reactionKey,q.reactionDelay])));
  const delays=await page.evaluate(()=>__g.npcs.filter(q=>q.reactionKey==='roads:day:road-caravan').map(q=>q.reactionDelay).filter(Number.isFinite).sort((a,b)=>a-b));
  assert.ok(delays.includes(0),JSON.stringify(reactions));
  assert.ok(delays.includes(.26),JSON.stringify(reactions));
  assert.ok(delays.includes(.52),JSON.stringify(reactions));
  assert.deepEqual(errors,[]);
  console.log('Passed: road caravan event reached roaming NPCs in ordered phases.',JSON.stringify({delays,reactions}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
