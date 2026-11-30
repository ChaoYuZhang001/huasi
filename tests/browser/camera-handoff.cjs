// Verify that returning control after the entry director uses a short camera
// recovery instead of snapping directly to the player's steady camera.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href);
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.directorKind==='entry',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:120000});
  const handoff=await page.evaluate(()=>({recovery:__g.cameraRecovery,cinematic:__g.entryCinematic}));
  assert.equal(handoff.recovery.active,true,JSON.stringify(handoff));
  assert.equal(handoff.cinematic.active,false,JSON.stringify(handoff));
  await page.waitForFunction(()=>__g.cameraRecovery.active===false,{timeout:2000});
  assert.deepEqual(errors,[]);
  console.log('Passed: director handoff eases camera recovery before steady player control.',JSON.stringify(handoff));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
