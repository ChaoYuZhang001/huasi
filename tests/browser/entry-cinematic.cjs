// Verify the first town arrival presents the chosen traveller and location
// while the director owns the camera, then returns control to the player.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.evaluate(()=>localStorage.clear());await page.reload();
  await page.locator('#entryCharacter input[value="zhou"]').check();
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  // The prelude starts before the streamed region commits and may already
  // have handed off by the time a fast build resolves.  Its retained stage
  // history is the stable contract we can inspect after the commit.
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  const prelude=await page.evaluate(()=>__g.entryPrelude);
  assert.equal(prelude.route,'town');
  assert.match(prelude.title,/三四镇/);
  assert.match(prelude.role,/周衡/);
  assert.match(prelude.objective,/沈姨|赈茶/);
  assert.match(prelude.relationship,/沈姨/);
  assert.equal((await page.locator('#preludeLine').textContent()).trim(),prelude.relationship);
  assert.ok(prelude.stages.some(stage=>stage.phase==='brand'),JSON.stringify(prelude));
  // Production CDN latency can let the short director beat finish before a
  // polling turn observes its active state.  The persistent run counter and
  // handoff stage are the stable production contract.
  await page.waitForFunction(()=>__g.directorRuns>0,{timeout:120000});
  const beat=await page.evaluate(()=>({banner:document.querySelector('#banner')?.innerText||'',director:__g.directorKind,role:__g.P.style,region:__g.WORLD.id,prelude:__g.entryPrelude,cinematic:__g.entryCinematic}));
  assert.match(beat.banner,/三四镇/);
  assert.match(beat.banner,/周衡/);
  assert.match(beat.banner,/勘水员/);
  assert.equal(beat.role,'zhou');
  assert.equal(beat.region,'town');
  assert.ok(beat.director==='entry'||beat.cinematic.active===false,JSON.stringify(beat));
  assert.match(beat.cinematic.bar,/vh$/);
  assert.equal(beat.prelude.visible,false,JSON.stringify(beat.prelude));
  assert.ok(beat.prelude.stages.some(stage=>stage.phase==='handoff'),JSON.stringify(beat.prelude));
  const audio=await page.evaluate(()=>__g.feedbackDiagnostics().audio.recentCues);
  assert.ok(audio.some(cue=>cue.name==='entry-motif'&&cue.source==='entryPrelude'),JSON.stringify(audio));
  assert.ok(audio.some(cue=>cue.name==='entry-bell'&&cue.source==='entryDirector'),JSON.stringify(audio));
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
  assert.equal(await page.evaluate(()=>__g.GS.state),'play');
  assert.deepEqual(await page.evaluate(()=>__g.entryCinematic),{active:false,bar:'0vh'});
  assert.deepEqual(errors,[]);
  console.log('Passed: first town arrival presents selected traveller context and returns control.',JSON.stringify(beat));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
