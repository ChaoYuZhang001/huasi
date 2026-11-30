// Automated visual-cue proxy for the blind-play gate.
//
// This deliberately hides the HUD and follows only the in-world beacon object.
// It still drives the normal player update, collision and ground walk code; it
// never assigns P.pos or teleports across a seam.  It is evidence for the
// beacon affordance, not a substitute for the required 12-person blind test.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const page=await browser.newPage({viewport:{width:960,height:640},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(url,async route=>{
   const response=await route.fetch(),html=await response.text();
  const hook=`window.blindLandmark={async follow(max=9000,targetRegion='wudang'){
    const {origin}=await import('./world/highroad.js');
    const seen=[],regions=[],seams=[],last={key:'',id:WORLD.id},transitionKeys=new Set(),seamKeys=new Set();let maxStep=0,stuck=0,far=0;
    for(let i=0;i<max;i++){
     if(WORLD.id===targetRegion){const teleport=far>0||seams.some(s=>Math.abs(s.rawStep-s.expectedOffset)>3);return {seen,regions,seams,steps:i,maxStep,stuck,far,teleport,at:P.pos.toArray(),reached:true,targetRegion};}
     const b=scene.getObjectByName('navigation-beacon');
     if(!b?.visible){keys.KeyW=false;break;}
     if(WORLD.id!==last.id){const key=last.id+'>'+WORLD.id;if(!transitionKeys.has(key)){regions.push({from:last.id,to:WORLD.id,player:P.pos.toArray(),step:i});transitionKeys.add(key);}last.id=WORLD.id;}
     const key=[WORLD.id,b.position.x.toFixed(1),b.position.z.toFixed(1)].join(':');
     if(key!==last.key){seen.push({key,beacon:[b.position.x,b.position.y,b.position.z],player:P.pos.toArray(),step:i});last.key=key;}
     const dx=b.position.x-P.pos.x,dz=b.position.z-P.pos.z,d=Math.hypot(dx,dz);
     // The town's north gate is a physical landmark just inside the seam.
     // Continue straight through it once reached; the next beacon is emitted
     // by the roads region after the normal cross() path runs.
     const crossingTownGate=WORLD.id==='town'&&b.position.z<-50&&P.pos.z<b.position.z;
     if(d<.35&&!crossingTownGate)stuck++;else stuck=0;
     if(stuck>90)break;
     P.yaw=crossingTownGate?0:Math.atan2(-dx,-dz);keys.KeyW=true;
     const before=P.pos.clone(),beforeRegion=WORLD.id;updPlayer(.033);WORLD.walkRoad();WORLD.tick(.033);
     const move=Math.hypot(P.pos.x-before.x,P.pos.z-before.z);
     if(WORLD.id!==beforeRegion){
       const [bx,bz]=origin(beforeRegion),[ax,az]=origin(WORLD.id),expected=Math.hypot(bx-ax,bz-az);
       const key=beforeRegion+'>'+WORLD.id;
       if(!seamKeys.has(key)){seams.push({from:beforeRegion,to:WORLD.id,rawStep:move,expectedOffset:expected,step:i});seamKeys.add(key);}
       if(!transitionKeys.has(key)){regions.push({from:beforeRegion,to:WORLD.id,player:P.pos.toArray(),step:i});transitionKeys.add(key);}
       await new Promise(resolve=>requestAnimationFrame(resolve));
     }else{
       maxStep=Math.max(maxStep,move);
       if(move>.55)far++;
     }
     // Let the real render loop publish the next beacon after a few normal
     // locomotion steps; otherwise a long synchronous evaluate would starve
     // updateNavigationBeacon even though the player is moving correctly.
     if(i%8===0){keys.KeyW=false;await new Promise(resolve=>requestAnimationFrame(resolve));}
    }
    keys.KeyW=false;for(let k=0;k<8;k++)updPlayer(.033);
    const teleport=far>0||seams.some(s=>Math.abs(s.rawStep-s.expectedOffset)>3);
    return {seen,regions,seams,steps:max, maxStep,stuck,far,teleport,at:P.pos.toArray(),reached:false,targetRegion};
   }};`;
   await route.fulfill({response,body:html.replace('window.__g={',hook+'window.__g={')});
  });
  await page.goto(url);await page.evaluate(()=>localStorage.clear());await page.reload();
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
  await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
  await page.keyboard.press('KeyM');
  await page.locator('[data-place="wudang"]').click();
  await page.getByRole('button',{name:'步行去武当'}).click();
  await page.waitForFunction(()=>__g.scene.getObjectByName('navigation-beacon')?.visible,{timeout:5000});
  // Remove textual guidance from the player-facing surface. The test only
  // steers toward the physical beacon in the scene.
  await page.evaluate(()=>{
   document.querySelector('#hud')?.classList.add('hide');
   for(const id of ['guide','localGuide','walkGuide','caseCompass','prompt','msg']){const el=document.querySelector('#'+id);if(el)el.style.display='none';}
  });
  const result=await page.evaluate(()=>blindLandmark.follow());
  assert.equal(result.reached,true,JSON.stringify(result));
  assert.equal(result.far,0,JSON.stringify(result));
  assert.equal(result.teleport,false,JSON.stringify(result));
  assert(result.maxStep<.55,JSON.stringify(result));
  assert(result.seen.some(item=>Math.abs(item.beacon[2]+7)<.2),JSON.stringify(result));
  assert(result.seen.some(item=>Math.abs(item.beacon[2]+58)<.2),JSON.stringify(result));
  assert(result.seen.some(item=>item.key.startsWith('roads:')),JSON.stringify(result));
  assert(result.seen.some(item=>item.key.startsWith('roads:200.0:-48.0')),JSON.stringify(result));
  assert(result.regions.some(item=>item.from==='town'&&item.to==='roads'),JSON.stringify(result));
  assert(result.regions.some(item=>item.from==='roads'&&item.to==='wudang'),JSON.stringify(result));
  assert.equal(result.seams.length,2,JSON.stringify(result));
  assert(result.seams.every(item=>Math.abs(item.rawStep-item.expectedOffset)<=3),JSON.stringify(result));
  assert.deepEqual(errors,[]);
  console.log('Passed: HUD-hidden beacon proxy crossed town → roads → Wudang through normal walking.',JSON.stringify(result));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
