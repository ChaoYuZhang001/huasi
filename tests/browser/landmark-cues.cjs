// The route cue should point to a physical landmark in the scene instead of
// replacing the world with a floating quest line.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:960,height:640},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.evaluate(()=>localStorage.clear());await page.reload();
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town');
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
  await page.keyboard.press('KeyM');
  await page.locator('[data-place="wudang"]').click();
  await page.getByRole('button',{name:'步行去武当'}).click();
  await page.waitForFunction(()=>document.querySelector('#walkCue')?.textContent.includes('石桥'),{timeout:5000});
  const start=await page.evaluate(()=>{
   const b=__g.scene.getObjectByName('navigation-beacon');
   return {cue:document.querySelector('#walkCue').textContent,visible:b?.visible,pos:b?.position.toArray()};
  });
  assert.equal(start.visible,true,JSON.stringify(start));
  assert.match(start.cue,/地标 · 石桥/);
  assert(Math.abs(start.pos[2]+7)<.01,JSON.stringify(start));
  // Cross the first landmark. The next cue should move to the north gate and
  // the beacon should move with it, proving that this is a live world cue.
  await page.evaluate(()=>{__g.P.pos.z=-10;__g.P.camY=__g.P.pos.y;});
  await page.waitForFunction(()=>document.querySelector('#walkCue')?.textContent.includes('北门'),{timeout:5000}).catch(async error=>{
   const debug=await page.evaluate(()=>({id:__g.WORLD.id,pos:__g.P.pos.toArray(),guide:__g.WORLD.walkingGuide?.(),cue:__g.WORLD.walkingCue?.(),beacon:__g.WORLD.navigationBeacon?.(),dom:document.querySelector('#walkCue')?.textContent}));
   throw new Error(error.message+' '+JSON.stringify(debug));
  });
  const next=await page.evaluate(()=>{
   const b=__g.scene.getObjectByName('navigation-beacon');
   return {cue:document.querySelector('#walkCue').textContent,visible:b?.visible,pos:b?.position.toArray()};
  });
  assert.equal(next.visible,true,JSON.stringify(next));
  assert.match(next.cue,/地标 · 北门/);
  assert(Math.abs(next.pos[2]+58)<.01,JSON.stringify(next));
  // The same physical cue continues after a streamed region switch: in a
  // school the return landmark is the south gate, not a HUD-only sentence.
  assert.equal(await page.evaluate(()=>__g.WORLD.go('wudang')),true);
  await page.waitForFunction(()=>__g.WORLD.id==='wudang'&&__g.P.mode==='walk',{timeout:120000});
  await page.keyboard.press('KeyM');
  await page.locator('[data-place="huashan"]').click();
  await page.getByRole('button',{name:'步行去华山'}).click();
  await page.waitForFunction(()=>document.querySelector('#walkCue')?.textContent.includes('驻地南口'),{timeout:5000});
  const school=await page.evaluate(()=>{
   const b=__g.scene.getObjectByName('navigation-beacon');
   return {cue:document.querySelector('#walkCue').textContent,visible:b?.visible,pos:b?.position.toArray()};
  });
  assert.equal(school.visible,true,JSON.stringify(school));
  assert.match(school.cue,/地标 · 驻地南口/);
  assert(Math.abs(school.pos[2]-61)<.01,JSON.stringify(school));
  assert.deepEqual(errors,[]);
  console.log('Passed: route cues point to live bridge, gate and streamed school beacons.',JSON.stringify({start,next,school}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
