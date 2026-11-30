// Set GAME_URL to the running game. Optional WALK_SHOTS saves eye-level views.
// Each case starts at its road junction, walks the ridge, and crosses its school gate in both directions.
const {chromium}=require('playwright-core');
const fs=require('node:fs');
const dest=process.env.WALK_SHOTS;if(dest)fs.mkdirSync(dest,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome'});try{
const page=await b.newPage({locale:'zh-CN',viewport:{width:1100,height:670}});
const errors=[];page.on('pageerror',e=>{console.log('PAGE ERROR',e.message);errors.push(e.message)});
page.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader Error'))errors.push(m.text().slice(0,240))});
await page.addInitScript(()=>localStorage.setItem('huashan-temple-v1',JSON.stringify({mp:0,tod:1,todAt:Date.now(),view:'first'})));
const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
await page.route(url,async route=>{const response=await route.fetch(),s=await response.text();
await route.fulfill({response,body:s.replace('window.__g={',`window.trailTest={
 walk(x,z){keys.KeyW=true;let stuck=0,last=1e9;try{for(let i=0;i<5000;i++){const d=Math.hypot(P.pos.x-x,P.pos.z-z);if(d<.23)return P.pos.toArray();if(d<last-.02){last=d;stuck=0;}else if(++stuck>40)throw Error('stuck '+P.pos.toArray()+' towards '+[x,z]);P.yaw=Math.atan2(P.pos.x-x,P.pos.z-z);updPlayer(.033);WORLD.walkRoad();}}finally{keys.KeyW=false;for(let k=0;k<8;k++)updPlayer(.033)}},
 cross(sign,id){keys.KeyW=true;P.yaw=sign===1?Math.PI:0;try{for(let i=0;i<250;i++){updPlayer(.033);WORLD.walkRoad();if(WORLD.id===id)return P.pos.toArray();}throw Error('gate crossing failed '+id+' at '+P.pos.toArray());}finally{keys.KeyW=false;}},
 aim(t){P.view='first';P.yaw=Math.atan2(P.pos.x-t[0],P.pos.z-t[2]);P.pitch=Math.atan2(t[1]-P.pos.y-1.65,Math.hypot(P.pos.x-t[0],P.pos.z-t[2]));updCamera(.033);},floor:groundAt};window.__g={`)});});
await page.goto(url,{waitUntil:'commit'});await page.locator('[data-entry="free"]:enabled').click({timeout:120000});await page.waitForFunction(()=>__g.GS.state==='play');
await page.waitForTimeout(3500); // let the first-entry director release movement
console.log('entered town');await page.keyboard.press('KeyH');
await page.evaluate(()=>__g.WORLD.go('roads'));await page.waitForFunction(()=>__g.WORLD.id==='roads'&&__g.P.mode==='walk');console.log('entered road');
const ids=(process.argv[2]||'temple,huashan,wudang,emei,kongtong,ming,kunlun').split(',');
for(const id of ids){
 const r=await page.evaluate(async id=>{
  const {station}=await import('./world/highroad.js'),{ridgePath}=await import('./world/mountain-pass.js');
  const {P,WORLD}=__g,s=station(id);
  P.pos.set(s.x,0,0);P.vel.set(0,0,0);P.onG=true;P.camY=0;
  trailTest.walk(s.x,-18);
  const points=[];for(let k=1;k<=20;k++){const p=ridgePath(id,k/20);if(k===20){p.x-=Math.sign(p.x)*1.2;}
  points.push(trailTest.walk(s.x+p.x,p.z));}
  const ia=__g.IA.find(i=>i.id==='roads:summit:'+id);if(!ia||ia.p.distanceTo(P.pos)>3.0)throw Error('summit stone absent or out of reach');
  const walkingHeight=P.pos.y;const T=__SHANSI_THREE;const land=WORLD.active.root.getObjectByName('驿道山岭与河谷');land.updateWorldMatrix(true,false);const ray=new T.Raycaster(new T.Vector3(P.pos.x,80,P.pos.z),new T.Vector3(0,-1,0));const rendered=ray.intersectObject(land,false)[0].point.y;if(Math.abs(rendered-walkingHeight)>.015)throw Error('walking mismatch '+rendered+' '+walkingHeight);
  trailTest.aim([s.x,Math.max(5,walkingHeight+1),-80]);
  return {id,actualAt:P.pos.toArray(),walkOrigin:points[0],verticalFootError:Math.abs(walkingHeight-rendered),steps:points.length,interaction:ia.label()};
 },id);console.log(JSON.stringify(r));
 if(dest&&['temple','huashan','kunlun','wudang'].includes(id)){
 await page.waitForTimeout(1000);await page.screenshot({path:dest+'/'+id+'-summit.jpg',quality:90});
 }
 const seam=await page.evaluate(async id=>{const {station}=await import('./world/highroad.js'),s=station(id),{P}=__g;P.pos.set(s.x,0,0);P.vel.set(0,0,0);P.onG=true;P.camY=0;trailTest.walk(s.x,-47.3);const entered=trailTest.cross(-1,id),returned=trailTest.cross(1,'roads');return {id,entered,returned};},id);
 console.log('gate',JSON.stringify(seam));
}
await page.evaluate(async()=>{const {P}=__g;P.pos.set(0,0,0);P.camY=0;P.vel.set(0,0,0);P.onG=true;
 trailTest.walk(0,27);trailTest.aim([-9,-1,15]);});
if(dest){await page.waitForTimeout(700);await page.screenshot({path:dest+'/foothill-bridge.jpg',quality:90});}
if(errors.length)throw Error(errors.join('\n'));console.log('Bridged river. No JS or shader error.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
