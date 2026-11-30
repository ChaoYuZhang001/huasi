// Cross the real town by walking, including the east detour after the west gate closes.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {visit}=require('./walk.cjs');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(url,async route=>{
   const response=await route.fetch(),html=await response.text();
   const inspect=`window.riverTest={visit:${visit.toString()},
    face(id){const t=IA.find(a=>a.id===id),v=t.p.clone().sub(P.pos);P.view='first';P.yaw=Math.atan2(-v.x,-v.z);
      P.pitch=Math.atan2(t.p.y-P.camY-P.eye,Math.hypot(v.x,v.z));updCamera(.05);findIA();return curIA?.id;},
    closed(){return WORLD.active.root.getObjectByName('西桥封桥横木').visible&&!nb[cellOf(0,-7)]?.length;}
   };`;
   await route.fulfill({response,body:html.replace('window.__g={',inspect+'window.__g={')});
  });
  async function enter(button){
   await page.goto(url);await page.locator('[data-entry='+button+']:enabled').click({timeout:120000});
   await page.waitForFunction(()=>__g.GS.state==='play');
   await page.waitForFunction(()=>__g.WORLD.id==='town'&&(!__g.WORLD.travelStatus||!__g.WORLD.travelStatus().busy),{timeout:120000});
   // The first-entry director deliberately owns movement for three seconds.
   // Let it finish so this task-path harness tests the live player controls.
   await page.waitForTimeout(3500);
  }
  async function talk(key){
   const id='river:'+key,walk=await page.evaluate(id=>riverTest.visit(id),id);
   assert.ok(!walk.error,JSON.stringify(walk));assert.equal(await page.evaluate(id=>riverTest.face(id),id),id);
   await page.keyboard.press('KeyE');await page.locator('#card').waitFor({state:'visible'});
  }
  const pick=n=>page.keyboard.press('Digit'+n),close=()=>page.keyboard.press('KeyE');
  const balance=()=>page.evaluate(()=>__g.WORLD.journey.purse.balance);
  await enter('free');await talk('shen');await pick(1);await pick(1);
  await page.waitForFunction(()=>__g.directorKind==='handoff',{timeout:3000});
  assert.match(await page.locator('#msg').innerText(),/任务交接/);
  await page.evaluate(()=>{window.__handoffSamples=[];window.__handoffTimer=setInterval(()=>window.__handoffSamples.push({phase:__g.directorPhase,cinematic:__g.entryCinematic}),40);});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:3000});await close();
  const handoffSamples=await page.evaluate(()=>{clearInterval(window.__handoffTimer);return window.__handoffSamples;});
  const activeHandoffSamples=handoffSamples.filter(sample=>sample.phase);
  const handoffPhases=[...new Set(activeHandoffSamples.map(sample=>sample.phase))];
  assert.deepEqual(handoffPhases,['establish','objective','handoff'],JSON.stringify(handoffSamples));
  assert.ok(activeHandoffSamples.length>0&&activeHandoffSamples.every(sample=>sample.cinematic.active),JSON.stringify(handoffSamples));
  assert.equal(await balance(),12);await page.waitForFunction(()=>riverTest.closed());
  assert.deepEqual(await page.evaluate(()=>__g.WORLD.caseProgress()),{done:1,total:7,next:'茶篓出货',complete:false});
  await page.waitForFunction(()=>document.querySelector('#caseProgress')?.textContent.includes('1/7'),{timeout:3000});
  await talk('yun');await pick(1);await close();
  // Paying for the ferry opens the route-incident card. Pick its first
  // branch before closing so the next interaction reaches the live world.
  await talk('ferry');await pick(1);await pick(1);
  await page.waitForFunction(()=>__g.directorKind==='incident',{timeout:3000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:4000});await close();assert.equal(await balance(),8);
  await talk('ferry');await pick(1);await close();
  await talk('clerk');await pick(1);
  await page.waitForFunction(()=>__g.directorKind==='settlement',{timeout:3000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:4000});await close();assert.equal(await balance(),36);
  assert.deepEqual(await page.evaluate(()=>__g.WORLD.caseProgress()),{done:4,total:7,next:'查旧票',complete:false});
  await talk('archive');await close();await talk('yun');await close();await talk('shen');await pick(2);await close();
  await enter('resume');await talk('hearing');await pick(1);await pick(1);await close();
  await page.waitForFunction(()=>!riverTest.closed());await talk('shen');await close();await page.keyboard.press('KeyM');
  await page.locator('#atlasBookTab').click();assert.match(await page.locator('.river-journal').innerText(),/分时行水/);
  assert.equal(await balance(),36);assert.deepEqual(errors,[]);
  console.log('Passed: real town walk, closed bridge and detour, delivery, meeting, two clues, save/resume, water agreement and journal.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
