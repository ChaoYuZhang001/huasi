// Verify an ambient market event reaches scheduled NPC behavior and a player
// can read that reaction once through the normal conversation UI.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {visit}=require('./walk.cjs');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(url,async request=>{
   const response=await request.fetch(),html=await response.text();
   const inspect=`window.npcReactionTest={visit:${visit.toString()},face(id){const t=IA.find(a=>a.id===id),v=t.p.clone().sub(P.pos);P.view='first';P.yaw=Math.atan2(-v.x,-v.z);P.pitch=Math.atan2(t.p.y-P.camY-P.eye,Math.hypot(v.x,v.z));updCamera(.05);findIA();return curIA?.id;}};`;
   await request.fulfill({response,body:html.replace('window.__g={',inspect+'window.__g={')});
  });
  await page.goto(url);await page.evaluate(()=>localStorage.clear());await page.reload();
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play');
  await page.waitForFunction(()=>__g.WORLD.id==='town'&&(!__g.WORLD.travelStatus||!__g.WORLD.travelStatus().busy),{timeout:120000});
  await page.evaluate(()=>{__g.tod.i=1;__g.tod.k=1;__g.WORLD.tick(.016);});
  await page.waitForTimeout(3500);
  const event=await page.evaluate(()=>__g.WORLD.journey.npcReactions);
  assert.equal(event.eventId,'town-market',JSON.stringify(event));
  const walk=await page.evaluate(id=>npcReactionTest.visit(id),'npc:行旅货郎');
  assert.ok(!walk.error,JSON.stringify(walk));
  assert.equal(await page.evaluate(id=>npcReactionTest.face(id),'npc:行旅货郎'),'npc:行旅货郎');
  await page.keyboard.press('KeyE');await page.locator('#card').waitFor({state:'visible'});
  assert.match(await page.locator('#card').innerText(),/临场反应/);
  assert.equal(await page.evaluate(()=>__g.WORLD.journey.npcReactions.seen['行旅货郎']),true);
  assert.deepEqual(errors,[]);
  console.log('Passed: town market event produced a readable one-shot NPC reaction.',JSON.stringify({event}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
