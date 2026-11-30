// Verify that two authored NPCs exchange a visible, deterministic beat while
// the player is idle, then the same runtime resets cleanly across a region.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const url=(process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/';
    await page.addInitScript(()=>localStorage.clear());
    await page.goto(url);await page.locator('[data-entry="free"]:enabled').click({timeout:120000});
    await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
    await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
    await page.evaluate(()=>{__g.tod.i=0;__g.tod.k=0;__g.WORLD.tick(.016);});
    await page.waitForFunction(()=>__g.npcSocial?.().scene==='tea-handoff',{timeout:5000});
    const town=await page.evaluate(()=>({social:__g.npcSocial(),people:Object.fromEntries(__g.npcs.filter(n=>['煮茶人','南门脚夫'].includes(n.schedule?.name)).map(n=>[n.schedule.name,{key:n.socialKey,scene:n.socialScene,reactionT:n.reactionT}]))}));
    assert.equal(town.social.regionId,'town');
    assert.equal(town.social.phase,'day');
    assert.deepEqual(Object.keys(town.people).sort(),['南门脚夫','煮茶人']);
    assert.ok(Object.values(town.people).every(value=>value.scene==='tea-handoff'&&value.key.includes('tea-handoff')),JSON.stringify(town));
    await page.evaluate(()=>__g.WORLD.go('sanjiang'));
    await page.waitForFunction(()=>__g.WORLD.id==='sanjiang'&&__g.P.mode==='walk',{timeout:120000});
    await page.waitForFunction(()=>__g.npcSocial?.().scene==='water-check',{timeout:5000});
    const water=await page.evaluate(()=>__g.npcSocial());
    assert.deepEqual(water.people,['理缆水手','双溪船娘']);
    await page.evaluate(()=>__g.WORLD.go('wudang'));
    await page.waitForFunction(()=>__g.WORLD.id==='wudang'&&__g.P.mode==='walk',{timeout:120000});
    await page.waitForFunction(()=>__g.npcSocial?.().scene==='cloud-hands',{timeout:5000});
    const mountain=await page.evaluate(()=>({social:__g.npcSocial(),people:__g.npcs.filter(n=>['传习道人','习拳弟子'].includes(n.schedule?.name)).map(n=>({name:n.schedule.name,scene:n.socialScene,key:n.socialKey}))}));
    assert.deepEqual(mountain.social.people,['传习道人','习拳弟子']);
    assert.ok(mountain.people.every(person=>person.scene==='cloud-hands'&&person.key.includes('cloud-hands')),JSON.stringify(mountain));
    assert.deepEqual(errors,[]);
    console.log('Passed: authored NPC pair scenes fire and reset across streamed regions.',JSON.stringify({town:town.social,water,mountain:mountain.social}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
