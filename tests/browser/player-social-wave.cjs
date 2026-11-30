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
  const cluster=await page.evaluate(()=>{
    const people=__g.npcs.filter(q=>q.poi&&!q.fixed);
    const leader=people[0],companion=people[1];
    if(!leader||!companion)throw Error('missing roaming cluster');
    companion.p.set(leader.p.x+6.5,leader.p.y,leader.p.z);companion.f.g.position.copy(companion.p);
    __g.P.mode='walk';__g.P.pos.set(leader.p.x+2,leader.p.y,leader.p.z);__g.P.camY=leader.p.y;
    return {leader:leader.f.g.name,companion:companion.f.g.name};
  });
  await page.waitForFunction(({leader,companion})=>{
    const a=__g.npcs.find(q=>q.f.g.name===leader),b=__g.npcs.find(q=>q.f.g.name===companion);
    return /^town:player:/.test(a?.playerKey||'')&&/^town:player-group:/.test(b?.playerKey||'');
  },cluster,{timeout:5000});
  const group=await page.evaluate(({leader,companion})=>({
    leader:__g.npcs.find(q=>q.f.g.name===leader)?.playerKey,
    companion:__g.npcs.find(q=>q.f.g.name===companion)?.playerKey
  }),cluster);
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
  console.log('Passed: player approach produced repeatable NPC social beats.',JSON.stringify({group,first:near,second}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
