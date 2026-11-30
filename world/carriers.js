import {createSkiffHelm} from './skiff-helm.js';
import {SKIFF_MOORINGS} from './skiff-water.js';
import {airSurvey} from './survey-kite.js';
// Local transport follows the same streets and water as the walking player.
import {resourcesOf,releaseRegion} from './resources.js';
import {enhanceRoadPropModel} from './character-polish.js';

async function roadModel(T, key) {
  globalThis.__SHANSI_THREE = T;
  const {GLTFLoader} = await import('../vendor/GLTFLoader.js');
  const {scene} = await new GLTFLoader().loadAsync(new URL('../models/road/'+key+'.glb', import.meta.url).href);
  scene.traverse(mesh => { if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true; });
  enhanceRoadPropModel(T, scene, key);
  return scene;
}

const routes = {
  town: {
    key:'coach', name:'青篷驿车', stops:['南门','平川驿站'], speed:4.1, seat:[0,.60,.81],
    boardingYaw:[-1.95,-1.95],
    exits:[[3.1,.05,37],[-12.7,.06,-24.7]],
    paths:[
      // Keep the coach on the east side of the south gate. The central lane
      // remains a continuous pedestrian route while the carriage still
      // leaves a visible boarding berth at the gate.
      [[2.6,37],[2.6,23],[2.6,-14],[1.3,-21],[.4,-24.8],[-3.4,-26.5],[-8,-26.8],[-13,-26.8]],
      [[-13,-26.8],[-15,-26.5],[-15.5,-24.2],[-13,-23.4],[-9,-24.1],[-4,-24.1],[-1.4,-21],[-1.4,-14],[-1.4,27],[-1.4,38.7],[-.6,40.4],[1,40.2],[2.6,37]]
    ]
  },
  escort: {
    key:'freight', name:'赈茶货车', stops:['装车坪','南门交货处'], speed:2.6, seat:[0,.75,.75],
    // Look from the open side of the loading yard and of the narrow gate on the return.
    boardingYaw:[-1.95,1.95],
    exits:[[-9.8,.04,11.8],[-1.3,.04,24.5]],
    paths:[
      [[-10,10],[-6,10],[-2.4,10.5],[-.3,13.3],[.45,19],[.45,24.5]],
      [[.45,24.5],[.4,26.2],[-1.1,27],[-2.2,25.5],[-1.5,22],[-1.3,17],[-2.8,13.7],[-7.4,12.7],[-11,12.8],[-12,11.4],[-11.5,10.3],[-10,10]]
    ]
  },
  sanjiang: {
    key:'skiff', name:'雁回摆渡舢板', stops:['候渡棚','芦汀栈台'], speed:2.5, seat:[0,-.24,-.42],
    exits:[[22.8,.02,-.2],[42.8,.02,18]],
    paths:[
      [[25.4,-.2],[25.4,4],[28,9],[34,13],[39.8,14],[40.8,18]],
      [[40.8,18],[40.7,21.5],[37,23],[31,19],[27,12],[27,3.5],[28,-3],[26,-5],[25.4,-3],[25.4,-.2]]
    ]
  },
  whale: {
    key:'barge', name:'海门货帆', stops:['船行木栈','外港货台'], speed:3, seat:[0,-.24,-2.44],
    exits:[[22.7,.02,4],[53,.02,27]],
    paths:[
      [[25.8,4],[25.8,9],[29,15],[35,19],[44,21],[50.5,22.5],[50.5,27]],
      [[50.5,27],[50,33],[45,36],[34,29],[31,17],[31,8],[31,-1],[27,-4],[25.8,-1],[25.8,4]]
    ]
  }
};
// During the river case the west barricade is physical. Follow the embankments to
// the east stone bridge; both routes terminate at the same carriage berths.
const eastCrossing=[[1.5,12],[1.5,6],[3.1,2],[8,.5],[18,.5],[28,.5],[35,.4],[38.8,-.5],[40,-3.5],[40,-10.5],[39.4,-13.8],[37,-15.8],[29,-16],[20,-16],[12,-16],[5,-16.2],[1.7,-18.2],[1.3,-21]];
const detourPaths=[
  [[2.6,37],[2.6,23],...eastCrossing,...routes.town.paths[0].slice(4)],
  [...routes.town.paths[1].slice(0,7),...eastCrossing.slice().reverse().slice(1),[-1.2,17],...routes.town.paths[1].slice(8)]
];
const racks = {
  escort:[['sabre',-7,5],['shield',-8.8,5]],
  huashan:[['sword',4.6,45]],
  fivephoenix:[['staff',-6,.1]],
};
const gearNames = {staff:'齐眉棍', sword:'练习木剑', sabre:'镖局鞘刀', shield:'编藤盾'};
const horseKinds = {vajra:['pack',9,.26,12], persia:['riding',9,0,-4]};

function animateRig(T, model) {
  const wheels=[], legs=[], oars=[];
  model.traverse(node => {
    const part=node.userData.part;
    if (part==='左轮'||part==='右轮') wheels.push(node);
    if (part==='艄橹') oars.push(node);
    if (!node.isMesh) return;
    let owner=node;
    while(owner && !owner.userData.part) owner=owner.parent;
    if (!['马体与四肢','鬃尾、眼与蹄'].includes(owner?.userData.part)) return;
    const g=node.geometry,p=g.attributes.position;
    if (!g.morphAttributes.position) {
      // The two diagonal pairs flex in opposition. The falloff leaves the barrel and tail rigid.
      const targets=Array.from({length:3},()=>new Float32Array(p.count*3));
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        if(z<-.92||Math.abs(x)<.115)continue;
        const bend=Math.max(0,Math.min(1,(1.34-y)/1.12));
        const pair=(x>0)===(z>0);
        targets[0][i*3+2]=(pair?1:-1)*.31*bend*bend;
        targets[pair?1:2][i*3+1]=.125*bend*bend;
      }
      g.morphTargetsRelative=true;
      g.morphAttributes.position=targets.map(values=>new T.Float32BufferAttribute(values,3));
    }
    node.updateMorphTargets();legs.push(node);
  });
  const pin=new T.Vector3(.42,.46,-2.19),rotated=new T.Vector3();
  let stride=0;
  return (distance,time,stroke) => {
    stride+=distance*4;
    for(const wheel of wheels)wheel.rotation.x+=distance/wheel.position.y;
    const step=distance?Math.sin(stride):0,lift=distance?Math.cos(stride):0;
    for(const leg of legs)leg.morphTargetInfluences.splice(0,3,step,Math.max(lift,0),Math.max(-lift,0));
    for(const oar of oars){
      oar.rotation.y=stroke ? .15*Math.sin(stroke.phase)*stroke.power : distance?.15*Math.sin(time*2.4):0;
      if(stroke)oar.position.copy(pin).sub(rotated.copy(pin).applyQuaternion(oar.quaternion));
      else oar.position.set(0,0,0);
    }
  };
}

// Each region owns the load and GPU objects it attaches, including delayed arrivals.
function slot(T, root,key,position,yaw=0) {
  const frame=new T.Group();frame.name='road:'+key;frame.position.fromArray(position);frame.rotation.y=yaw;
  root.add(frame);
  let ready=false,retry=0,loading=false,rig,pending;
  Object.defineProperty(frame,'ready',{configurable:true,get:()=>ready});
  function load(){
    loading=true;
    pending=roadModel(T,key).then(model=>{
      if (!frame.parent) {releaseRegion(model,{retained:()=>new Set()});return;}
      frame.add(model);rig=animateRig(T,model);ready=true;return true;
    }).catch(error=>{retry=performance.now()+10000;console.warn('Unable to load road model '+key,error);return false;})
      .finally(()=>{loading=false;});
  }
  load();
  return {frame,get ready(){return ready;},whenReady(){if(!ready&&!loading)load();return pending;},tick(distance,time,stroke){
    if(!ready&&!loading&&performance.now()>retry)load();
    rig?.(distance,time,stroke);
  }};
}

function ferryLanding(b, x,z,freight){
  b.at(x,0,z);
  for(let i=0;i<13;i++) b.B(2.7,.12,.32,0,-.12,i*.33-2,b.M.wood,false);
  b.col(2.7,.15,4.4,0,-.15,0);
  for(const dx of [-1,1]) for(const dz of [-1.8,1.8])b.C(.13,.17,2.25,dx,-2.15,dz,b.M.woodDark,false);
  b.C(.13,.16,.76,1,.02,1.8,b.M.woodDark,false);
  // A working landing gives the far end of the crossing a destination.
  b.B(3.8,.15,3.1,2.9,-.15,.4,b.M.wood);
  if(freight){
    b.crate(x+3.6,0,z+.8,.85);b.crate(x+3.1,0,z-.3,.64);
    b.sacks(x+2.2,0,z+.6,2,false);
  }else{
    for(const xx of [1.75,4.05])for(const zz of [-.8,1.7]){
      b.at(x,0,z);b.C(.07,.09,2.36,xx,0,zz,b.M.woodDark,false);
    }
    b.at(x+2.9,0,z+.43);b.roof(3.4,3.5,.65,.27,0,2.36,0);
    b.at(x,0,z);b.B(1.7,.14,.52,2.9,.39,1.3,b.M.wood);
    for(const dx of [2.25,3.55])b.B(.14,.39,.44,dx,0,1.3,b.M.woodDark);
  }
}
// The front-right post carries a hanging lamp clear of the wheels, driver and shafts.
// Its source is sampled by the existing six-light pool, including while the cart is parked.
function cartLantern(T,frame){
  const fixture=new T.Object3D();fixture.name='carriage:lantern';frame.add(fixture);
  const centre=new T.Vector3(1.025,1.60,1.02);
  const fittings=new T.MeshStandardMaterial({color:0x584030,metalness:.38,roughness:.62});
  const paper=new T.MeshStandardMaterial({color:0xf3ce99,roughness:.83,emissive:0xffb965,emissiveIntensity:0});
  // Rail-mounted upright, forward bracket, hanging staple and the framed lamp panels.
  const bars=[
    [.61,1.46,.70,.06,.83,.06],[.61,1.85,.86,.06,.055,.37],
    [.82,1.85,1.02,.47,.055,.055],[centre.x,1.79,centre.z,.028,.12,.028],
    [centre.x,1.745,centre.z,.26,.042,.24],[centre.x,1.455,centre.z,.235,.04,.215]
  ];
  for(const dx of [-.102,.102])for(const dz of [-.092,.092])
    bars.push([centre.x+dx,centre.y,centre.z+dz,.017,.27,.017]);
  const hardware=new T.InstancedMesh(new T.BoxGeometry(1,1,1),fittings,bars.length),matrix=new T.Matrix4();
  bars.forEach(([x,y,z,w,h,d],i)=>hardware.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z)));
  hardware.castShadow=true;hardware.receiveShadow=true;fixture.add(hardware);
  const shade=new T.Mesh(new T.BoxGeometry(.203,.262,.184),paper);shade.position.copy(centre);fixture.add(shade);
  const source={position:new T.Vector3(),color:new T.Color(0xffc07c),distance:8,decay:1.75,intensity:0};
  function sync(night){
    const dim=T.MathUtils.smoothstep(night,.2,2.2);
    paper.emissiveIntensity=dim*2.3;
    source.intensity=dim*19;
    source.position.copy(centre).applyQuaternion(frame.quaternion).add(frame.position);
  }
  return {source,sync};
}
function waterTrail(T,key){
  const vertices=[],indices=[],length=key==='barge'?5:3,stern=key==='barge'?-4.1:-2.3;
  for(const sign of [-1,1]){
    for(let i=0;i<=18;i++){
      const t=i/18,width=(.04+.07*Math.sin(Math.PI*t))*Math.sin(Math.PI*t);
      const x=sign*(.25+1.3*t+.18*Math.sin(t*Math.PI)),z=stern-length*t;
      vertices.push(x-width,.016,z,x+width,.016,z);
      const n=vertices.length/3-2;
      if(i)indices.push(n-2,n,n-1,n-1,n,n+1);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);
  const foam=new T.Mesh(g,new T.MeshBasicMaterial({color:0xcadac9,transparent:true,opacity:.36,side:T.DoubleSide,depthWrite:false}));
  foam.name='river:wake';foam.visible=false;return foam;
}

function skiffFloor(T,frame,material){
  // A narrow inner sole follows the real hull taper.  It sits just above the
  // waterline and hides the water from the passenger's footwell without
  // changing the hull collision envelope.
  const shape=new T.Shape();
  shape.moveTo(-.06,2.05);
  shape.lineTo(-.28,1.58);shape.lineTo(-.46,.72);shape.lineTo(-.53,0);
  shape.lineTo(-.46,-.72);shape.lineTo(-.28,-1.58);shape.lineTo(-.06,-2.05);
  shape.lineTo(.06,-2.05);
  shape.lineTo(.28,-1.58);shape.lineTo(.46,-.72);shape.lineTo(.53,0);
  shape.lineTo(.46,.72);shape.lineTo(.28,1.58);shape.lineTo(.06,2.05);
  const sole=new T.Mesh(new T.ShapeGeometry(shape),material);
  sole.geometry.rotateX(-Math.PI/2);
  sole.position.y=.075;
  sole.name='skiff:inner-sole';sole.receiveShadow=true;sole.castShadow=true;
  frame.add(sole);
}
function streetHeight(z){
  const edge=Math.abs(z+7);
  return .045+.42*Math.max(0,Math.min(1,(5.3-edge)/2.4));
}

export function createTransport(h){
  const {THREE:T,P,journey}=h;
  let ride=null,mount=null,kite=null,pilot=null,gearActor=null,held=null,equipping=null,nextEquipTry=0,gearAction=0;
  if(!journey.carrierDocks||typeof journey.carrierDocks!=='object'||Array.isArray(journey.carrierDocks))journey.carrierDocks={};
  if(!Object.hasOwn(gearNames,journey.gear))journey.gear=null;
  function attachGear(){
    const f=h.avatar();
    if(performance.now()<nextEquipTry)return;
    if(f===gearActor&&((held&&held.userData.key===journey.gear)||equipping===journey.gear))return;
    if(held){releaseRegion(held,{retained:()=>new Set()});held=null;}
    gearActor=f;equipping=journey.gear;
    if(!f||!journey.gear)return;
    const key=journey.gear;
    roadModel(T,key).then(model=>{
      if(key!==journey.gear||f!==gearActor||held){releaseRegion(model,{retained:()=>new Set()});return;}
      const item=model.children[0].children.find(c=>!['陈列架','木托'].includes(c.userData.part));
      if(!item){releaseRegion(model,{retained:()=>new Set()});return;}
      item.removeFromParent();const group=new T.Group();group.add(item);
      releaseRegion(model,{retained:()=>resourcesOf(item)});
      if(key==='staff'){
        // The exhibition presents three staves; use one clean travel staff in the sling.
        releaseRegion(item,{retained:()=>new Set()});
        const shaft=new T.Mesh(new T.CylinderGeometry(.023,.03,1.65,12),new T.MeshStandardMaterial({color:0x996840}));
        group.add(shaft);shaft.castShadow=true;
      }else{
        const bounds=new T.Box3().setFromObject(item);item.position.sub(bounds.getCenter(new T.Vector3()));
      }
      group.position.set(key==='sabre'?-.23:0,key==='sabre'?-.02:.18,-.21);
      group.rotation.z=key==='shield'?0:key==='staff'?-.21:1.05;
      if(key==='shield'){group.scale.setScalar(.82);group.rotation.y=Math.PI;}
      group.userData.key=key;group.name='carried:'+key;f.upper.add(group);held=group;
    }).catch(error=>{if(key===journey.gear&&f===gearActor)equipping=null;nextEquipTry=performance.now()+10000;console.warn('Unable to equip '+key,error);});
  }
  function useGear(){
    if(!journey.gear||P.mode!=='walk'||!h.avatar())return false;
    gearAction=1.25;
    h.sound('take');
    h.message('展示'+gearNames[journey.gear]+' · 按 G 或触屏动作键');
    return true;
  }
  function poseGear(f){
    if(f!==h.avatar()||!gearAction||P.mode!=='walk')return;
    const arc=Math.sin(Math.PI*(1-gearAction/1.25));
    if(journey.gear==='shield'){
      f.armL.rotation.x-=.55*arc;f.armL.rotation.z-=.22*arc;f.elbL.rotation.x-=.35*arc;
    }else{
      f.armR.rotation.x-=.76*arc;f.armR.rotation.z-=.13*arc;f.elbR.rotation.x-=.42*arc;
      f.upper.rotation.y+=.12*arc;
    }
  }
  function region(b,root,id,on){
    const config=routes[id],slots=[],obstacles=[];
    let time=0,carrier,curves,wake,lantern,helm,dock=journey.carrierDocks[id]===1?1:0,progress=0;
    let trafficState={active:false,kind:'',position:[0,0,0],yaw:0,progress:0,key:''};
    let horse=null,bridle=null,mountedDistance=0,trafficDistance=0;
    if(id==='roads'){
      kite=airSurvey(T,root,on,h);
      horse=slot(T,root,'riding',[2,.035,17],Math.PI);slots.push(horse);
      obstacles.push([horse.frame,.41,-1.08,1.25]);
      bridle=new T.Vector3(2.7,1.3,17.7);
      on('roads:saddle',bridle,3.4,()=>mount?null:'上马走驿道',()=>{
        if(!horse.ready){h.message('驿马正在备鞍，请稍候。');return;}
        if(P.mode!=='walk'||mount)return;
        h.reset();const frame=horse.frame;P.pos.copy(frame.position);P.camY=P.pos.y;P.vel.set(0,0,0);
        mount={horse,bridle,view:P.view};P.view='third';P.avYaw=frame.rotation.y;
        P.yaw=frame.rotation.y+Math.PI;P.pitch=-.21;
        h.sound('board');
        h.boardingBeat?.({kind:'boarding',x:frame.position.x,y:frame.position.y+1.2,z:frame.position.z,duration:.72,message:'登乘 · 驿马接上山间驿道',doneMessage:'已上马 · 按平时的方向行进，快跑可催马'});
        if(!h.boardingBeat)h.message('已上马 · 按平时的方向行进，快跑可催马');
      });
    }
    const boat=config&&['barge','skiff'].includes(config.key);
    if(config){
      const toCurves=paths=>paths.map(path=>new T.CatmullRomCurve3(path.map(([x,z])=>new T.Vector3(x,0,z))));
      const normal=toCurves(config.paths),detour=id==='town'?toCurves(detourPaths):null;
      curves=normal;
      carrier=slot(T,root,config.key,[0,0,0]);slots.push(carrier);
      if(config.key==='skiff')skiffFloor(T,carrier.frame,b.M.woodDark);
      if(!boat){
        obstacles.push([carrier.frame,.82,-1.12,.94],[carrier.frame,.42,1.55,3.95]);
        lantern=cartLantern(T,carrier.frame);
      }
      put(0);
      if(boat){ferryLanding(b,config.exits[1][0]+.2,config.exits[1][2],config.key==='barge');wake=waterTrail(T,config.key);carrier.frame.add(wake);}
      if(config.key==='skiff'){
        helm=createSkiffHelm({T,b,h,carrier,config,on,getDock:()=>dock,pilot:value=>{pilot=value;},
          moor(i,yaw){dock=i;progress=0;journey.carrierDocks[id]=i;journey.skiffMooringYaw=yaw;
            carrier.frame.position.set(SKIFF_MOORINGS[i].x,-.70,SKIFF_MOORINGS[i].z);carrier.frame.rotation.set(0,yaw,0,'YXZ');}});
        if(Number.isFinite(journey.skiffMooringYaw)){
          carrier.frame.position.set(SKIFF_MOORINGS[dock].x,-.70,SKIFF_MOORINGS[dock].z);
          carrier.frame.rotation.y=journey.skiffMooringYaw===Math.PI?Math.PI:0;
        }
      }
      const board=config.exits.map(p=>new T.Vector3(...p).add(new T.Vector3(0,1,0)));
      for(let i=0;i<2;i++)on(id+':board:'+i,board[i],3,()=>dock===i?'乘'+config.name+'去'+config.stops[1-i]:null,()=>{
        if(!carrier.ready){h.message('车船正在备好，请稍候。');return;}
        if(P.mode!=='walk'||ride)return;
        if(helm){delete journey.skiffVoyage;delete journey.skiffMooringYaw;put(0);h.save();}
        const diverted=detour&&h.bridgeClosed();curves=diverted?detour:normal;
        const before={view:P.view,eye:P.eye};h.reset();
        ride={finish,config,kind:boat?'boat':'carriage',destination:config.stops[1-dock],get remaining(){return curves[dock].getLength()-progress;}};
        progress=0;P.mode='ride';P.view='third';P.onG=true;P.vel.set(0,0,0);P.eye=1.22;
        // A front-quarter view shows the team, shafts and cart together on boarding.
        P.yaw=carrier.frame.rotation.y+Math.PI+(config.boardingYaw?.[dock]??.58);
        P.pitch=boat ? -.24 : -.26;
        ride.before=before;put(0,true);h.sound('board');const boardMessage='已登'+config.name+' · '+(diverted?'西桥封闭，改走东石桥 · ':'')+'前往'+config.stops[1-dock];h.boardingBeat?.({kind:'boarding',x:carrier.frame.position.x,y:carrier.frame.position.y+1.1,z:carrier.frame.position.z,duration:.72,message:'登乘 · '+config.name+'接上路线',doneMessage:boardMessage});if(!h.boardingBeat)h.message(boardMessage);
      });
    }
    const mounts=horseKinds[id];
    if(mounts){
      const [key,x,y,z]=mounts;
      const animal=slot(T,root,key,[x,y,z],-.42);slots.push(animal);obstacles.push([animal.frame,.41,-1.09,1.28]);
      on(id+':mount',new T.Vector3(x+.4,y+1.3,z+.75),2.65,key==='pack'?'检查驮包':'查看驿马',()=>h.message(key==='pack'?'两侧驮包已上鞍，背上捆着挡雨的卷毡。':'这匹驿马配着鞍桥和双镫，等着下一次换驿。'));
    }
    for(const [key,x,z] of racks[id]||[]){
      slots.push(slot(T,root,key,[x,.05,z]));
      on(id+':gear:'+key,new T.Vector3(x,.95,z),2.8,()=>(journey.gear===key?'归还':'佩带')+gearNames[key],()=>{
        journey.gear=journey.gear===key?null:key;h.save();attachGear();h.message(journey.gear?'已佩带'+gearNames[key]+' · 第三人称可查看':'已将'+gearNames[key]+'放回架上');
      });
    }
    function put(u,passenger=false){
      const curve=curves[dock],p=curve.getPointAt(u),t=curve.getTangentAt(u);
      const frame=carrier.frame;
      frame.position.set(p.x,boat?-.70:id==='town'?streetHeight(p.z):.055,p.z);
      const prev=frame.rotation.y;frame.rotation.y=Math.atan2(t.x,t.z);
      if(boat)frame.rotation.z=.012*Math.sin(time*.8);
      if(passenger){
        P.yaw+=Math.atan2(Math.sin(frame.rotation.y-prev),Math.cos(frame.rotation.y-prev));
        P.avYaw=frame.rotation.y;P.pos.fromArray(config.seat).applyQuaternion(frame.quaternion).add(frame.position);P.camY=P.pos.y;
      }
    }
    function finish(){
      if(ride?.finish!==finish)return;
      put(1,true);const before=ride.before;ride=null;dock=1-dock;journey.carrierDocks[id]=dock;progress=0;put(0);
      P.pos.fromArray(config.exits[dock]);P.camY=P.pos.y;P.eye=before.eye;P.view=before.view;P.mode='walk';P.vel.set(0,0,0);P.onG=true;
      h.reset();h.arrive();h.sound('arrive');h.message('已到'+config.stops[dock]+' · 可从这里搭回程');
    }
    const slotRef=carrier||horse,primary=slotRef?.frame;
    return {carrier:primary,lamp:lantern?.source,landingSeeds:boat?[config.exits[1]]:[],resumeSkiff:helm?.resume,traffic:()=>({...trafficState,position:[...trafficState.position]}),ready:()=>slotRef?.ready===true,whenReady:()=>slotRef?.whenReady?.()||Promise.resolve(null),blocks(x,y,z){
      if(mount||ride)return false;
      return obstacles.some(([f,halfWidth,back,front])=>{
        if(y>f.position.y+1.8||y<f.position.y-1.7)return false;
        const dx=x-f.position.x,dz=z-f.position.z,s=Math.sin(f.rotation.y),c=Math.cos(f.rotation.y);
        const across=dx*c-dz*s,along=dx*s+dz*c;
        return Math.abs(across)<halfWidth+.23&&along>back-.20&&along<front+.20;
      });
    },tick(dt){
      time+=dt;gearAction=Math.max(0,gearAction-dt);if(id==='roads')kite?.tick(dt);
      let distance=0;
      if(helm?.active)distance=helm.tick(dt);
      else if(ride?.finish===finish){
        const length=curves[dock].getLength();
        const ramp=Math.min(1,Math.sqrt(Math.min(progress,length-progress)/3+.04));
        distance=Math.min(length-progress,dt*config.speed*ramp);
        progress+=distance;put(progress/length,true);if(progress>=length-.001)finish();
      }else if(boat)carrier.frame.rotation.z=.012*Math.sin(time*.8);
      if(mount&&mount.horse===horse){
        const frame=horse.frame,dx=P.pos.x-frame.position.x,dz=P.pos.z-frame.position.z;
        mountedDistance=Math.min(Math.hypot(dx,dz),dt*22);
        if(mountedDistance>.002)frame.rotation.y+=Math.atan2(Math.sin(Math.atan2(dx,dz)-frame.rotation.y),Math.cos(Math.atan2(dx,dz)-frame.rotation.y))*Math.min(1,dt*15);
        frame.position.copy(P.pos);P.avYaw=frame.rotation.y;
        bridle.set(P.pos.x+.55,P.pos.y+1.3,P.pos.z);
      }else mountedDistance=0;
      lantern?.sync(h.lamp());
      if(wake){wake.visible=helm?.active?helm.wake:distance>.001;wake.material.opacity=.3+.07*Math.sin(time*2);}
      const trafficActive=!!(ride?.finish===finish||helm?.active||mount);
      if(!trafficActive)trafficDistance=0;
      else trafficDistance+=Math.max(0,distance||mountedDistance||0);
      if(ride?.finish===finish||helm?.active){
        const p=carrier.frame.position;
        const kind=ride?.kind==='carriage'?'carriage':config?.key||'boat';
        const segment=Math.floor(trafficDistance/5);
        const key=kind==='carriage'?`${id}:${dock}:${segment}`:`${id}:${kind}:${dock}:${segment}`;
        trafficState={active:true,kind,position:[p.x,p.y,p.z],yaw:carrier.frame.rotation.y,progress:trafficDistance,key};
      }else if(mount){
        const p=horse.frame.position,segment=Math.floor(trafficDistance/5);
        trafficState={active:true,kind:'horse',position:[p.x,p.y,p.z],yaw:horse.frame.rotation.y,progress:trafficDistance,key:`${id}:horse:${segment}`};
      }else trafficState={active:false,kind:'',position:[0,0,0],yaw:0,progress:0,key:''};
      for(const s of slots)s.tick(s===carrier?distance:s===horse?mountedDistance:0,time,s===carrier?helm?.stroke:null);
    }};
  }
  function dismount(move=true){
    if(!mount)return;
    const old=mount;mount=null;P.view=old.view;
    if(move){
      const f=old.horse.frame;
      const sides=[1,-1];
      for(const side of sides){
        const x=f.position.x+Math.cos(f.rotation.y)*.96*side,z=f.position.z-Math.sin(f.rotation.y)*.96*side;
        if(h.canStand(x,P.pos.y,z)){P.pos.x=x;P.pos.z=z;break;}
      }
      P.vel.set(0,0,0);h.reset();h.arrive();h.message('已下马 · 驿马会留在此处');
    }
  }
  return {region,attachGear,useGear,poseGear,dismount,dockSkiff:()=>pilot?.dock(),checkpointSkiff:()=>pilot?.checkpoint(),poseSkiff:f=>pilot?.pose(f),get gearReady(){return !!journey.gear&&P.mode==='walk';},get gearActive(){return gearAction>0;},get skiffAction(){return pilot?.action||'';},land:()=>kite?.land(),get flying(){return !!kite?.active;},get mounted(){return !!mount;},skip:()=>ride?.finish(),
    get travelMode(){return pilot?'skiff':ride?.kind||(kite?.active?'flight':mount?'horse':'walk');},
    get label(){return pilot?pilot.label:kite?.active?kite.label:ride?ride.config.name+' · 去'+ride.destination+' · 余 '+Math.ceil(ride.remaining)+' 米':mount?'骑行驿道 · 快跑可催马':'';}};

}
