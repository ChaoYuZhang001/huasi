const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');

const game = (process.env.GAME_URL || 'http://127.0.0.1:8000').replace(/\/$/,'')+'/';

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    await page.route(game,async route => {
      const response = await route.fetch();
      const html = (await response.text()).replace('window.__g={',
        'window.carrierTest={keys,updPlayer,updCamera,findIA,looking:()=>curIA?.id};window.__g={');
      await route.fulfill({response,body:html});
    });
    await page.goto(game,{waitUntil:'commit'});
    await page.locator('[data-entry="free"]:enabled').waitFor({timeout:120000});
    await page.locator('#entryRoute').selectOption('town');
    await page.locator('[data-entry="free"]').click();
    // The town arrival director owns the camera for three seconds. Wait for
    // normal player control before placing the test pose and resolving IA.
    await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});

    async function act(id) {
      if(await page.locator('#card').isVisible()){
        await page.mouse.click(6,6);
        await page.locator('#card').waitFor({state:'hidden'}).catch(()=>{});
      }
      const seen = await page.evaluate(id => {
        const {P,IA}=__g,interaction=IA.find(a=>a.id===id),{x,y,z}=interaction.p;
        P.pos.set(x,y-1,z+1.55);P.camY=P.pos.y;P.yaw=Math.atan2(-(x-P.pos.x),-(z-P.pos.z));
        // Aim at the interaction's actual eye height.  This keeps the
        // contract independent of the berth's local elevation and avoids a
        // false negative when a return berth sits on a sloped landing.
        P.pitch=Math.atan2(y-(P.pos.y+(P.eye||1.65)),Math.hypot(x-P.pos.x,z-P.pos.z));P.view='first';
        carrierTest.updCamera(.1);__g.camera.updateMatrixWorld();carrierTest.findIA();return carrierTest.looking();
      },id);
      if(seen!==id){
        const debug=await page.evaluate(()=>({mode:__g.P.mode,world:__g.WORLD.id,director:__g.directorKind,card:document.querySelector('#card')?.style.display,title:document.querySelector('#cTitle')?.textContent,pos:__g.P.pos.toArray(),yaw:__g.P.yaw,pitch:__g.P.pitch,camera:__g.camera.position.toArray(),dir:(()=>{const v=new __SHANSI_THREE.Vector3();__g.camera.getWorldDirection(v);return v.toArray();})(),active:__g.IA.filter(a=>/^town:board:[01]$/.test(a.id||'')).map(a=>({id:a.id,label:a.label?.(),p:a.p?.toArray?.()}))}));
        throw new Error(`interaction ${id} not visible: ${JSON.stringify({seen,debug})}`);
      }
      await page.keyboard.press('e');
    }
    async function expectBoardingBeat() {
      await page.waitForFunction(()=>__g.directorKind==='boarding',{timeout:3000});
      // The director and HUD update on adjacent animation phases.  Depending
      // on when the assertion samples, the transition line may already have
      // handed off to the authored completion line (已上马/已登车/已解缆),
      // while the boarding director is still active.
      assert.match(await page.locator('#msg').innerText(),/登乘|已上马|已登|已解缆|接上/);
      await page.waitForFunction(()=>__g.directorKind===null,{timeout:4000});
    }
    async function visit(region,key) {
      if(await page.evaluate(()=>__g.WORLD.id)!==region)assert(await page.evaluate(id=>__g.WORLD.go(id),region));
      // A prior route may still be finishing its short boarding handoff while
      // the streamed region becomes visible.  Let the director release the
      // camera before resolving the next berth.
      await page.waitForFunction(()=>__g.directorKind===null,{timeout:5000});
      await page.waitForFunction(key=>__g.WORLD.active.root.getObjectByName('road:'+key)?.children.some(c=>c.isGroup),key);
      // The rendered carrier is streamed separately from the region shell.
      // Gear-rack checks do not need a vehicle; boarding checks do.
      if(['coach','freight','skiff','barge','riding'].includes(key))
        await page.waitForFunction(()=>__g.WORLD.active.carriers?.ready?.()===true,{timeout:120000});
    }
    async function reachDock() {
      const points=await page.evaluate(()=>{
        const xs=[];
        for(let i=0;i<1600&&__g.P.mode==='ride';i++){
          __g.WORLD.active.carriers.tick(.05);
          if(Math.abs(__g.P.pos.z+6.6)<1)xs.push(__g.P.pos.x);
        }
        return xs;
      });
      assert.equal(await page.evaluate(()=>__g.P.mode),'walk');
      return points;
    }

    async function checkCarriageView() {
      for(const viewport of [{width:390,height:844},{width:900,height:540}]){
        await page.setViewportSize(viewport);
        const landmarks=await page.evaluate(()=>{
          const {camera,WORLD}=__g,frame=WORLD.active.carriers.carrier;
          for(let i=0;i<30;i++)carrierTest.updCamera(.05);
          camera.updateMatrixWorld();
          // Project the muzzle and tailboard from the live vehicle into the player's view.
          const project=(x,y,z)=>{
            const p=frame.localToWorld(new __SHANSI_THREE.Vector3(x,y,z)).project(camera);
            return {x:p.x,y:p.y};
          };
          return [project(0,1.9,3.9),project(0,1,-1.2)];
        });
        for(const p of landmarks)assert(Math.abs(p.x)<1&&Math.abs(p.y)<1,'Team outside the viewport');
        assert(Math.abs(landmarks[0].x-landmarks[1].x)>.45,'Horse hidden behind the cart');
      }
    }

    for(const [region,key] of [['town','coach'],['escort','freight'],['sanjiang','skiff'],['whale','barge']]) {
      await visit(region,key);
      await act(region+':board:0');
      await expectBoardingBeat();
      assert.equal(await page.evaluate(()=>__g.P.mode),'ride');
      const land=key==='coach'||key==='freight';
      const guide=land?'马车路线':'航线';
      await page.waitForFunction(guide=>document.querySelector('#travelGuideTitle').textContent===guide,guide);
      if(land)await checkCarriageView();
      const progress=await page.evaluate(()=>{
        const {carriers}=__g.WORLD.active,frame=carriers.carrier,start=frame.position.clone();
        for(let i=0;i<70;i++)carriers.tick(.04);
        let wheels=0,legs=0,traces=0;frame.traverse(n=>{
          if(n.userData.part==='左轮'&&Math.abs(n.rotation.x)>.01)wheels++;
          if(n.morphTargetInfluences?.some(v=>Math.abs(v)>.01))legs++;
          if(n.userData.part==='两侧挽索')traces++;
        });
        return {wheels,legs,traces,distance:frame.position.distanceTo(start)};
      });
      assert(progress.distance>2);
      if(['coach','freight'].includes(key))assert(progress.legs&&progress.wheels&&progress.traces);
      await page.keyboard.press('e');
      assert.equal(await page.evaluate(()=>__g.P.mode),'walk');
      await act(region+':board:1');
      await expectBoardingBeat();
      if(land){
        await page.evaluate(()=>{for(let i=0;i<30;i++)__g.WORLD.active.carriers.tick(.05);});
        await checkCarriageView();
      }
      await reachDock();
    }

    // Every rack item is a real carried model, not just a menu label.
    for(const [region,key] of [['escort','sabre'],['escort','shield'],['huashan','sword'],['fivephoenix','staff']]){
      await visit(region,key);await act(region+':gear:'+key);
      await page.waitForFunction(key=>__g.avatar.upper.getObjectByName('carried:'+key),key);
      await page.keyboard.press('KeyG');
      await page.waitForFunction(()=>__g.WORLD.transport.gearActive);
      await act(region+':gear:'+key);
      await page.waitForFunction(key=>!__g.avatar.upper.getObjectByName('carried:'+key),key);
    }

    await visit('roads','riding');await act('roads:saddle');await expectBoardingBeat();
    assert(await page.evaluate(()=>__g.WORLD.transport.mounted));
    const walked=await page.evaluate(()=>{
      const {P,WORLD}=__g,start=P.pos.clone();P.yaw=0;carrierTest.keys.KeyW=true;
      for(let i=0;i<25;i++){carrierTest.updPlayer(.04);WORLD.active.carriers.tick(.04);}
      carrierTest.keys.KeyW=false;return P.pos.distanceTo(start);
    });
    assert(walked>4);await page.keyboard.press('e');
    assert(!(await page.evaluate(()=>__g.WORLD.transport.mounted)));

    await act('roads:launch-kite');assert.equal(await page.evaluate(()=>__g.P.mode),'flight');
    const flight=await page.evaluate(()=>{
      const {P,WORLD}=__g,keys=carrierTest.keys,tick=n=>{for(let i=0;i<n;i++)WORLD.active.carriers.tick(.05);};
      keys.KeyW=true;tick(120);keys.KeyW=false;const high=P.pos.y,initial=P.avYaw;
      keys.KeyA=true;tick(16);keys.KeyA=false;const turn=P.avYaw-initial;
      keys.KeyS=true;tick(80);keys.KeyS=false;return {high,turn,low:P.pos.y};
    });
    assert(flight.high>30&&flight.low<flight.high&&Math.abs(flight.turn)>.2);
    await page.keyboard.press('e');
    await page.evaluate(()=>{for(let i=0;i<700&&__g.P.mode==='flight';i++)__g.WORLD.active.carriers.tick(.05);});
    assert.equal(await page.evaluate(()=>__g.P.mode),'walk');

    await visit('town','coach');
    await page.evaluate(()=>Object.assign(__g.WORLD.journey.riverCase,{opened:true,order:'carrying'}));
    for(let i=0;i<2;i++){
      const board=await page.evaluate(()=>__g.IA.find(a=>/^town:board:[01]$/.test(a.id||'')&&a.label())?.id);
      assert.match(board||'',/^town:board:[01]$/);
      await act(board);await expectBoardingBeat();const crossing=await reachDock();
      assert(crossing.length>0&&crossing.every(x=>Math.abs(x-40)<1.5),'Closed west bridge must divert the coach to the east bridge');
    }
    assert.deepEqual(errors,[]);
    console.log('Passed carriage teams, ferry berths, equipment, riding, flight and bridge diversions');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
