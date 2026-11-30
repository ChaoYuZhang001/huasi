// Verify an authored NPC-to-NPC beat produces one listener-relative audio cue.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.clear());
    await page.goto((process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/');
    await page.locator('[data-entry="free"]:enabled').click({timeout:120000});
    await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
    await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
    await page.evaluate(()=>{__g.tod.i=0;__g.tod.k=0;__g.P.pos.set(16.8,.4,11.8);__g.P.yaw=0;__g.WORLD.tick(.016);});
    await page.waitForFunction(()=>__g.npcSocial?.().scene==='tea-handoff',{timeout:5000});
    const audio=await page.evaluate(()=>({scene:__g.npcSocial(),actionBeatRuns:__g.actionBeatRuns,cues:__g.feedbackDiagnostics().audio.recentCues.filter(cue=>cue.name==='greet'&&cue.source==='routeSound')}));
    assert.equal(audio.scene.scene,'tea-handoff',JSON.stringify(audio));
    assert.ok(audio.cues.length>=1,JSON.stringify(audio));
    assert.ok(audio.cues.some(cue=>cue.kind==='social'&&Number.isFinite(cue.pan)),JSON.stringify(audio));
    assert.ok(audio.actionBeatRuns>=1,JSON.stringify(audio));
    assert.deepEqual(errors,[]);
    console.log('Passed: local NPC scene produced a listener-relative greet cue.',JSON.stringify(audio));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
