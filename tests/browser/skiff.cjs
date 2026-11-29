// Drive real keyboard and Chromium touch events. Only the walk to the fixed
// ferry uses the shared navigation harness (the same collisions as the game).
const assert = require('node:assert/strict');
const {mkdirSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require('playwright-core');
const {visit} = require('./walk.cjs');

const base = new URL(process.env.GAME_URL || 'http://127.0.0.1:8000/');
base.searchParams.set('mp','off');
base.searchParams.set('lang','zh');
const screenshotDir = process.env.SKIFF_SCREENSHOTS;
if(screenshotDir)mkdirSync(screenshotDir,{recursive:true});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

async function shot(page,name){
  if(screenshotDir)await page.screenshot({path:join(screenshotDir,name+'.jpg'),type:'jpeg',quality:85});
}

async function enter(page,action='free'){
  const button=page.locator('[data-entry="'+action+'"]:enabled');
  if(await page.evaluate(()=>navigator.maxTouchPoints>0))await button.tap({timeout:120000});
  else await button.click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='sanjiang',null,{timeout:120000});
  // The route entry director owns input for its short intro. Wait for the
  // handoff before selecting the helm so the test follows the player-visible
  // sequence instead of racing the blocked keyboard path.
  await page.waitForFunction(()=>__g.directorKind===null,null,{timeout:120000});
}
async function ready(page){
  await page.waitForFunction(()=>__g.WORLD.active?.carriers?.carrier?.children.some(c=>c.isGroup));
}
async function state(page){
  return page.evaluate(()=>{
    const {P,WORLD}=__g,f=WORLD.active.carriers.carrier;
    return {x:f.position.x,z:f.position.z,yaw:f.rotation.y,mode:P.mode,travel:WORLD.transport.travelMode,
      dock:WORLD.journey.carrierDocks?.sanjiang??0,action:WORLD.transport.skiffAction||null};
  });
}
async function waitForBoarding(page){
  await page.waitForFunction(()=>skiffTest.looking()?.startsWith('sanjiang:helm:'));
}
async function expectHelm(page){
  await page.waitForFunction(()=>__g.P.mode==='ride'&&__g.WORLD.transport.travelMode==='skiff');
}
// Selection and interaction use the normal HUD. The nearest usable spot is
// discovered by traversing the walkable navigation grid, never by teleporting.
async function approach(page,id){
  const result=await page.evaluate(id=>{
    const t=__g.IA.find(a=>a.id===id);
    if(!t)throw new Error('missing interaction '+id);
    const walk=skiffTest.visit(id);
    if(walk.error)return walk;
    return {selected:skiffTest.face(id)};
  },id);
  assert.deepEqual(result,{selected:id},'Could not walk to '+id+': '+JSON.stringify(result));
}
async function act(page,touch=false){
  if(touch)await page.locator('#tAct:visible').tap();
  else await page.keyboard.press('KeyE');
}
async function change(page,key,measure,threshold){
  const before=await state(page);
  await page.keyboard.down(key);
  try{
    await page.waitForFunction(({before,measure,threshold})=>{
      const f=__g.WORLD.active.carriers.carrier;
      const travel=Math.hypot(f.position.x-before.x,f.position.z-before.z);
      const turn=Math.abs(Math.atan2(Math.sin(f.rotation.y-before.yaw),Math.cos(f.rotation.y-before.yaw)));
      return (measure==='move'?travel:turn)>threshold;
    },{before,measure,threshold},{timeout:45000});
  }finally{await page.keyboard.up(key);}
  return {before,after:await state(page)};
}
// Row stern-first toward the independently visible south bank. The stern draws
// up before the shoreline at z≈-29 and can then leave on its own oar.
async function shallowWater(page){
  await page.keyboard.down('KeyS');
  try{
    await page.waitForFunction(()=>__g.WORLD.transport.label.includes('浅岸'),null,{timeout:60000});
    const start=await state(page);
    assert(start.z< -20&&start.z> -28,'The stern stopped away from the shallow bank: '+JSON.stringify(start));
    await page.waitForTimeout(1100);
    const end=await state(page);
    assert(distance(start,end)<.10,'The hull crossed the shallows while rowing astern');
    await shot(page,'舢板-浅岸止航');
  }finally{await page.keyboard.up('KeyS');}
}
async function seating(page){
  const geometry=await page.evaluate(()=>{
    const {WORLD,avatar,camera}=__g,T=window.__SHANSI_THREE,frame=WORLD.active.carriers.carrier;
    frame.updateWorldMatrix(true,true);avatar.g.updateWorldMatrix(true,true);camera.updateWorldMatrix(true,false);
    const hip=frame.worldToLocal(avatar.motion.legs[0].hip.getWorldPosition(new T.Vector3()));
    const head=frame.worldToLocal(avatar.head.getWorldPosition(new T.Vector3()));
    const forward=camera.getWorldDirection(new T.Vector3());forward.y=0;forward.normalize();
    const hullDirection=new T.Vector3(0,0,1).applyQuaternion(frame.getWorldQuaternion(new T.Quaternion()));
    const seat=frame.getObjectByName('舷缘、座板与货位');
    if(!seat)throw new Error('Missing boat benches in the loaded mesh');
    const v=frame.localToWorld(new T.Vector3(0,2,hip.z));
    const hit=new T.Raycaster(v,new T.Vector3(0,-1,0),0,4).intersectObject(seat,true)[0];
    const board=hit?frame.worldToLocal(hit.point.clone()).y:null;
    return {board,hip:hip.y,head:head.y,visible:avatar.g.visible,alignment:forward.dot(hullDirection)};
  });
  assert(geometry.visible&&geometry.board!==null,'Passenger is not on a rendered seat: '+JSON.stringify(geometry));
  assert(geometry.hip>geometry.board-.02&&geometry.hip<geometry.board+.40,'Hip is not seated: '+JSON.stringify(geometry));
  assert(geometry.head>geometry.board+.45,'Head is below the gunwale');
  assert(geometry.alignment>.50,'Initial helm camera looks away from the bow: '+JSON.stringify(geometry));
}
async function pilotTo(page,destination,berth=false){
  const held=new Set();
  async function controls(wanted){
    for(const k of [...held])if(!wanted.includes(k)){await page.keyboard.up(k);held.delete(k);}
    for(const k of wanted)if(!held.has(k)){await page.keyboard.down(k);held.add(k);}
  }
  const deadline=Date.now()+75000;
  try{
    let last;
    while(Date.now()<deadline){
      last=await state(page);
      assert.equal(last.travel,'skiff');
      if(distance(last,destination)<(berth?2:1.35)&&(!berth||last.action))return;
      const heading=Math.atan2(destination.x-last.x,destination.z-last.z);
      const delta=angleDiff(heading,last.yaw);
      const wanted=[];
      if(Math.abs(delta)<.64)wanted.push('KeyW');
      if(Math.abs(delta)>.12)wanted.push(delta>0?'KeyA':'KeyD');
      await controls(wanted);
      await page.waitForTimeout(65);
    }
    throw new Error('Failed to enter the destination berth: '+JSON.stringify({destination,last}));
  }finally{await controls([]);}
}
async function setup(context,route,language='zh'){
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  if(screenshotDir)await page.clock.setSystemTime(new Date('2026-11-22T12:00:00+08:00'));
  const url=new URL(base);url.searchParams.set('lang',language);if(route)url.searchParams.set('route',route);
  await page.route(url.href,async intercepted=>{
    const result=await intercepted.fetch(),html=await result.text();
    const inspect='window.skiffTest={looking:()=>curIA?.id,visit:'+visit.toString()+',face(id){const t=IA.find(a=>a.id===id),d=t.p.clone().sub(P.pos);P.view="first";P.yaw=Math.atan2(-d.x,-d.z);P.pitch=Math.atan2(t.p.y-P.camY-P.eye,Math.hypot(d.x,d.z));updCamera(.05);findIA();return curIA?.id;}};';
    await intercepted.fulfill({response:result,body:html.replace('window.__g={',inspect+'window.__g={')});
  });
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('[data-entry=free]:enabled').waitFor({timeout:120000});
  return {page,errors};
}
async function desktop(browser){
  const context=await browser.newContext({viewport:{width:1080,height:720},locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  try{
    const {page,errors}=await setup(context);
    await page.locator('#entryRoute').selectOption('skiff');
    await enter(page);await ready(page);
    assert.equal((await state(page)).mode,'walk');
    await waitForBoarding(page);
    await shot(page,'双溪渡-掌舵上船');
    await act(page);await expectHelm(page);
    await page.waitForFunction(()=>__g.avatar.sit>.9&&__g.avatar.g.visible);
    await seating(page);
    const reverse=await change(page,'ArrowDown','move',3);
    assert(reverse.after.z<reverse.before.z-2.8,'Down arrow did not row astern');
    await shallowWater(page);
    const forward=await change(page,'ArrowUp','move',32);
    const dx=forward.after.x-forward.before.x,dz=forward.after.z-forward.before.z;
    assert(dx*Math.sin(forward.before.yaw)+dz*Math.cos(forward.before.yaw)>3,'Forward input did not advance the bow');
    await change(page,'ArrowUp','move',8);
    const turn=await change(page,'KeyD','turn',.25);
    assert(angleDiff(turn.after.yaw,turn.before.yaw)<-.20,'Right must turn the bow to starboard');
    const counter=await change(page,'ArrowLeft','turn',.3);
    assert(angleDiff(counter.after.yaw,counter.before.yaw)>.25,'Left arrow must turn to port');
    await shot(page,'舢板-水上掌舵');
    assert.equal((await state(page)).action,null,'A distant bank must not be available');
    await act(page);await expectHelm(page);
    const right=await change(page,'ArrowRight','turn',.18);
    assert(angleDiff(right.after.yaw,right.before.yaw)<-.14,'Right arrow must turn to starboard');
    const water=await state(page);
    await page.reload({waitUntil:'domcontentloaded'});
    await enter(page,'resume');await ready(page);await expectHelm(page);
    const restored=await state(page);
    assert(distance(restored,water)<1.1&&Math.abs(angleDiff(restored.yaw,water.yaw))<.15,'Water save restored a different boat pose');
    const far={x:40.35,z:18};
    await pilotTo(page,{x:35,z:10});await pilotTo(page,{x:40,z:11});
    await pilotTo(page,far,true);await shot(page,'舢板-芦汀栈台靠泊');
    await act(page);
    await page.waitForFunction(()=>__g.P.mode==='walk'&&__g.WORLD.journey.carrierDocks.sanjiang===1);
    assert.equal(await page.evaluate(()=>__g.WORLD.journey.skiffVoyage??null),null);
    const landed=await page.evaluate(()=>({x:__g.P.pos.x,z:__g.P.pos.z}));
    await page.reload({waitUntil:'domcontentloaded'});await enter(page,'resume');await ready(page);
    const resumedLand=await page.evaluate(()=>({x:__g.P.pos.x,z:__g.P.pos.z}));
    assert(distance(landed,resumedLand)<1.2,'The far landing was lost on reload: '+JSON.stringify({landed,resumedLand}));
    assert.equal((await state(page)).dock,1);
    assert.equal((await state(page)).mode,'walk');
    await approach(page,'sanjiang:board:1');await act(page);
    await page.waitForFunction(()=>__g.P.mode==='ride'&&__g.WORLD.transport.travelMode==='boat');
    const ferry=await state(page);
    await page.waitForFunction(({x,z})=>{
      const p=__g.WORLD.active.carriers.carrier.position;return Math.hypot(p.x-x,p.z-z)>1.2;
    },ferry);
    await act(page);await page.waitForFunction(()=>__g.P.mode==='walk'&&__g.WORLD.journey.carrierDocks.sanjiang===0);
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
}
async function mobile(browser,language){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai'});
  try{
    const {page,errors}=await setup(context,'skiff',language),client=await context.newCDPSession(page);
    assert.equal(await page.locator('#entryRoute').inputValue(),'skiff');
    assert.match(await page.locator('[data-entry=free] strong').innerText(),language==='en'?/Twin Streams/:/双溪渡/);
    await enter(page);await ready(page);await waitForBoarding(page);await act(page,true);await expectHelm(page);
    await page.waitForFunction(expected=>document.querySelector('#tAct').textContent.includes(expected),language==='en'?'Moor':'靠泊');
    const origin={x:82,y:540};
    async function stroke(x,y,until,before,capture=false){
      const touch=(type,coords)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:coords?[{...coords,id:41}]:[]});
      await touch('touchStart',origin);await touch('touchMove',{x:origin.x+x,y:origin.y+y});
      try{
        await page.waitForFunction(until,before,{timeout:20000});
        if(capture){
          assert(await page.locator('#stick').isVisible(),'Touch joystick must be visible while steering');
          await shot(page,'手机舢板-摇杆掌舵-'+language);
        }
      }
      finally{await touch('touchEnd');}
    }
    const start=await state(page);
    await stroke(0,-65,({x,z})=>{
      const p=__g.WORLD.active.carriers.carrier.position;return Math.hypot(p.x-x,p.z-z)>3.3;
    },start);
    if(screenshotDir)await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#banner')).opacity)<.03);
    const steering=await state(page);
    await stroke(65,0,({yaw})=>{
      const a=__g.WORLD.active.carriers.carrier.rotation.y-yaw;return Math.atan2(Math.sin(a),Math.cos(a))<-.32;
    },steering,true);
    const guide=await page.locator('#walkStep').innerText();
    assert.match(guide,language==='en'?/[a-z]/i:/[\u4e00-\u9fff]/);
    if(language==='en')assert.doesNotMatch(guide,/[\u4e00-\u9fff]/);
    assert.equal((await state(page)).action,null);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#entryRoute').selectOption('skiff');await enter(page);await ready(page);
    const reset=await state(page);
    assert.equal(reset.mode,'walk');assert(distance(start,reset)<.4,'Explicit departure did not return to the home berth');
    await waitForBoarding(page);await act(page,true);await expectHelm(page);
    await act(page,true);await page.waitForFunction(()=>__g.P.mode==='walk');
    assert.deepEqual(errors,[]);
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{await desktop(browser);await mobile(browser,'zh');await mobile(browser,'en');console.log('Passed: helm entry, seated view, real keyboard/touch steering, water save, docking and scheduled ferry.');}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
