// Verify the three transport choices through the real town UI and task guide.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {visit}=require('./walk.cjs');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const results=[];
  for(const route of [['ferry',1,28,'东渡船账回条可查','ferry-secured',[35.1,-.85]],['detour',2,24,'北门旧道路牌抄本可查','marker-repaired',[0,-31]],['negotiated',3,26,'赈茶议价印可查','ledger-covered',[35.1,-.85]]]){
   const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route(url,async request=>{
    const response=await request.fetch(),html=await response.text();
    const inspect=`window.riverTest={visit:${visit.toString()},
      face(id){const t=IA.find(a=>a.id===id),v=t.p.clone().sub(P.pos);P.view='first';P.yaw=Math.atan2(-v.x,-v.z);
        P.pitch=Math.atan2(t.p.y-P.camY-P.eye,Math.hypot(v.x,v.z));updCamera(.05);findIA();return curIA?.id;}};`;
    await request.fulfill({response,body:html.replace('window.__g={',inspect+'window.__g={')});
   });
   await page.goto(url);
   await page.evaluate(()=>localStorage.clear());
   await page.reload();
   await page.locator('[data-entry=free]:enabled').click({timeout:120000});
   await page.waitForFunction(()=>__g.GS.state==='play');
   await page.waitForFunction(()=>__g.WORLD.id==='town'&&(!__g.WORLD.travelStatus||!__g.WORLD.travelStatus().busy),{timeout:120000});
   await page.waitForTimeout(3500);
   const talk=async key=>{
    const id='river:'+key,walk=await page.evaluate(id=>riverTest.visit(id),id);
    assert.ok(!walk.error,JSON.stringify(walk));
    assert.equal(await page.evaluate(id=>riverTest.face(id),id),id);
    await page.keyboard.press('KeyE');
    await page.locator('#card').waitFor({state:'visible'});
   };
   const pick=n=>page.keyboard.press('Digit'+n);
   await talk('shen');await pick(1);await pick(1);await page.waitForFunction(()=>__g.directorKind===null,{timeout:3000});await page.keyboard.press('KeyE');
   await talk('ferry');await pick(route[1]);
   const incidentBefore=await page.evaluate(()=>__g.directorRuns);
   await pick(1);
   await page.waitForFunction(before=>__g.directorRuns>before,incidentBefore,{timeout:3000});
   assert.equal(await page.evaluate(()=>__g.lastDirectorKind),'incident');
   await page.waitForFunction(f=>Math.hypot(__g.camera.position.x-f[0],__g.camera.position.z-f[1])<8,route[5],{timeout:1000});
   const incidentCamera=await page.evaluate(()=>[__g.camera.position.x,__g.camera.position.z]);
   assert.ok(Math.hypot(incidentCamera[0]-route[5][0],incidentCamera[1]-route[5][1])<8,JSON.stringify({incidentCamera,focus:route[5]}));
   await page.waitForFunction(()=>__g.directorKind===null,{timeout:4000});
   await page.keyboard.press('KeyE');
   await talk('clerk');
   const directorBefore=await page.evaluate(()=>__g.directorRuns);
   await pick(1);
   await page.waitForFunction(before=>__g.directorRuns>before,directorBefore,{timeout:3000});
   assert.equal(await page.evaluate(()=>__g.lastDirectorKind),'settlement');
   await page.waitForFunction(()=>__g.directorKind===null,{timeout:4000});
   await page.keyboard.press('KeyE');
   // Reload after the route-specific settlement. The next evidence must come
   // from the persisted journey, not the live page object.
   await page.reload();
   await page.locator('[data-entry=resume]:enabled').click({timeout:120000});
   await page.waitForFunction(()=>__g.GS.state==='play');
   await page.waitForFunction(()=>__g.WORLD.id==='town'&&(!__g.WORLD.travelStatus||!__g.WORLD.travelStatus().busy),{timeout:120000});
   await page.waitForTimeout(250);
   await talk('ferry');await pick(1);await page.keyboard.press('KeyE');
   await talk('archive');await page.keyboard.press('KeyE');
   await talk('shen');await pick(2);await page.keyboard.press('KeyE');
   await talk('hearing');await pick(1);await pick(1);await page.keyboard.press('KeyE');
   await talk('shen');await page.keyboard.press('KeyE');
   // The hearing's route decision leaves a physical, route-specific follow-up
   // at the south market. Completing it changes the saved purse and disables
   // the interaction after reload, proving a player-visible consequence.
   await talk('aftercare');
   await page.waitForFunction(()=>__g.scene.getObjectByName('river-aftermath-marker')?.visible===true,{timeout:3000});
   const aftermath=await page.evaluate(()=>({state:__g.WORLD.journey.riverCase.aftercare,balance:__g.WORLD.journey.purse.balance,label:__g.IA.find(a=>a.id==='river:aftercare')?.label(),marker:!!__g.scene.getObjectByName('river-aftermath-marker')?.visible,goodsVisible:!!__g.scene.getObjectByName('river-route-goods')?.visible,goodsChildren:Object.fromEntries([...(__g.scene.getObjectByName('river-route-goods')?.children||[])].map(q=>[q.name,q.visible])),goodsLabel:__g.IA.find(a=>a.id==='river:route-goods')?.label()}));
   assert.equal(aftermath.state,'done');
   assert.equal(aftermath.balance,route[0]==='negotiated'?41:39);
   assert.equal(aftermath.label,null);
   assert.equal(aftermath.marker,true);
   assert.equal(aftermath.goodsVisible,true,JSON.stringify(aftermath));
   assert.equal(aftermath.goodsChildren['river-route-goods:'+route[0]],true,JSON.stringify(aftermath));
   assert.match(aftermath.goodsLabel,/查看/);
   await page.keyboard.press('KeyE');
   const snapshot=await page.evaluate(()=>({route:__g.WORLD.journey.riverCase.route,receipt:__g.WORLD.journey.riverCase.receipt,routeEvent:__g.WORLD.journey.riverCase.routeEvent,day:__g.WORLD.journey.riverCase.day,returned:__g.WORLD.journey.riverCase.returned,routeReview:__g.WORLD.journey.riverCase.routeReview,npcMemory:__g.WORLD.journey.npcMemory?.riverRoute,guide:__g.WORLD.caseGuide(),journal:__g.WORLD.journey.riverCase}));
   assert.equal(snapshot.route,route[0]);
   assert.equal(snapshot.receipt,route[2]);
   assert.equal(snapshot.routeEvent,route[4]);
   assert.equal(snapshot.day,2);
   assert.equal(snapshot.returned,true);
   assert.equal(snapshot.routeReview,true);
   assert.deepEqual(snapshot.npcMemory,{route:route[0],receipt:route[2],event:route[4],end:'rotate',reviewed:true});
   const npcWalk=await page.evaluate(id=>riverTest.visit(id),'npc:抄书人');
   assert.ok(!npcWalk.error,JSON.stringify(npcWalk));
   assert.equal(await page.evaluate(id=>riverTest.face(id),'npc:抄书人'),'npc:抄书人');
   await page.keyboard.press('KeyE');await page.locator('#card').waitFor({state:'visible'});
   assert.match(await page.locator('#card').innerText(),new RegExp(route[3]));
   await page.keyboard.press('KeyE');
   // The route memory must travel with the saved journey into another region,
   // where a fixed NPC can surface a different consequence.
   const porterWalk=await page.evaluate(id=>riverTest.visit(id),'npc:押镖师傅');
   assert.ok(!porterWalk.error,JSON.stringify(porterWalk));
   assert.equal(await page.evaluate(id=>riverTest.face(id),'npc:押镖师傅'),'npc:押镖师傅');
   await page.keyboard.press('KeyE');await page.locator('#card').waitFor({state:'visible'});
   const porterText=await page.locator('#card').innerText();
   assert.match(porterText,new RegExp(route[0]==='ferry'?'东渡签收':route[0]==='detour'?'北门旧道':'空舱借渡'));
   await page.keyboard.press('KeyE');
   assert.equal(await page.evaluate(()=>__g.WORLD.go('beggar')),true);
   await page.waitForFunction(()=>__g.WORLD.id==='beggar'&&__g.P.mode==='walk',{timeout:120000});
   const crossRegion=await page.evaluate(id=>riverTest.visit(id),'npc:摆渡客');
   assert.ok(!crossRegion.error,JSON.stringify(crossRegion));
   assert.equal(await page.evaluate(id=>riverTest.face(id),'npc:摆渡客'),'npc:摆渡客');
   await page.keyboard.press('KeyE');await page.locator('#card').waitFor({state:'visible'});
   const crossText=await page.locator('#card').innerText();
   assert.match(crossText,new RegExp(route[0]==='ferry'?'旧船灯':route[0]==='detour'?'路牌拓片':'空舱牌'));
   await page.keyboard.press('KeyE');
   // The same route result now reaches a roaming escort NPC on the trunk road.
   assert.equal(await page.evaluate(()=>__g.WORLD.go('roads')),true);
   await page.waitForFunction(()=>__g.WORLD.id==='roads'&&__g.IA.some(a=>a.id==='npc:候镖人'),{timeout:120000});
   const roadWalk=await page.evaluate(id=>riverTest.visit(id),'npc:候镖人');
   assert.ok(!roadWalk.error,JSON.stringify(roadWalk));
   assert.equal(await page.evaluate(id=>riverTest.face(id),'npc:候镖人'),'npc:候镖人');
   await page.keyboard.press('KeyE');await page.locator('#card').waitFor({state:'visible'});
   const roadText=await page.locator('#card').innerText();
   assert.match(roadText,new RegExp(route[0]==='ferry'?'东渡水尺':route[0]==='detour'?'北门旧道':'空舱借渡'));
   await page.keyboard.press('KeyE');
   // The same saved route memory must reach a regional waystop resident,
   // proving the network is not limited to the trunk road.
   assert.equal(await page.evaluate(()=>__g.WORLD.go('sanjiang')),true);
   await page.waitForFunction(()=>__g.WORLD.id==='sanjiang'&&__g.IA.some(a=>a.id==='npc:理缆水手'),{timeout:120000});
   const berthWalk=await page.evaluate(id=>riverTest.visit(id),'npc:理缆水手');
   assert.ok(!berthWalk.error,JSON.stringify(berthWalk));
   assert.equal(await page.evaluate(id=>riverTest.face(id),'npc:理缆水手'),'npc:理缆水手');
   await page.keyboard.press('KeyE');await page.locator('#card').waitFor({state:'visible'});
   const berthText=await page.locator('#card').innerText();
   assert.match(berthText,new RegExp(route[0]==='ferry'?'东渡水尺':route[0]==='detour'?'北门旧道':'空舱'));
   assert.match(berthText,/眼下货架：/);
   await page.keyboard.press('KeyE');
   assert.equal(snapshot.guide,null);
   assert.deepEqual(errors,[]);
   results.push(snapshot);
   await page.close();
  }
  console.log('Passed: all three transport routes, next-day hearing, route-specific receipts and route reviews.',JSON.stringify(results));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
