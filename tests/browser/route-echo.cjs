const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:740},locale:'zh-CN'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>localStorage.setItem('huashan-temple-v1',JSON.stringify({
   view:'first',tod:1,todAt:Date.now(),
   journey:{last:'roads',visited:['town','roads'],places:{},states:{},riverCase:{
    opened:true,order:'delivered',day:2,receipt:24,water:true,paper:true,
    route:'detour',routeEvent:'marker-repaired',end:'rotate',returned:true,
    routeReview:true,aftercare:'done'
   },purse:{balance:39,earned:39,spent:0}}
  })));
  await page.goto(process.env.GAME_URL||'http://127.0.0.1:8000');
  await page.waitForFunction(()=>window.__g?.WORLD.atlas,null,{timeout:90000});
  await page.locator('[data-entry="resume"]').click();
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='roads'&&__g.P.mode==='walk',null,{timeout:120000});
  const evidence=await page.evaluate(()=>({
   echo:__g.scene.getObjectByName('river-route-echo:detour')?.name||null,
   interaction:__g.IA.find(item=>item.id==='river:route-echo:detour')?.label()||null,
   position:__g.scene.getObjectByName('river-route-echo:detour')?.position.toArray()||null,
   route:__g.WORLD.journey.riverCase.route,
   aftercare:__g.WORLD.journey.riverCase.aftercare
  }));
  assert.equal(evidence.echo,'river-route-echo:detour',JSON.stringify(evidence));
  assert.match(evidence.interaction,/北门旧道/);
  assert.equal(evidence.route,'detour');assert.equal(evidence.aftercare,'done');
  assert.deepEqual(errors,[]);
  console.log('Passed: persisted detour aftercare builds a grounded road echo and interaction');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
