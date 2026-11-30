// The streamed travel card should preserve a dim view of the departure world
// while the destination builds, then deepen only for the short handoff.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

const game=(process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/';

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.clear());
    await page.goto(game,{waitUntil:'domcontentloaded'});
    await page.locator('[data-entry="free"]:enabled').waitFor({timeout:120000});
    await page.locator('[data-entry="free"]').click();
    await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
    const coldStart=await page.evaluate(()=>__g.WORLD.travelVeilSnapshot().length);
    assert.equal(await page.evaluate(()=>__g.WORLD.go('wudang')),true);
    await page.waitForFunction(()=>__g.WORLD.id==='wudang'&&__g.WORLD.travelStatus().phase==='ready'&&!__g.WORLD.travelStatus().busy,{timeout:120000});
    await page.waitForTimeout(520);
    const cold=await page.evaluate(start=>({samples:__g.WORLD.travelVeilSnapshot().slice(start),opacity:Number.parseFloat(document.querySelector('#travelFade')?.style.opacity||'0')||0}),coldStart);
    const staged=cold.samples.filter(item=>['preparing','loading','building','activating'].includes(item.phase));
    assert.ok(staged.some(item=>item.opacity>0&&item.opacity<.9),JSON.stringify(cold));
    assert.ok(staged.some(item=>item.phase==='loading'&&item.opacity>=.1),JSON.stringify(cold));
    assert.ok(staged.some(item=>item.phase==='activating'&&item.opacity>=.3),JSON.stringify(cold));
    assert.ok(Math.max(...staged.map(item=>item.opacity))<.9,JSON.stringify(cold));
    assert.ok(cold.opacity<.04,JSON.stringify(cold));

    const warmStart=await page.evaluate(()=>__g.WORLD.travelVeilSnapshot().length);
    assert.equal(await page.evaluate(()=>__g.WORLD.go('town')),true);
    await page.waitForFunction(()=>__g.WORLD.id==='town'&&__g.WORLD.travelStatus().phase==='ready'&&!__g.WORLD.travelStatus().busy,{timeout:120000});
    await page.waitForTimeout(520);
    const warm=await page.evaluate(start=>({samples:__g.WORLD.travelVeilSnapshot().slice(start),opacity:Number.parseFloat(document.querySelector('#travelFade')?.style.opacity||'0')||0,status:__g.WORLD.travelStatus()}),warmStart);
    const warmStaged=warm.samples.filter(item=>['preparing','activating'].includes(item.phase));
    assert.ok(warmStaged.some(item=>item.phase==='preparing'&&item.opacity<=.1),JSON.stringify(warm));
    assert.ok(Math.max(...warmStaged.map(item=>item.opacity))<.5,JSON.stringify(warm));
    assert.ok(warm.opacity<.04,JSON.stringify(warm));
    assert.deepEqual(errors,[]);
    console.log('Passed: streamed travel kept a visible continuity veil, deepened only at handoff, and stayed lighter for a warm return.',JSON.stringify({cold,warm}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
