// Verify streamed region travel exposes each loading stage in the player HUD.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/');
  await page.goto(url.href);await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
  await page.evaluate(()=>{
    window.travelStageLog=[];
    const panel=document.querySelector('#travelStatus');
    const read=()=>window.travelStageLog.push({stage:document.querySelector('#travelStage')?.textContent||'',from:document.querySelector('#travelFrom')?.textContent||'',region:document.querySelector('#travelRegion')?.textContent||'',value:document.querySelector('#travelProgress')?.value||'',phase:panel.dataset.phase||'',z:getComputedStyle(panel).zIndex});
    new MutationObserver(read).observe(panel,{attributes:true,childList:true,characterData:true,subtree:true});
  });
  assert.equal(await page.evaluate(()=>__g.WORLD.go('wudang')),true);
  await page.waitForFunction(()=>__g.WORLD.id==='wudang'&&__g.WORLD.travelStatus().phase==='ready'&&!__g.WORLD.travelStatus().busy,{timeout:120000});
  const log=await page.evaluate(()=>window.travelStageLog);
  const text=log.map(item=>item.stage).join('|');
  for(const stage of ['准备行旅','载入地形','构建地标','同步行旅状态','已抵达'])assert.match(text,new RegExp(stage),JSON.stringify(log));
  assert.ok(log.some(item=>item.region==='武当'),JSON.stringify(log));
  assert.ok(log.some(item=>item.from==='三四镇'&&item.region==='武当'),JSON.stringify(log));
  assert.ok(log.some(item=>item.phase==='loading'&&item.z==='6'),JSON.stringify(log));
  assert.ok(log.some(item=>Number(item.value)>=4),JSON.stringify(log));
  console.log('Passed: streamed travel stages were visible in the HUD.',JSON.stringify(log));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
