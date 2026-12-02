import {createTransport} from './carriers.js';
import {buildValleyBasin} from './valley-basin.js';
import {elevation,mountRange,SUMMITS} from './mountain-pass.js';
import {openLedger,travelTrade} from './trade.js';
import {carvingGallery} from './carvings.js';
import {campusPost} from './campus-post.js';
import {STATIONS,SOUTH_STOPS,ALL_STOPS,TOWN,ROAD_END,TOWN_END,origin,station,nearestStation,walkingHint,addApproachCollision,buildHighroad,directions} from './highroad.js';
import {buildWudang} from './wudang.js';
import {buildEmei} from './emei.js';
import {buildHuashan} from './huashan.js';
import {buildKunlun} from './kunlun.js';
import {buildKongtong} from './kongtong.js';
import {buildMing} from './ming.js';
import {buildBeggar} from './beggar.js';
import {buildEscort} from './escort.js';
import {createRegions} from './regions.js';
import {createPractice} from './practice.js';
import {resourcesOf,releaseRegion} from './resources.js';
import {createAtlas} from './atlas.js';
import {PLACES} from './atlas-data.js';
import {createQin} from './qin.js';
import {installGateWalk} from './gate-walk.js';
import {buildTown} from './town.js';
import {openRiverCase,riverObjective,riverProgress,riverStations} from './river-case.js';
import {createNpcSchedule,advanceNpcSchedule,npcScheduleSnapshot,npcNetworkMemory,npcCombatMemory,syncNpcRelationships,npcRelationshipMemory} from './npc-schedule.js';
import {createCombatController} from './combat.js';
import {createNpcReactionStore,crowdReactionFor} from './npc-reactions.js';
import {createRouteAudio} from './route-audio.js';
import {socialSceneAudioCue} from './social-audio.js';
import {createAmbientEventClock,AMBIENT_FOCI} from './ambient-events.js';
import {ambientAftermathSpec} from './ambient-aftermath.js';
import {createTrafficProximity} from './traffic-proximity.js';
import {createPlayerProximity} from './player-proximity.js';
import {createNpcSocialScenes} from './npc-social-scenes.js';
import {travelVeilFor} from './travel-veil.js';

import {waystopBuilders} from './waystops.js';
import {preloadOpenWorldAsset, createOpenWorldBuilder, nearestOpenWorldPlace} from './openworld.js';

const builders={...waystopBuilders,town:buildTown,roads:buildHighroad,wudang:buildWudang,emei:buildEmei,huashan:buildHuashan,kunlun:buildKunlun,kongtong:buildKongtong,ming:buildMing,beggar:buildBeggar,escort:buildEscort};

export function installWorld(h) {
  const {THREE,scene,P,GS,WORLD,collections,builders:b}=h;
  const {cols,cushions,IA,npcs,pois}=collections;
  // The title enters the open world before the legacy Shaolin detail room is
  // needed. Keep that room's authored meshes detached until the player asks
  // to enter the nearby detail scene, so the default title path does not
  // synchronously activate the old region:temple graph.
  const deferTempleDetail=GS.state==='menu';
  const deferredTempleRoot=deferTempleDetail?new THREE.Group():null;
  let templeDetailReady=!deferTempleDetail;
  const root=new THREE.Group();root.name='region:temple';
  for(const child of [...scene.children])if(!h.shared(child))(deferredTempleRoot||root).add(child);
  scene.add(root);WORLD.templeRoot=root;
  const ensureTempleRoot=()=>{
    if(templeDetailReady)return;
    if(deferredTempleRoot)for(const child of [...deferredTempleRoot.children])root.add(child);
    mountRange(THREE,root,'temple',b.M.cliff,[],cols);
    installGateWalk(h,root);
    root.visible=true;templeDetailReady=true;
    h.updateCollisionCount?.();
  };
  if(!deferTempleDetail)mountRange(THREE,root,'temple',b.M.cliff,[],cols);
  else root.visible=false;
  const basin=buildValleyBasin(THREE,STATIONS,origin,b.M.cliff);
  scene.add(basin);WORLD.valleyTerrain=basin;
  const alignBasin=id=>{
    const open=id==='openworld';
    basin.visible=!open;
    if(open){
      for(const rid of regions.ids){
        const reg=regions.get(rid);
        if(reg?.root)reg.root.visible=(rid==='openworld');
      }
    }else{const [x,z]=origin(id);basin.position.set(-x,-elevation(id),-z);}
    h.syncOpenWorld?.(open);
  };
  // A fixed light count keeps materials on the same shader program across gates.
  // Only sources in the player's active room contribute to this small light pool.
  const lamps=Array.from({length:6},()=>{const l=new THREE.PointLight(0xffffff,0,18,1.8);scene.add(l);return l;});
  function sources(group){const list=[];group.traverse(o=>{if(o.isPointLight){list.push(o);o.visible=false;}});return list;}
  const templeLights=sources(root);
  let selected=[],lightRegion=null,lightTime=0;
  function updateLights(region,dt){
    const list=region.id==='temple'?templeLights:region.sources;
    lightTime-=dt;
    if(region!==lightRegion||lightTime<=0){
      selected=(list||[]).filter(l=>l.intensity>.001&&l.position.distanceToSquared(P.pos)<(l.distance+8)**2)
       .sort((a,b)=>a.position.distanceToSquared(P.pos)-b.position.distanceToSquared(P.pos)).slice(0,lamps.length);
      lightRegion=region;lightTime=.1;
    }
    lamps.forEach((l,i)=>{const source=selected[i];l.intensity=source?.intensity||0;if(source){l.position.copy(source.position);l.color.copy(source.color);l.distance=source.distance;l.decay=source.decay;}});
  }
  const journey=h.savedJourney&&typeof h.savedJourney==='object'?h.savedJourney:{};
  journey.learned=journey.learned&&typeof journey.learned==='object'?journey.learned:{};
  const earlierWorkshopVisit=journey.learned['ming-five-flags'];
  if(earlierWorkshopVisit){
    const current=journey.learned['ming-workshops'];
    if(Number.isSafeInteger(earlierWorkshopVisit.times)&&earlierWorkshopVisit.times>0&&
       (!Number.isSafeInteger(current?.times)||current.times<earlierWorkshopVisit.times)){
      journey.learned['ming-workshops']=earlierWorkshopVisit;
    }
    delete journey.learned['ming-five-flags'];
  }
  journey.visited=Array.isArray(journey.visited)?journey.visited.filter(x=>typeof x==='string'):[];
  journey.places=journey.places&&typeof journey.places==='object'?journey.places:{};
  journey.states=journey.states&&typeof journey.states==='object'?journey.states:{};
  journey.npcSchedules=journey.npcSchedules&&typeof journey.npcSchedules==='object'?journey.npcSchedules:{};
  journey.worldEvents=journey.worldEvents&&typeof journey.worldEvents==='object'?journey.worldEvents:{};
  journey.worldConsequences=journey.worldConsequences&&typeof journey.worldConsequences==='object'?journey.worldConsequences:{};
  journey.entryObjective=journey.entryObjective&&typeof journey.entryObjective==='object'?journey.entryObjective:null;
  journey.npcRelationships=journey.npcRelationships&&typeof journey.npcRelationships==='object'?journey.npcRelationships:{};
  const validPose=(value,id)=>value&&Array.isArray(value.p)&&value.p.length===3&&value.p.every(Number.isFinite)&&
    (id==='openworld'
      ? Math.abs(value.p[0])<1050&&Math.abs(value.p[2])<590&&value.p[1]>=-6&&value.p[1]<240
      : Math.abs(value.p[0])<(id==='roads'?814:87)&&value.p[2]>-146&&value.p[2]<72&&value.p[1]>=(id==='roads'?-3:-.5)&&value.p[1]<30)&&Number.isFinite(value.yaw)
      ?{p:[...value.p],yaw:value.yaw,pitch:Number.isFinite(value.pitch)?value.pitch:0}:null;
  const capture=()=>({arrays:Object.fromEntries(Object.entries(collections).map(([k,v])=>[k,v.slice()])),nav:h.captureNav()});
  const restore=data=>{for(const [key,list] of Object.entries(data.arrays)){const target=collections[key];target.length=0;for(const item of list)target.push(item);}h.restoreNav(data.nav);};
  const pose=()=>({p:P.pos.toArray(),yaw:P.yaw,pitch:P.pitch});
  const rememberState=region=>{if(region?.snapshot)journey.states[region.id]=region.snapshot();};
  const refreshGuide=()=>{if(WORLD.active?.guideText)h.guide(WORLD.active.guideText());};
  const save=()=>h.saveJourney(journey);
  syncNpcRelationships(journey,save);
  journey.summits=Array.isArray(journey.summits)?[...new Set(journey.summits.filter(id=>Object.hasOwn(SUMMITS,id)))]:[];
  function survey(id){
    if(!journey.summits.includes(id)){journey.summits.push(id);save();h.sound('take');}
    return '山志已收录 '+journey.summits.length+' / '+Object.keys(SUMMITS).length+' 岭';
  }
  const ledger=openLedger(journey,save);
  const riverMessage=text=>{
    h.message(text);
    if(typeof h.settlementBeat==='function'&&String(text).startsWith('赈茶已签收')){
      const clerk=riverStations.clerk;
      h.settlementBeat({x:clerk.x,y:1.25,z:clerk.z,duration:1.2,message:'交货结算 · 阿简验封'});
    }
  };
  const riverCase=openRiverCase(journey,ledger,save,h.card,h.sound,h.dawn,h.evening,riverMessage,h.settlementBeat,h.taskHandoff);
  const routeAudio=createRouteAudio((name,meta)=>{
    if(typeof h.routeSound==='function')h.routeSound(name,meta);
    else h.sound(name);
  });
  const trafficProximity=createTrafficProximity();
  const playerProximity=createPlayerProximity();
  const npcSocialScenes=createNpcSocialScenes();
  const npcReactions=createNpcReactionStore(journey.npcReactions,state=>{
    journey.npcReactions={...state};
    h.saveJourney(journey);
  });
  const ambientEvents=createAmbientEventClock({
    initial:journey.worldEvents,
    emit:event=>{npcReactions.setEvent(event);h.message(event.message);h.sound(event.sound);},
    save:state=>{journey.worldEvents={...state};h.saveJourney(journey);}
  });
  const trade=travelTrade({ledger,save,card:h.card,message:h.message,places:PLACES,
    current:()=>WORLD.id,go:id=>regions.go(id),visit:id=>journey.visited.includes(id),sit:h.sit});
  WORLD.caseGuide=()=>{
    if(WORLD.id!=='town'||riverCase.state.returned)return null;
    const [id,action]=riverObjective(riverCase.state),target=riverStations[id];
    const dx=target.x-P.pos.x,dz=target.z-P.pos.z;
    const bearing=Math.atan2(dx,-dz);
    const octant=(Math.round((bearing+P.yaw)/(Math.PI/4))%8+8)%8;
    return {action,metres:Math.round(Math.hypot(dx,dz)),direction:['↑','↗','→','↘','↓','↙','←','↖'][octant],day:riverCase.state.day};
  };
  WORLD.entryGuide=()=>{
    const objective=journey.entryObjective;
    if(!objective||objective.done||WORLD.id!==objective.regionId)return null;
    const target=IA.find(item=>item.id===objective.targetId||String(objective.targetId||'').endsWith(':')&&item.id.startsWith(objective.targetId)&&item.label?.());
    if(!target)return null;
    const dx=target.p.x-P.pos.x,dz=target.p.z-P.pos.z,bearing=Math.atan2(dx,-dz);
    const relative=Math.atan2(Math.sin(bearing-P.yaw),Math.cos(bearing-P.yaw));
    const octant=(Math.round(relative/(Math.PI/4))+8)%8;
    return {title:objective.title,action:objective.action,targetId:target.id,metres:Math.round(Math.hypot(dx,dz)),direction:['↑','↗','→','↘','↓','↙','←','↖'][octant]};
  };
  WORLD.caseProgress=()=>riverProgress(riverCase.state);
  WORLD.ambientEvent=()=>ambientEvents.state;
  WORLD.ambientConsequences=()=>journey.worldConsequences;
  WORLD.npcRelationships=()=>journey.npcRelationships;
  WORLD.openPurse=()=>{if(GS.state==='play'&&P.mode==='walk'&&!h.modal())trade.openPurse();};
  const learn=key=>{journey.learned[key]={at:Date.now(),times:(journey.learned[key]?.times||0)+1};rememberState(WORLD.active);refreshGuide();const amount=ledger.earn(key==='fist-match'?'切磋':'完成课业',key==='fist-match'?8:4,key==='fist-match'?14:9);h.receipt(amount);};
  const practice=createPractice({THREE,avatar:h.avatar,canStart:()=>GS.state==='play'&&P.mode==='walk'&&!h.modal(),begin:h.beginPractice,end:h.endPractice,learn,message:h.message,sound:h.sound});
  WORLD.practice=practice;
  const combat=createCombatController({THREE,scene,avatar:h.avatar,playerPos:()=>P.pos,canStart:()=>GS.state==='play'&&P.mode==='walk'&&!h.modal(),begin:h.beginCombat,end:h.endCombat,setPlayerCombatPose:h.setPlayerCombatPose,sound:h.sound,haptic:h.haptic,stageLine:h.stageLine});
  WORLD.combat=combat;
  const qin=createQin({canStart:()=>GS.state==='play'&&P.mode==='walk'&&!h.modal(),begin:h.beginQin,end:h.endQin,note:h.note});
  WORLD.qin=qin;
  const transport=WORLD.transport=createTransport({THREE,P,journey,avatar:h.avatar,message:h.message,controls:h.travelControls,sound:h.sound,boardingBeat:h.boardingBeat,bridgeClosed:riverCase.bridgeClosed,lamp:h.lamp,save,
    reset(){h.stopWalk();h.resetInput();},canStand:(x,y,z)=>h.safePose({p:[x,y,z]}),arrive:()=>WORLD.saveLocation()});
  let regions;
  const travelVeilLog=[];
  let ambientMarker=null;
  let ambientMarkerKey='';
  let ambientFollowup=null;
  let ambientFollowupKey='';
  let ambientAftermathRoot=null;
  const ambientAnchor=event=>{
    const candidate=Array.isArray(event?.focus)?event.focus:AMBIENT_FOCI[event?.id];
    if(candidate?.length===3&&candidate.every(Number.isFinite))return candidate;
    const spawn=WORLD.active?.spawn?.p;
    return Array.isArray(spawn)&&spawn.length===3?spawn:[0,0,0];
  };
  const aftermathOffset=eventId=>eventId==='town-market'?[3.5,.04,-1.3]:eventId==='sanjiang-water-mark'?[2.2,.04,2.1]:[1.8,.04,1.4];
  const buildAmbientAftermath=(event,record)=>{
    const aftermath=ambientAftermathSpec(event,record);
    if(!aftermath)return null;
    const [x,y,z]=ambientAnchor(event),offset=aftermathOffset(event.id);
    const prop=new THREE.Group();prop.name='ambient-aftermath:'+event.id;prop.userData={eventId:event.id,kind:aftermath.kind,label:aftermath.label};prop.position.set(x+offset[0],y+offset[1]+.02,z+offset[2]);
    const wood=new THREE.MeshStandardMaterial({color:aftermath.kind==='mooring-board'?0x7a6047:0x8b5a36,roughness:.86});
    const rope=new THREE.MeshStandardMaterial({color:0xb4935b,roughness:.92});
    if(aftermath.kind==='handoff-crate'){
      const crate=new THREE.Mesh(new THREE.BoxGeometry(.64,.42,.64),wood);crate.position.y=.22;crate.castShadow=crate.receiveShadow=true;crate.name='crate';prop.add(crate);
      const band=new THREE.Mesh(new THREE.TorusGeometry(.23,.025,6,16),rope);band.rotation.x=Math.PI/2;band.position.y=.44;band.name='handoff-rope';prop.add(band);
    }else if(aftermath.kind==='mooring-board'){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.075,.1,.9,8),wood);post.position.set(0,.45,0);post.castShadow=post.receiveShadow=true;post.name='mooring-post';prop.add(post);
      const board=new THREE.Mesh(new THREE.BoxGeometry(.72,.25,.06),wood);board.position.set(0,.72,0);board.castShadow=board.receiveShadow=true;board.name='mooring-board';prop.add(board);
      const ropeLoop=new THREE.Mesh(new THREE.TorusGeometry(.18,.022,6,16),rope);ropeLoop.rotation.x=Math.PI/2;ropeLoop.position.set(0,.45,.05);ropeLoop.name='mooring-rope';prop.add(ropeLoop);
    }else if(aftermath.kind==='river-lantern'){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.045,.065,.9,8),wood);post.position.set(0,.45,0);post.castShadow=post.receiveShadow=true;post.name='lantern-post';prop.add(post);
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(.16,10,8),new THREE.MeshStandardMaterial({color:0xd44c2d,emissive:0x6e210f,emissiveIntensity:1.25,roughness:.72}));lamp.position.set(0,1.03,0);lamp.castShadow=lamp.receiveShadow=true;lamp.name='river-lantern';prop.add(lamp);
      const cap=new THREE.Mesh(new THREE.ConeGeometry(.19,.12,8),wood);cap.position.set(0,1.22,0);cap.castShadow=cap.receiveShadow=true;cap.name='lantern-cap';prop.add(cap);
    }else if(aftermath.kind==='hitching-bundle'){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(.06,.08,.8,8),wood);post.position.set(0,.4,0);post.castShadow=post.receiveShadow=true;post.name='hitching-post';prop.add(post);
      const bundle=new THREE.Mesh(new THREE.CapsuleGeometry(.18,.42,5,8),new THREE.MeshStandardMaterial({color:0xb69a58,roughness:.94}));bundle.rotation.z=Math.PI/2;bundle.position.set(.28,.32,0);bundle.castShadow=bundle.receiveShadow=true;bundle.name='hay-bundle';prop.add(bundle);
      const rein=new THREE.Mesh(new THREE.TorusGeometry(.2,.022,6,16),rope);rein.rotation.y=Math.PI/2;rein.position.set(0,.66,.04);rein.name='hitching-rein';prop.add(rein);
    }
    return prop;
  };
  const syncAmbientAftermaths=()=>{
    const active=WORLD.active;
    if(!active?.root)return;
    if(ambientAftermathRoot?.parent!==active.root){ambientAftermathRoot?.removeFromParent();ambientAftermathRoot=new THREE.Group();ambientAftermathRoot.name='ambient-aftermaths';active.root.add(ambientAftermathRoot);}
    const records=Object.values(journey.worldConsequences||{}).filter(record=>record?.regionId===WORLD.id&&record?.resolution==='helped'&&record?.eventId);
    const expected=new Map(records.map(record=>['ambient-aftermath:'+record.eventId,record]));
    for(const child of [...ambientAftermathRoot.children])if(!expected.has(child.name))child.removeFromParent();
    for(const [name,record] of expected){if(ambientAftermathRoot.getObjectByName(name))continue;const event={id:record.eventId,regionId:record.regionId,phase:record.phase,focus:AMBIENT_FOCI[record.eventId]};const prop=buildAmbientAftermath(event,record);if(prop)ambientAftermathRoot.add(prop);}
  };
  const clearAmbientInteraction=()=>{
    for(let i=IA.length-1;i>=0;i--)if(String(IA[i]?.id||'').startsWith('ambient:'))IA.splice(i,1);
  };
  const showAmbientEvent=event=>{
    const active=WORLD.active;
    if(!event?.id||!active?.root)return;
    const key=`${event.regionId||WORLD.id}:${event.phase||'day'}:${event.id}`;
    if(ambientMarker?.parent===active.root&&ambientMarkerKey===key)return;
    ambientMarker?.removeFromParent();ambientMarker=null;ambientFollowup?.removeFromParent();ambientFollowup=null;ambientFollowupKey='';ambientMarkerKey=key;clearAmbientInteraction();
    const [x,y,z]=ambientAnchor(event),evening=event.phase==='evening';
    const color=evening?0xf2bd5b:0x73c7ad;
    const group=new THREE.Group();group.name='ambient-event:'+event.id;group.userData.ambientKey=key;
    const halo=new THREE.Mesh(new THREE.TorusGeometry(.9,.055,8,24),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.76,depthWrite:false}));
    halo.rotation.x=-Math.PI/2;group.add(halo);
    const spark=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.92,depthWrite:false}));
    spark.position.y=.42;group.add(spark);group.position.set(x,y+.08,z);active.root.add(group);ambientMarker=group;
    const title=String(event.message||event.id).split(' · ')[0];
    const chooseAmbient=index=>{
      const resolution=index===0?'helped':'observed';
      const consequence=index===0
        ? (event.phase==='evening'?'你替附近人把灯火收妥，晚行人因此认出了回程的路。':'你搭手把眼前的货物和器具安顿好，附近人记住了这份援手。')
        : '你没有打断眼前的节奏，只把这次变化记进了行旅簿。';
      ambientEvents.resolve(resolution,consequence);
      journey.worldConsequences[event.id]={eventId:event.id,regionId:event.regionId,phase:event.phase,resolution,consequence};
      h.saveJourney(journey);h.message(index===0?'已回应眼前的世界事件':'已记下眼前的世界事件');h.sound(index===0?'take':'bell');
    };
    IA.push({id:'ambient:'+event.id,p:new THREE.Vector3(x,y+1.15,z),r:2.8,label:()=>`查看 · ${title}`,act:()=>{
      const consequence=journey.worldConsequences[event.id]?.consequence||ambientEvents.state?.consequence||'';
      h.card({title:'世界事件 · '+title,body:`<p>${event.message||event.id}</p><p><small>事件已经写入行旅簿，附近人群会按职责回应。</small></p>${consequence?`<p><small>你的选择：${consequence}</small></p>`:''}`,opts:consequence?undefined:['搭把手 · 让事情继续','先观察再走'],onPick:chooseAmbient});
    }});
  };
  const showAmbientFollowup=event=>{
    const active=WORLD.active,record=journey.worldConsequences?.[event?.id];
    const aftermath=ambientAftermathSpec(event,record);
    if(!event?.id||record?.resolution!=='helped'||!active?.root)return;
    const key=`${event.regionId||WORLD.id}:${event.phase||'day'}:${event.id}:followup:${record.consequence||''}`;
    if(ambientFollowup?.parent===active.root&&ambientFollowupKey===key)return;
    ambientFollowup?.removeFromParent();ambientFollowup=null;ambientFollowupKey=key;
    const [x,y,z]=ambientAnchor(event),offset=event.id==='town-market'?[3.5,.04,-1.3]:event.id==='sanjiang-water-mark'?[2.2,.04,2.1]:[1.8,.04,1.4];
    const group=new THREE.Group();group.name='ambient-followup:'+event.id;group.userData.ambientKey=key;
    const halo=new THREE.Mesh(new THREE.TorusGeometry(.58,.045,8,20),new THREE.MeshBasicMaterial({color:0xffd47a,transparent:true,opacity:.82,depthWrite:false}));
    halo.rotation.x=-Math.PI/2;group.add(halo);
    const spark=new THREE.Mesh(new THREE.SphereGeometry(.1,9,7),new THREE.MeshBasicMaterial({color:0xfff0ad,transparent:true,opacity:.95,depthWrite:false}));
    spark.position.y=.3;group.add(spark);group.position.set(x+offset[0],y+offset[1],z+offset[2]);active.root.add(group);ambientFollowup=group;
    IA.push({id:'ambient-followup:'+event.id,p:new THREE.Vector3(x+offset[0],y+1.0,z+offset[2]),r:2.3,label:()=>aftermath?`查看 · ${aftermath.label}`:'查看 · 事件回声',act:()=>h.card({title:'世界事件 · 后续回声',body:`<p>${record.consequence}</p>${aftermath?`<p><small>${aftermath.detail}</small></p>`:''}<p><small>这项回应已经传到附近的交接人，下一次经过时仍会保留。</small></p>`})});
  };
  const updateAmbientVisual=dt=>{
    const state=ambientEvents.state;
    if(state?.id&&state.regionId===WORLD.id){showAmbientEvent(state);showAmbientFollowup(state);}
    syncAmbientAftermaths();
    if(!ambientMarker)return;
    const now=performance.now();ambientMarker.scale.setScalar(1+.08*Math.sin(now*.005));
    const halo=ambientMarker.children[0],spark=ambientMarker.children[1];
    if(halo?.material)halo.material.opacity=.62+.14*Math.sin(now*.004);
    if(spark?.material)spark.material.opacity=.72+.2*Math.sin(now*.006+dt);
    if(ambientFollowup){const now=performance.now(),scale=1+.12*Math.sin(now*.006);ambientFollowup.scale.setScalar(scale);const halo=ambientFollowup.children[0],spark=ambientFollowup.children[1];if(halo?.material)halo.material.opacity=.66+.18*Math.sin(now*.005);if(spark?.material)spark.material.opacity=.72+.22*Math.sin(now*.007);}
  };
  const retained=()=>resourcesOf(scene,h.sharedResources());
  const dispose=region=>releaseRegion(region.root,{retained});

  function* stages(id,buildRegion,savedState,immediate=false){

    let previous=capture(),before=new Set(scene.children);
    const nextRoot=new THREE.Group();
    nextRoot.name='region:'+id;nextRoot.visible=false;scene.add(nextRoot);
    for(const list of Object.values(collections))list.length=0;
    const gallery=carvingGallery(THREE,b.solo,h.refreshShadows,retained);
    const roomLamps=[],walkerPlans=[],terrainCourts=[];let crowdOrdinal=0;
    const completeEntryObjective=key=>{
      const objective=journey.entryObjective;
      if(!objective||objective.done||!((objective.targetId===key)||String(objective.targetId||'').endsWith(':')&&key.startsWith(objective.targetId)))return;
      // A summit card completes on interaction. Transport objectives only
      // complete after the vehicle/flight actually takes control; a berth can
      // be visible while its streamed carrier is still warming up.
      const active=key==='roads:summit:huashan'||P.mode==='ride'||P.mode==='flight';
      if(!active)return;
      objective.done=true;journey.entryObjective={...objective};save();
    };
    const on=(key,p,r,label,act)=>IA.push({id:key,p,r,label:typeof label==='function'?label:()=>label,act:()=>{const result=act?.();completeEntryObjective(key);return result;}});
    const addNpc=(name,p,yaw,look={},talk)=>{
      const school=look.school??(['wudang','emei','huashan','kunlun','kongtong','ming','beggar'].includes(id)&&!look.visitor?id:undefined);const f=h.figure({...look,school,role:name});nextRoot.add(f.g);h.tag(f,name);
      let prompt=null;
      const q={f,p:new THREE.Vector3(...p),ci:-1,tx:-1,poi:null,st:'fixed',fixed:true,t:0,dur:1e9,yaw,y0:yaw,ox:0,oz:0,gd:0,greetT:0,gy:0,trafficReaction:null,trafficKey:'',playerReaction:null,playerKey:'',socialReaction:null,socialKey:'',socialScene:'',
        reactionT:0,reactionWait:0,reactionDelay:0,reactionKey:'',reactionYaw:yaw,crowdReactionKey:'',crowdReactionIndex:look.visitor?crowdOrdinal++:0,
        schedule:createNpcSchedule(id,name,p,journey.npcSchedules?.[id]?.[name]),
        reactEvent(dt){
          const reaction=npcReactions.peek(name);
          const traffic=q.trafficReaction;
          const player=q.playerReaction;
          const social=q.socialReaction;
          const crowd=!reaction&&!q.schedule&&!q.fixed?crowdReactionFor(ambientEvents.state,q.crowdReactionIndex):null;
          if(traffic&&traffic.key!==q.trafficKey){
            q.trafficKey=traffic.key;q.trafficReaction=null;q.reactionT=1.15;q.reactionDelay=Math.max(0,traffic.delay||0);q.reactionWait=q.reactionDelay;
            q.reactionYaw=Math.atan2(traffic.focus[0]-q.p.x,traffic.focus[2]-q.p.z);
          }else if(player&&player.key!==q.playerKey){
            q.playerKey=player.key;q.playerReaction=null;q.reactionT=.9;q.reactionDelay=Math.max(0,player.delay||0);q.reactionWait=q.reactionDelay;
            q.reactionYaw=Math.atan2(player.focus[0]-q.p.x,player.focus[2]-q.p.z);
          }else if(social&&social.key!==q.socialKey){
            q.socialKey=social.key;q.socialScene=social.scene||'';q.socialReaction=null;q.reactionT=1.25;q.reactionDelay=Math.max(0,social.delay||0);q.reactionWait=q.reactionDelay;
            q.reactionYaw=Math.atan2(social.focus[0]-q.p.x,social.focus[2]-q.p.z);
          }else if(reaction&&reaction.key!==q.reactionKey){
            q.reactionKey=reaction.key;q.reactionT=2.4;q.reactionDelay=Math.max(0,reaction.delay||0);q.reactionWait=q.reactionDelay;
            q.reactionYaw=Math.atan2(reaction.focus[0]-q.p.x,reaction.focus[2]-q.p.z);
          }else if(crowd&&crowd.key!==q.crowdReactionKey){
            q.crowdReactionKey=crowd.key;q.reactionT=1.7;q.reactionDelay=Math.max(0,crowd.delay||0);q.reactionWait=q.reactionDelay;
            q.reactionYaw=Math.atan2(crowd.focus[0]-q.p.x,crowd.focus[2]-q.p.z);
          }
          if(q.reactionWait>0){
            q.reactionWait=Math.max(0,q.reactionWait-dt);q.f.swing=0;q.f.bob=0;return true;
          }
          if(q.reactionT>0){
            q.reactionT=Math.max(0,q.reactionT-dt);q.yaw=h.turn(q.yaw,q.reactionYaw,Math.min(1,dt*8));
            q.f.swing=Math.sin(q.t*5)*.08;q.f.bob=Math.abs(Math.sin(q.t*5))*.008;return true;
          }
          return false;
        },
        upd(q,dt){
          if(q.reactEvent(dt))return[0,0];
          const routine=advanceNpcSchedule(q.schedule,dt);
          if(routine?.changed){
            if(!journey.npcSchedules[id])journey.npcSchedules[id]={};
            journey.npcSchedules[id][name]=npcScheduleSnapshot(q.schedule);
            save();
          }
          if(prompt)prompt.p.set(q.p.x,q.p.y+1.3,q.p.z);
          if(!routine){q.yaw=h.turn(q.yaw,q.y0,.04);f.swing=0;f.bob=Math.sin(q.t*.8)*.006;return[0,0];}
          const [tx,,tz]=routine.target,dx=tx-q.p.x,dz=tz-q.p.z,d=Math.hypot(dx,dz),step=Math.min(d,.9*dt);
          if(d>.08){q.p.x+=dx/d*step;q.p.z+=dz/d*step;q.yaw=h.turn(q.yaw,Math.atan2(dx,dz),Math.min(1,dt*6));f.swing=Math.sin(q.t*6)*.24;f.bob=Math.abs(Math.sin(q.t*6))*.012;return[0,0,true];}
          q.p.x=tx;q.p.y=routine.target[1];q.p.z=tz;q.yaw=h.turn(q.yaw,q.y0,.04);f.swing=0;f.bob=Math.sin(q.t*.8)*.006;return[0,0];
        }};
      f.g.position.copy(q.p);f.g.rotation.y=yaw;npcs.push(q);
      if(talk){
        prompt={id:'npc:'+name,p:q.p.clone().add(new THREE.Vector3(0,1.3,0)),r:3.2,label:()=>`问候 · ${name}`,act:()=>{
          q.greetT=2.2;q.gy=Math.atan2(P.pos.x-q.p.x,P.pos.z-q.p.z);const routine=q.schedule?advanceNpcSchedule(q.schedule,0):null,speech=routine?.speech||talk,stock=routine?.stock,memory=npcNetworkMemory(journey,name),combatMemory=npcCombatMemory(journey,name),relationship=npcRelationshipMemory(journey,name),reaction=npcReactions.take(name);let eventEcho=null;for(const item of Object.values(journey.worldConsequences)){if(item?.regionId===id)eventEcho=item;}h.card({title:name,speaker:name,npc:q,stage:'dialogue',focus:{x:q.p.x,y:q.p.y,z:q.p.z},body:`<p>${speech}</p>${stock?`<p><small>眼下货架：${stock}</small></p>`:''}${memory?`<p><small>路线回访：${memory.speech}</small></p><p><small>新货：${memory.stock}</small></p>`:''}${combatMemory?`<p><small>桥头风闻：${combatMemory}</small></p>`:''}${relationship?`<p><small>关系承诺：${relationship.speech}</small></p><p><small>互信：${relationship.trust}/3 · 对接 ${relationship.partner}</small></p><p><small>可用物件：${relationship.stock}</small></p>`:''}${reaction?`<p><small>临场反应：${reaction.text}</small></p>`:''}${eventEcho?`<p><small>事件回声：${eventEcho.consequence}</small></p>`:''}`});
        }};
        IA.push(prompt);
      }
      return q;
    };
    try {
      let definition=buildRegion({...b,terrainCourt:area=>terrainCourts.push(area),roomLamp:(x,y,z)=>roomLamps.push(b.point(x,y,z))},{
        carving(name,x,y,z,height,turn,fallback,file='schools/'+name){
          gallery.place(file,'carving:'+name,new THREE.Vector3(x,y,z),height,turn,fallback);
        },
        root:nextRoot,on,trade,ledger,riverCase,journey,combat,stageLine:h.stageLine,survey,obstacle:box=>cols.push(box),
        figure:h.figure,tag:h.tag,pushNpc:q=>npcs.push(q),refreshGuide,
        refreshNavigation(){if(WORLD.active?.root===nextRoot){h.stopWalk();h.rebuildNav(WORLD.active.spawn.p,id);}},
        npc:addNpc,visitor:()=>P,practice,qin,savedState:savedState??journey.states[id],
        checkpoint(){rememberState(WORLD.active);refreshGuide();h.saveJourney(journey);},
        rest(key,p,yaw,label,options={}){on(key,p.clone().add(new THREE.Vector3(0,.6,0)),2.5,label,()=>h.sit({p,yaw,...options}));},
        walkers(points,count){walkerPlans.push({points,count});},
        travel:to=>h.card({title:station(to)?.name||'问路',body:'<p>'+directions(id,to,P.pos.x)+'</p>'}),message:h.message,sound:name=>h.sound(name),
        enterDetail:to=>regions.go(to),
        card:(title,sub,body)=>title&&typeof title==='object'?h.card(title):h.card({title,sub,body:`<p>${body}</p>`}),
        learn
      });
      if(typeof definition?.next==='function'){
        const work=definition;let result=work.next();
        while(!result.done){
          if(immediate){result=work.next();continue;}
          for(const child of [...scene.children])if(child!==nextRoot&&!before.has(child))nextRoot.add(child);
          const partial=Object.fromEntries(Object.entries(collections).map(([k,v])=>[k,v.slice()]));
          const batch=h.exchangeBuild();restore(previous);
          immediate=yield;
          // Walking, NPCs and other travel may have updated the live world between slices.
          previous=capture();before=new Set(scene.children);h.exchangeBuild(batch);
          for(const [key,list] of Object.entries(partial)){collections[key].length=0;for(const item of list)collections[key].push(item);}
          result=work.next();
        }
        definition=result.value;
      }
      if(id!=='roads'&&id!=='town'&&id!=='openworld'){
        const entry=station(id),side=entry.edge<0?1:-1,z=entry.edge+side*5;
        b.at(-3.9,0,z);b.B(.16,1.4,.16,0,0,0,b.M.woodDark);
        b.plaque('驿车',0,1.22,.1,{h:.48,bg:'#3b3f32',fg:'#efe1be'});
        on(id+':carriage',new THREE.Vector3(-3.25,1.15,z),2.6,'驿车 · 雇车远行',()=>trade.transport(false));
      }
      const carriers=id==='openworld'?{landingSeeds:[],tick(){},blocks(){return false;},ready(){return true;}}:transport.region(b,nextRoot,id,on);
      const post=id==='openworld'?null:campusPost(b,id,P,h.card);if(post)IA.push(post);
      if(id!=='openworld')addApproachCollision(b,id);
      h.flush(nextRoot,id==='town'||id==='wudang');
      for(const child of [...scene.children])if(child!==nextRoot&&!before.has(child))nextRoot.add(child);
      h.rebuildNav(definition.spawn.p,id,carriers.landingSeeds);
      for(const plan of walkerPlans){
        for(const p of plan.points){const c=h.cellOf(...p);if(c<0||!Number.isFinite(h.navH[c]))continue;
          pois.push({p,c,y:h.navH[c],face:Math.PI,act:'gaze',f:h.fieldFrom(c)});}
        for(let i=0;i<plan.count&&pois.length;i++){
          const po=pois[i%pois.length],name=['歇脚客','挑担客','过桥人','看书人','远行客','卖茶客','候镖人','听水人'][i%8];
          const talk=id==='roads'&&name==='候镖人'?'候镖人守在驿道交叉口，专替远行货队核对护送单。':null;
          const q=addNpc(name,[po.p[0],po.y,po.p[1]],po.face,{visitor:true,robe:i%5,hat:i%2===0,bun:i%3===1,bag:true},talk);
          Object.assign(q,{fixed:name==='候镖人',poi:po,ci:po.c,st:'act',dur:5+i,ox:(i%3-1)*.22,oz:0});
        }
      }
      const lights=[];nextRoot.traverse(o=>{if(o.isPointLight)lights.push({o,base:o.intensity});});
      let roomLight;
      if(roomLamps.length){
        roomLight=new THREE.PointLight(0xffdcab,0,18,1.8);
        roomLight.name='hall-lantern';nextRoot.add(roomLight);
      }
      if(id!=='openworld')mountRange(THREE,nextRoot,id,b.M.cliff,terrainCourts,cols);
      const saved=validPose(journey.places[id],id);
      const regionSources=sources(nextRoot);
      if(carriers.lamp)regionSources.push(carriers.lamp);
      const result={...definition,carriers,root:nextRoot,data:capture(),sources:regionSources,lights,gallery,roomLamps,roomLight,
        returnPose:saved&&h.safePose(saved)?saved:null};
      // Preserve accessor diagnostics for browser verification.
      Object.defineProperty(result,'lesson',{get:()=>definition.lesson});
      restore(previous);
      return result;
    } catch(error){
      const extra=h.drainBuild();
      for(const child of [...scene.children])if(child!==nextRoot&&!before.has(child))nextRoot.add(child);
      releaseRegion(nextRoot,{retained,extra});restore(previous);throw error;
    }
  }

  let warming=null;
  const failedPreloads=new Set();
  // Shader compilation can take a full frame when a streamed region finishes.
  // Keep the completed whitebox hidden until an idle slot so the walking
  // frame that observes the final build never pays that compile cost.
  const warmShadersWhenIdle=(result)=>{
    const run=()=>{
      const root=result?.root;
      if(!root?.parent||root.userData.__sansiShadersWarmed)return;
      root.userData.__sansiShadersWarmed=true;h.warmShaders(root);
    };
    if(typeof globalThis.requestIdleCallback==='function')globalThis.requestIdleCallback(run,{timeout:800});
    else setTimeout(run,0);
  };
  function build(id,builder,state){
    const cached=warming?.id===id?warming:null;
    if(cached)warming=null;
    if(cached?.result){finishPreview(cached);return cached.result;}
    const work=cached?.work||stages(id,builder,state,true);
    let step;do{step=work.next(true);}while(!step.done);
    return step.value;
  }
  function finishPreview(job){
    if(!job.pending)return;
    for(const mesh of job.pending)mesh.visible=true;
    job.pending=null;
  }
  function preview(job){
    const region=job.result;
    if(!job.pending){
      const [x,z]=origin(region.id);region.root.position.set(x,elevation(region.id),z);
      region.root.visible=true;const meshes=[];region.root.traverseVisible(o=>{if(o.isMesh)meshes.push(o);});
      job.pending=meshes.reverse();
      for(const mesh of meshes)mesh.visible=false;
      region.root.visible=true;
    }
    // Give the renderer a few material batches at a time so buffers and their
    // bounds are ready before the whole neighbouring courtyard enters view.
    let vertices=0,count=0;
    while(job.pending.length&&vertices<18000&&count<24){
      const mesh=job.pending.pop();mesh.visible=true;
      vertices+=mesh.geometry?.attributes.position?.count||0;count++;
    }
  }
  function streamApproach(){
    if(regions.busy||regions.current.id!=='roads'||(P.mode!=='walk'&&P.mode!=='flight')){
      if(warming?.result)warming.result.root.visible=false;return;
    }
    const heading=Math.abs(P.vel.x)>.35?Math.sign(P.vel.x):0;
    const candidate=ALL_STOPS.filter(s=>!failedPreloads.has(s.id)&&!regions.get(s.id)&&(s.x-P.pos.x)*heading>=-3&&Math.abs(P.pos.x-s.x)<(s.edge<0?104:190))
      .sort((a,b)=>Math.abs(P.pos.x-a.x)-Math.abs(P.pos.x-b.x))[0];
    if(warming?.result&&warming.id!==candidate?.id){dispose(warming.result);warming=null;}
    if(!warming&&candidate)warming={id:candidate.id,work:stages(candidate.id,builders[candidate.id])};
    if(!warming)return;
    if(warming.result){warming.result.root.visible=true;preview(warming);return;}
    try{
      const step=warming.work.next();
      if(step.done){warming.result=step.value;warmShadersWhenIdle(step.value);}
    }catch(error){failedPreloads.add(warming.id);warming=null;console.warn('Unable to preload approach',error);}
  }

  regions=createRegions({capture,restore,pose,build,dispose,
    remember(region,visit){journey.places[region.id]=visit.returnPose;rememberState(region);if(!journey.visited.includes(region.id))journey.visited.push(region.id);},
    rollback(region,arrival){alignBasin(region.id);WORLD.id=region.id;WORLD.active=region;P.pos.fromArray(arrival.p);P.camY=P.pos.y;P.yaw=arrival.yaw;P.pitch=arrival.pitch;h.switchPresence(region.id);},
    canTravel:()=>(GS.state==='play'||GS.state==='menu')&&P.mode==='walk'&&!h.modal(),
    // Keep a dim view of the departure scene under the staged travel card.
    // A full black veil made a streamed region feel like a hard page load;
    // the small continuity veil lets the player retain place and direction
    // while the destination builds, then briefly deepens only for the handoff.
    beginTravel(){if(combat.active)combat.cancel();h.stopWalk();h.resetInput();P.mode='travel';P.vel.set(0,0,0);h.fade(.16);},
    travelProgress(status){
      const stage={preparing:'准备行旅',loading:'载入地形',building:'构建地标',activating:'同步行旅状态'}[status.phase];
      const veil=travelVeilFor(status);
      if(veil!==null){h.fade(veil);travelVeilLog.push({phase:status.phase,cached:!!status.cached,opacity:veil});if(travelVeilLog.length>32)travelVeilLog.shift();}
      if(stage)h.message(status.phase==='preparing'&&status.cached?'已预热 · 快速接入':stage+' · '+status.id);
      h.travelProgressUI?.(status);
      if(status.phase==='failed')h.message('区域载入失败 · 已保留当前位置');
    },
    keep:region=>region.id==='roads'||region.id==='openworld'||region.root.visible,
    load:async id=>{
      if(id==='openworld'){
        const asset=await preloadOpenWorldAsset(THREE);
        return createOpenWorldBuilder(asset);
      }
      if(!builders[id])throw new Error('Unknown road');
      return builders[id];
    },
    enter(region,arrival){if(region.id==='temple')ensureTempleRoot();alignBasin(region.id);region.root.position.set(0,0,0);WORLD.id=region.id;WORLD.active=region;
      P.glide=false;
      P.pos.fromArray(arrival.p);P.camY=P.pos.y;P.yaw=arrival.yaw;P.pitch=arrival.pitch??-.08;P.avYaw=P.yaw+Math.PI;P.eye=1.65;P.onG=true;
      P.vel.set(0,0,0);h.resetEffects();h.guide(region.guideText?.()||region.guide);h.switchPresence(region.id);h.refreshShadows();
      if(!journey.visited.includes(region.id))journey.visited.push(region.id);journey.last=region.id;h.saveJourney(journey);
      h.intro(region.name,region.subtitle||(region.id==='temple'?'山风未止 · 钟声未歇':'过桥游街 · 临水学茶 · 客栈歇脚'));h.message(region.name+' · 已到');},
    failed(error){console.warn('Region load failed; restored current scene',error);h.message('这段山路暂未能打开，请稍后再试。');},
    endTravel(){P.mode='walk';h.fade(0);}
  },{limit:4});
  WORLD.travelStatus=()=>regions.travelStatus;
  WORLD.travelVeilSnapshot=()=>travelVeilLog.map(entry=>({...entry}));
  WORLD.streamSnapshot=()=>({
    candidate:warming?.id||null,
    state:warming?.result?(warming.pending?.length?'previewing':'ready'):warming?'building':'idle',
    pendingMeshes:warming?.pending?.length||0,
    cachedRegions:regions.ids,
    active:WORLD.active?.streamSnapshot?.()||null
  });
  // Gate marker on the return path.
  const before=new Set(scene.children);
  IA.push(campusPost(b,'temple',P,h.card));
  b.at(-3.8,0,57);b.B(.16,1.4,.16,0,0,0,b.M.woodDark);b.plaque('驿车',0,1.24,.1,{h:.48});
  IA.push({id:'temple:carriage',p:new THREE.Vector3(-3.35,1.15,57),r:2.6,label:()=>'驿车 · 雇车远行',act:()=>trade.transport(false)});
  h.flush(root);
  for(const child of [...scene.children])if(!before.has(child))root.add(child);
  if(deferredTempleRoot)for(const child of [...root.children])deferredTempleRoot.add(child);
  h.updateCollisionCount();
  if(!deferTempleDetail)installGateWalk(h,root);
  const templePose=validPose(journey.places.temple);
  // Keep startup on the already-authored temple root. Town, roads, textures,
  // and character detail are built by the normal region loader only when the
  // player asks for them. This lets the title frame begin before any legacy
  // whitebox region pays its construction cost.
  regions.start({id:'temple',name:'嵩山少林寺',root,spawn:{p:[0,0,54],yaw:0},returnPose:templePose&&h.safePose(templePose)?templePose:null,guide:h.templeGuide});
  WORLD.id='temple';WORLD.active=regions.current;WORLD.go=regions.go;
  P.pos.fromArray([0,0,54]);P.camY=P.pos.y;P.yaw=0;P.avYaw=P.yaw+Math.PI;P.pitch=-.08;
  h.switchPresence('temple');h.refreshShadows();
  function layout(visible){
    alignBasin(regions.current.id);
    const [ox,oz]=origin(regions.current.id);
    for(const id of regions.ids){
      const region=regions.get(id),[x,z]=origin(id);
      region.root.position.set(x-ox,elevation(id)-elevation(regions.current.id),z-oz);region.root.visible=visible.includes(id);
    }
    regions.trim();
  }
  let layoutKey='',destination=null;
  function arrive(id){
    if(destination!==id)return;
    destination=null;h.message('已步行抵达'+station(id).name);
  }
  function show(ids){
    const key=regions.current.id+'|'+ids.join(',');
    if(key===layoutKey)return;
    for(const id of ids)if(!regions.get(id))regions.prepare(id,builders[id]);
    layout(ids);layoutKey=key;h.refreshShadows();
  }
  function cross(next){
    const fromId=regions.current.id;
    const [x,z]=origin(fromId),[nx,nz]=origin(next.id);
    const dy=elevation(regions.current.id)-elevation(next.id);
    if(!regions.cross(next))return;
    P.pos.y+=dy;P.camY+=dy;
    P.pos.x+=x-nx;P.pos.z+=z-nz;h.shiftWalk(x-nx,z-nz);
    // The visible north gate is a short distance inside the town seam.  When
    // handing off there, keep the new road-frame pose just inside its south
    // threshold so the next road tick cannot immediately cross back into town.
    if(fromId==='town'&&next.id==='roads')P.pos.z=Math.min(P.pos.z,TOWN_END-.6);
  // Apply the same landing allowance in the reverse direction.  Re-basing at
  // the exact town edge leaves the player on the back side of the threshold
  // paving, where a normal southbound step can be held by the approach box.
  if(fromId==='roads'&&next.id==='town')P.pos.z=Math.max(P.pos.z,TOWN.edge+.6);
    WORLD.id=next.id;WORLD.active=next;h.resetEffects();h.switchPresence(next.id);
    h.guide(next.guideText?.()||next.guide);arrive(next.id);WORLD.saveLocation();
  }
  WORLD.walkRoad=()=>{
    if((P.mode!=='walk'&&P.mode!=='flight')||regions.busy)return;
    const current=regions.current;
    if(current.id==='openworld')return;
    if(current.id==='roads'){
      const near=nearestStation(P.pos.x);
      const ids=['roads',...STATIONS.filter(s=>Math.abs(P.pos.x-s.x)<130).map(s=>s.id)];
      const south=nearestStation(P.pos.x,SOUTH_STOPS);
      if(Math.abs(P.pos.x-south.x)<(south.id==='town'?85:60)&&P.pos.z>-6)ids.push(south.id);
      show(ids);
      if(P.mode==='flight')return;
      if(Math.abs(P.pos.x-near.x)<2.98&&P.pos.z<=ROAD_END)cross(regions.get(near.id));
      // The town gate paving ends a little before the shared road seam.  The
      // southbound walker can settle at that authored lip, so hand off the
      // town frame once it is within the same 0.6 m landing allowance used by
      // the northbound gate instead of requiring the hidden seam itself.
      else if(Math.abs(P.pos.x-south.x)<2.98&&P.pos.z>=(south.id==='town'?TOWN_END-.6:TOWN_END))cross(regions.get(south.id));
    }else{
      const s=station(current.id),townSide=s.edge<0,distance=(P.pos.z-s.edge)*(townSide?-1:1);
      show(distance>-100?[current.id,'roads']:[current.id]);
      // Hand the player to the shared road frame at the north-gate threshold.
      // The visible gate sits a little before the town's terrain seam; waiting
      // for the hidden seam behind its paving cap makes the cap behave like a
      // wall and strands a normal walker at the doorway.
      // Keep the trigger just inside the visible gate.  The reverse handoff
      // lands at town.edge + .6; a wider window would immediately classify
      // that authored landing pose as another northbound crossing.
      if(Math.abs(P.pos.x)<2.98&&distance>-.55){
        if(!regions.get('roads'))regions.prepare('roads',buildHighroad);
        cross(regions.get('roads'));
      }
    }
    if(current!==regions.current){layoutKey='';layout(regions.ids.filter(id=>regions.get(id).root.visible));}
  };
  layout(['temple']);
  WORLD.beginTown=()=>{
    const town=regions.get('town');
    h.guide(town?.guideText?.()||'沿南门长街前行，过石桥进入三四镇。');
    h.intro(town?.name||'三四镇','南门长街 · 临水茶棚');
    WORLD.saveLocation();
  };
  const departureObjectives=Object.freeze({
    ridge:Object.freeze({regionId:'roads',targetId:'roads:summit:huashan',title:'登岭起步',action:'读华山山道石刻'}),
    air:Object.freeze({regionId:'roads',targetId:'roads:launch-kite',title:'木鸢巡山',action:'乘木鸢巡山'}),
    coast:Object.freeze({regionId:'whale',targetId:'whale:board:',title:'货帆出港',action:'登上海门货帆'}),
    skiff:Object.freeze({regionId:'sanjiang',targetId:'sanjiang:helm:',title:'掌舵出发',action:'掌舵自划舢板'})
  });
  WORLD.openWorld=async targetRegion=>{
    const anchorRegion=targetRegion||(WORLD.id!=='openworld'&&WORLD.id!=='roads'?WORLD.id:'town');
    if(WORLD.id!=='openworld'){
      const ok=await regions.go('openworld');
      if(!ok)return false;
    }
    const spawns=WORLD.active?.settlementSpawns;
    const yaws=WORLD.active?.settlementYaws;
    const spot=spawns?.[anchorRegion];
    if(spot){
      P.glide=false;P.steed=false;P.swimming=false;
      P.pos.set(spot[0],spot[1],spot[2]);P.camY=spot[1];P.vel.set(0,0,0);P.onG=true;
      const yaw=Number.isFinite(yaws?.[anchorRegion])?yaws[anchorRegion]:0;
      P.yaw=yaw;P.avYaw=yaw+Math.PI;P.pitch=-.08;
      h.syncOpenWorld?.(true);
      h.refreshShadows();
      const place=PLACES.find(item=>item.region===anchorRegion);
      if(place){h.intro('全境山河 · '+place.name,'1758 米无缝 3D 大世界 · X 唤马 · G 御风 · R 天时');h.message('已落地全境山河 · '+place.name);}
      WORLD.saveLocation();
    }
    return true;
  };
  WORLD.enterNearestDetail=()=>{
    if(WORLD.id!=='openworld')return false;
    const near=nearestOpenWorldPlace(P.pos.x,P.pos.z);
    if(!near?.place?.region)return false;
    return regions.go(near.place.region);
  };
  WORLD.depart=async preset=>{
    // Choosing a new departure ends the previous voyage at its last landing.
    delete journey.skiffVoyage;
    if(preset==='openworld'){journey.entryObjective=null;await WORLD.openWorld('town');return;}
    if(preset==='town'){
      journey.entryObjective=null;
      if(!await regions.go('town')){WORLD.beginTown();return false;}
      WORLD.beginTown();
      return true;
    }
    const starts={
      ridge:{id:'roads',x:station('huashan').x,z:1,yaw:0,title:'华山关前',hint:'前行登山；在石碑旁向西岔上削壁台。'},
      air:{id:'roads',anchor:'roads:launch-kite',title:'驿道风口',hint:'走近木鸢启程，飞过山脊后可降回驿道。'},
      coast:{id:'whale',anchor:'whale:board:',title:'海门船行',hint:'在船行木栈登上货帆，随船出港。'},
      skiff:{id:'sanjiang',anchor:'sanjiang:helm:',title:'双溪渡',hint:'在舢板旁掌舵，前后划船，左右转向。'}
    };
    const start=starts[preset];
    if(!start){journey.entryObjective=null;WORLD.beginTown();return;}
    if(!await regions.go(start.id)){journey.entryObjective=null;WORLD.beginTown();return;}
    let x=start.x,z=start.z,yaw=start.yaw??0;
    if(start.anchor){
      const anchor=IA.find(item=>item.id?.startsWith(start.anchor)&&item.label())?.p;
      if(anchor){
        for(const [dx,dz] of [[0,1.5],[-1.5,0],[1.5,0],[0,-1.5],[0,0]]){
          const cx=anchor.x+dx,cz=anchor.z+dz,y=h.navH[h.cellOf(cx,cz)];
          if(!Number.isFinite(y)||!h.safePose({p:[cx,y,cz]}))continue;
          x=cx;z=cz;yaw=Math.atan2(dx,dz);break;
        }
      }
    }
    if(Number.isFinite(x)&&Number.isFinite(z)){
      const cell=h.cellOf(x,z),y=h.navH[cell];
      if(Number.isFinite(y)&&h.safePose({p:[x,y,z]})){
        P.pos.set(x,y,z);P.camY=y;P.yaw=yaw;P.avYaw=yaw+Math.PI;P.pitch=-.11;
      }
    }
    const objective=departureObjectives[preset];
    journey.entryObjective=objective?{...objective,route:preset,done:false}:null;
    h.guide(start.hint);h.intro(start.title,start.hint);WORLD.saveLocation();
  };

  WORLD.locate=p=>regions.current.locate?.(p)||regions.current.name;
  WORLD.npcSocial=()=>npcSocialScenes.snapshot();
  WORLD.tick=dt=>{combat.tick(dt);if(WORLD.id!=='roads'&&transport.mounted)transport.dismount(false);transport.attachGear();regions.current.carriers?.tick(dt);const trafficWaves=trafficProximity.tick({regionId:WORLD.id,traffic:regions.current.carriers?.traffic?.(),npcs,dt});for(const wave of trafficWaves)wave.npc.trafficReaction=wave;const playerWaves=playerProximity.tick({regionId:WORLD.id,player:P.pos,npcs});for(const wave of playerWaves)wave.npc.playerReaction=wave;const socialWaves=npcSocialScenes.tick({regionId:WORLD.id,phase:h.evening()?'evening':'day',npcs,journey,dt});for(const wave of socialWaves)wave.npc.socialReaction=wave;if(socialWaves.length){const first=socialWaves[0];if(typeof h.stageLine==='function')h.stageLine({speaker:'附近交接',text:first.text||first.line||first.scene||'有人正在交谈',duration:3.2});if(typeof h.message==='function')h.message('附近交接 · '+(first.text||first.line||first.scene||'有人正在交谈'));if(typeof h.routeSound==='function'){const cue=socialSceneAudioCue({listener:{x:P.pos.x,y:P.pos.y,z:P.pos.z,yaw:P.yaw},focus:first.focus});if(cue){h.routeSound('greet',{...cue,scene:first.scene||''});if(cue.distance<=14&&typeof h.actionBeat==='function')h.actionBeat({p:{x:first.focus[0],y:first.focus[1],z:first.focus[2]}});}}}streamApproach();practice.tick(dt);qin.tick(dt);syncNpcRelationships(journey,save);const r=regions.current;const taskTarget=WORLD.id==='town'&&!riverCase.state.returned?riverStations[riverObjective(riverCase.state)[0]]:null;const target=destination?station(destination):taskTarget;const dx=target?target.x-P.pos.x:0,dz=target?target.z-P.pos.z:0;const bearing=target?Math.atan2(dx,-dz):0;const relative=target?Math.atan2(Math.sin(bearing-P.yaw),Math.cos(bearing-P.yaw)):0;routeAudio.tick({regionId:WORLD.id,mode:transport.travelMode,phase:h.evening()?'evening':'day',distance:target?Math.hypot(dx,dz):Infinity,pan:Math.sin(relative),dt});ambientEvents.tick({regionId:WORLD.id,phase:h.evening()?'evening':'day'});updateAmbientVisual(dt);updateLights(r,dt);if(r.id==='temple')return;
    if(r.roomLight){
      let closest=null,minDistance=18*18;
      for(const lamp of r.roomLamps){
        const distance=P.pos.distanceToSquared(lamp);
        if(distance<minDistance){closest=lamp;minDistance=distance;}
      }
      if(closest)r.roomLight.position.copy(closest);
      r.roomLight.intensity=closest?38*(.8+h.lamp()*.2):0;
    }
    r.gallery?.update(P.pos,performance.now()/1000);r.tick?.(dt);for(const l of r.lights)l.o.intensity=l.base*(.6+h.lamp()*.5);};
  const hint=id=>walkingHint(regions.current.id,id,P.pos.x,P.pos.z);
  WORLD.walkingGuide=()=>transport.label||(destination?('去'+station(destination).name+' · '+hint(destination)):'');
  // A short landmark cue supplements the route sentence with a physical
  // waypoint the player can recognize in the scene.  It deliberately avoids
  // exposing the full path or a floating arrow: the road sign, bridge, gate,
  // or branch stone remains the primary navigation affordance.
  const cueArrow=text=>{
    if(/向北/.test(text))return '↑';
    if(/向南/.test(text))return '↓';
    if(/向东/.test(text))return '→';
    if(/向西/.test(text))return '←';
    if(/北/.test(text))return '↑';
    if(/南/.test(text))return '↓';
    return '';
  };
  const cueLandmark=text=>{
    if(/石桥/.test(text))return '石桥';
    if(/北门|镇门/.test(text))return '北门';
    if(/南门/.test(text))return '南门';
    if(/交叉口/.test(text))return '驿道交叉口';
    if(/岔口/.test(text))return text.match(/到([^ ·，。]+岔口)/)?.[1]||'山口岔口';
    if(/驻地南口/.test(text))return '驻地南口';
    if(/出入口/.test(text))return '驻地北口';
    if(/南路/.test(text))return '南路';
    if(/北路/.test(text))return '北路';
    return '';
  };
  WORLD.walkingCue=()=>{
    if(!destination||transport.label)return '';
    const text=hint(destination),landmark=cueLandmark(text);
    if(!landmark)return '';
    const arrow=cueArrow(text);
    return '地标 · '+landmark+(arrow?' '+arrow:'');
  };
  WORLD.navigationBeacon=()=>{
    if(!destination||transport.label)return null;
    const text=hint(destination),landmark=cueLandmark(text),id=regions.current.id;
    if(!landmark)return null;
    if(id==='town'){
      if(landmark==='石桥')return {x:0,y:.65,z:-7,label:landmark};
      if(landmark==='北门')return {x:0,y:3.4,z:-58,label:landmark};
      if(landmark==='南门')return {x:0,y:3.5,z:43,label:landmark};
    }
    if(id==='roads'){
      const target=station(destination);
      if(landmark==='南路'||landmark==='北路'){
        // Once the branch is reached, keep the beacon on the destination's
        // approach lane.  Returning it to (0,0) made the north/south leg
        // impossible to follow across a streamed region seam.
        if(target)return {x:target===TOWN?0:target.x,y:.55,z:target.edge<0?TOWN_END:ROAD_END,label:landmark};
      }
      if(landmark==='驿道交叉口')return {x:0,y:.55,z:0,label:landmark};
      if(target&&/岔口/.test(landmark))return {x:target.x,y:.55,z:0,label:landmark};
    }
    // Every streamed destination keeps one grounded return landmark.  The
    // school builders use a south gate near the approach collision, while the
    // southern waystops expose a north-facing sign at z=-25.  This gives the
    // same no-floating-line affordance after a region switch, without adding
    // route geometry or pretending the full path is visible.
    if(id!=='roads'&&id!=='town'){
      const source=station(id);
      if(source?.edge<0&&landmark==='驻地北口')return {x:3.5,y:.55,z:-25,label:landmark};
      if(source&&source.edge>=0&&landmark==='驻地南口')return {x:0,y:.55,z:source.edge+4,label:landmark};
    }
    return null;
  };
  WORLD.atlas=createAtlas({journey,THREE,worldPosition:()=>{
      if(WORLD.id==='openworld')return [P.pos.x,P.pos.y,P.pos.z];
      const [x,z]=origin(WORLD.id);return [x+P.pos.x,elevation(WORLD.id)+P.pos.y+2,z+P.pos.z];
    },localPose:()=>[P.pos.x,P.pos.y,P.pos.z],current:()=>regions.current.id,target:()=>destination,mark:id=>{destination=id;},travel:id=>regions.go(id),
    landInOpenWorld:id=>WORLD.openWorld(id),
    mapAnchor:()=>regions.current.id==='openworld'?(nearestOpenWorldPlace(P.pos.x,P.pos.z)?.place?.region||'town'):regions.current.id==='roads'?nearestStation(P.pos.x,P.pos.z>3.5?SOUTH_STOPS:P.pos.z<-3.5?STATIONS:ALL_STOPS).id:regions.current.id,
    directions:id=>regions.current.id==='openworld'?'当前位于无缝全境主世界，可直接步行、疾驰或按 G 御风前往。':regions.current.id==='roads'?hint(id):directions(regions.current.id,id,P.pos.x),
    canOpen:()=>GS.state==='play'&&P.mode==='walk'&&!h.modal(),save:()=>WORLD.saveLocation(),begin:h.beginAtlas,end:h.endAtlas});
  WORLD.routes=()=>WORLD.atlas.open();
  WORLD.regions=regions;WORLD.journey=journey;
  WORLD.saveLocation=()=>{if(GS.state!=='play')return;
    if(transport.travelMode==='skiff'){transport.checkpointSkiff();return;}
    if(P.mode==='travel'||P.mode==='ride'||P.mode==='flight')return;
    journey.last=regions.current.id;journey.places[journey.last]=pose();if(!journey.visited.includes(journey.last))journey.visited.push(journey.last);rememberState(regions.current);h.saveJourney(journey);};
  const lastStop=()=>journey.last==='openworld'?{name:'全境山河 · 无缝主世界'}:journey.last==='roads'?{name:'山间驿道'}:PLACES.find(place=>place.region&&place.region===journey.last);
  WORLD.lastStopName=()=>journey.last==='sanjiang'&&journey.skiffVoyage?'双溪渡 · 舢板上':lastStop()?.name;
  WORLD.resume=async()=>{if(lastStop()&&journey.last!==WORLD.id){
      const restoreSkiff=journey.last==='sanjiang'&&journey.skiffVoyage;
      if(await regions.go(journey.last)&&restoreSkiff)await WORLD.active.carriers.resumeSkiff();
      return;
    }
    const saved=validPose(journey.places.town);if(saved&&h.safePose(saved)){P.pos.fromArray(saved.p);P.camY=P.pos.y;P.yaw=saved.yaw;P.pitch=saved.pitch;}
    WORLD.beginTown();};
  // Warm the true open-world title vista behind the entry overlay. This runs
  // only while the menu owns input, so the first playable click still follows
  // the normal depart/openWorld path without blocking the initial frame.
  const remoteConfigReady = globalThis.__SANSI_REMOTE_CONFIG_READY__ || Promise.resolve();
  WORLD.titleReady = remoteConfigReady.then(() => {
    if (GS.state !== 'menu' || globalThis.__SANSI_REMOTE_CONFIG__?.enabled?.('openWorldCinematic', {fallback: true}) === false) return true;
    return WORLD.openWorld('town');
  }).catch(() => false);
  return WORLD;
}
