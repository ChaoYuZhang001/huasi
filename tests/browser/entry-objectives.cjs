// Verify that every non-town departure keeps its first playable objective on
// screen until the anchored interaction actually takes over.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const base=(process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/';
  const results=[];
  for(const route of [
   ['ridge','roads:summit:huashan','读华山山道石刻'],
   ['air','roads:launch-kite','乘木鸢巡山'],
   ['coast','whale:board:','登上海门货帆'],
   ['skiff','sanjiang:helm:','掌舵自划舢板']
  ]){
   const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const entryUrl=new URL('?route='+route[0],base).href;
   await page.route(entryUrl,async request=>{
    const response=await request.fetch(),html=await response.text();
    const hook=`window.entryTest={aim(id){const t=IA.find(a=>a.id===id),p=t.p;P.pos.set(p.x,p.y-1,p.z+1.55);P.camY=P.pos.y;P.view='first';P.yaw=Math.atan2(-(p.x-P.pos.x),-(p.z-P.pos.z));P.pitch=Math.atan2(p.y-(P.pos.y+P.eye),Math.hypot(p.x-P.pos.x,p.z-P.pos.z));updCamera(.1);camera.updateMatrixWorld(true);findIA();return curIA?.id;}};`;
    await request.fulfill({response,body:html.replace('window.__g={',hook+'window.__g={')});
   });
   await page.goto(entryUrl);
   await page.evaluate(()=>localStorage.clear());await page.reload();
   await page.locator('[data-entry=free]:enabled').click({timeout:120000});
   await page.waitForFunction(()=>__g.GS.state==='play',{timeout:120000});
   await page.waitForFunction(()=>__g.directorRuns>0,{timeout:120000});
   await page.waitForFunction(()=>__g.directorKind===null,{timeout:120000});
   await page.waitForFunction(()=>__g.WORLD.entryGuide?.(),{timeout:120000});
   const before=await page.evaluate(()=>({guide:__g.WORLD.entryGuide(),compass:{hidden:document.querySelector('#caseCompass')?.hidden,text:document.querySelector('#caseCompass')?.innerText}}));
   assert.equal(before.guide.action,route[2],JSON.stringify(before));
   assert.equal(before.compass.hidden,false,JSON.stringify(before));
   const targetId=before.guide.targetId;
   assert.ok(targetId===route[1]||targetId.startsWith(route[1]),JSON.stringify({before,targetId}));
   await page.waitForFunction(id=>__g.IA.some(a=>a.id===id&&a.label?.()),targetId,{timeout:120000});
   assert.equal(await page.evaluate(id=>entryTest.aim(id),targetId),targetId);
   await page.keyboard.press('KeyE');
   if(route[0]==='ridge')await page.locator('#card').waitFor({state:'visible'});
   else await page.waitForFunction(()=>__g.P.mode==='ride'||__g.P.mode==='flight',{timeout:10000});
   await page.waitForFunction(()=>!__g.WORLD.entryGuide?.(),{timeout:5000});
   await page.waitForFunction(()=>document.querySelector('#caseCompass')?.hidden===true,{timeout:3000});
   assert.deepEqual(errors,[]);
   results.push({route:route[0],targetId,before:before.guide,mode:await page.evaluate(()=>__g.P.mode)});
   await page.close();
  }
  console.log('Passed: non-town departures expose and complete anchored entry objectives.',JSON.stringify(results));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
