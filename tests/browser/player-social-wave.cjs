// Verify that approaching a living NPC makes them face the player once,
// and that leaving/re-entering creates a new social beat.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  await page.goto(url);await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  const first=await page.evaluate(()=>{
    const q=__g.npcs.find(n=>n.schedule?.name==='行旅货郎');
    if(!q)throw Error('missing scheduled NPC');
    __g.P.mode='walk';__g.P.pos.set(q.p.x+2,q.p.y,q.p.z);__g.P.camY=q.p.y;
    return {name:q.schedule.name,position:[q.p.x,q.p.y,q.p.z]};
  });
  await page.waitForFunction(name=>__g.npcs.some(q=>q.schedule?.name===name&&/^town:player:/.test(q.playerKey)),first.name,{timeout:5000});
  const near=await page.evaluate(name=>{const q=__g.npcs.find(n=>n.schedule?.name===name);return {key:q.playerKey,reactionT:q.reactionT,yaw:q.yaw,reactionYaw:q.reactionYaw};},first.name);
  assert.match(near.key,/^town:player:行旅货郎:1$/);assert.ok(near.reactionT>0||Math.abs(near.yaw-near.reactionYaw)<.2,JSON.stringify(near));
  await page.evaluate(()=>__g.P.pos.set(0,0,54));
  await page.waitForTimeout(500);
  await page.evaluate(name=>{const q=__g.npcs.find(n=>n.schedule?.name===name);__g.P.pos.set(q.p.x+2,q.p.y,q.p.z);__g.P.camY=q.p.y;},first.name);
  await page.waitForFunction(name=>__g.npcs.some(q=>q.schedule?.name===name&&/^town:player:.*:2$/.test(q.playerKey)),first.name,{timeout:5000});
  const second=await page.evaluate(name=>__g.npcs.find(n=>n.schedule?.name===name).playerKey,first.name);
  assert.equal(second,'town:player:行旅货郎:2');assert.deepEqual(errors,[]);
  console.log('Passed: player approach produced repeatable NPC social beats.',JSON.stringify({first:near,second}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
