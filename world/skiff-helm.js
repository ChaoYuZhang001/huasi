// The same hull serves its scheduled crossing and the visitor at the stern oar.
import {SKIFF_MOORINGS,skiffPoseIsClear} from './skiff-water.js';

const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const clampAxis=n=>Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0;
const marks=[[23.30,3.15],[43.45,19.65]];

function interpolate(a,b,t){
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:a.yaw+turn(a.yaw,b.yaw)*t};
}
function dockPath(from,to){
  // Try both ends alongside. Check the full motion, including the sweep of the stern.
  const headings=[0,Math.PI].sort((a,b)=>Math.abs(turn(from.yaw,a))-Math.abs(turn(from.yaw,b)));
  for(const yaw of headings){
    const end={...to,yaw};
    for(const waypoints of [[end],[{...from,yaw},end],[{...end,yaw:from.yaw},end]]){
      const legs=[];let start=from,safe=true;
      for(const stop of waypoints){
        const span=distance(start,stop)+3.7*Math.abs(turn(start.yaw,stop.yaw)),samples=Math.max(1,Math.ceil(span/.12));
        for(let i=1;i<=samples;i++){
          const p=interpolate(start,stop,i/samples);
          if(!skiffPoseIsClear(p.x,p.z,p.yaw)){safe=false;break;}
        }
        if(!safe)break;
        legs.push({from:start,to:stop,duration:Math.max(.1,span/3)});start=stop;
      }
      if(safe)return legs;
    }
  }
  return null;
}

export function createSkiffHelm({T,b,h,carrier,config,on,getDock,moor,pilot}){
  const {P,journey}=h,frame=carrier.frame,seat=new T.Vector3(.10,-.25,-1.40);
  let active=false,waiting=false,speed=0,power=0,phase=0,blocked=0,saveTime=0,legs=null,legTime=0,target=0;
  let before=null,oar=null;
  const down=new T.Vector3(0,-1,0),hand=new T.Vector3(),reach=new T.Vector3(),elbow=new T.Vector3();
  const api={dock:requestDock,resume,checkpoint,tick,pose,
    get active(){return active;},get label(){return guide();},get action(){return action();},
    get wake(){return active&&!waiting&&speed>.12;},
    get stroke(){return active?{phase,power}:null;}};
  for(const [i,[x,z]] of marks.entries()){
    b.at(x,0,z);b.B(.10,.90,.10,0,0,0,b.M.woodDark,false);
    b.plaque('掌舵',0,1,.06,{h:.39,bg:'#295553',fg:'#f4e2b4'});
    on('sanjiang:helm:'+i,new T.Vector3(x,1.08,z),2.75,
      ()=>!active&&getDock()===i?'掌舵 · 自划舢板':null,()=>{
        if(active||P.mode!=='walk'||getDock()!==i)return;
        if(!carrier.ready){h.message('舢板正在备橹，请稍候。');return;}
        // Commit a usable land position before the voyage begins.
        h.arrive();begin(i);checkpoint();h.sound?.('board');h.boardingBeat?.({kind:'boarding',x:frame.position.x,y:frame.position.y+1.05,z:frame.position.z,duration:.72,message:'登乘 · '+config.name+'接上水路',doneMessage:'已解缆 · 前后推摇橹，左右转船头，靠近两处栈台均可系缆'});if(!h.boardingBeat)h.message('已解缆 · 前后推摇橹，左右转船头，靠近两处栈台均可系缆');
      });
  }
  function hull(){return {x:frame.position.x,z:frame.position.z,yaw:frame.rotation.y};}
  function place(p){
    const old=frame.rotation.y;
    frame.position.set(p.x,-.70,p.z);
    frame.rotation.set(0,p.yaw,.011*Math.sin(phase)*power,'YXZ');
    P.yaw+=turn(old,p.yaw);P.avYaw=p.yaw;
    P.pos.copy(seat).applyQuaternion(frame.quaternion).add(frame.position);P.camY=P.pos.y;
  }
  function begin(dock,record=null){
    const p=record||{...SKIFF_MOORINGS[dock],yaw:journey.skiffMooringYaw===Math.PI?Math.PI:0};
    before={view:record?.view==='first'?'first':record?'third':P.view,eye:P.eye};
    h.reset();active=true;waiting=false;pilot(api);
    P.mode='ride';P.view='third';P.eye=1.22;P.vel.set(0,0,0);P.onG=true;
    speed=power=phase=blocked=saveTime=0;legs=null;
    place(p);P.yaw=Number.isFinite(record?.cameraYaw)?record.cameraYaw:p.yaw+Math.PI+.08;
    P.pitch=Number.isFinite(record?.pitch)?Math.max(-1.45,Math.min(1.45,record.pitch)):-.28;
  }
  function ashore(dock,view,arrival=false){
    active=false;waiting=false;legs=null;speed=power=0;pilot(null);
    P.mode='walk';P.view=view==='first'?'first':'third';P.eye=before?.eye||1.65;
    P.pos.fromArray(config.exits[dock]);P.avYaw=P.yaw+Math.PI;P.camY=P.pos.y;P.vel.set(0,0,0);P.onG=true;
    h.reset();h.arrive();if(arrival)h.sound('arrive');before=null;
  }
  async function resume(){
    const record=journey.skiffVoyage;
    if(!record||active||P.mode!=='walk')return false;
    const i=getDock(),view=P.view;
    if(record.dock!==i||![record.x,record.z,record.yaw].every(Number.isFinite)||!skiffPoseIsClear(record.x,record.z,record.yaw)){
      delete journey.skiffVoyage;ashore(i,view);h.message('已在'+config.stops[i]+'重新系缆');return false;
    }
    active=waiting=true;pilot(api);P.mode='ride';h.reset();
    let timeout;
    const loaded=await Promise.race([carrier.whenReady(),new Promise(resolve=>{timeout=setTimeout(()=>resolve(false),8000);})]);
    clearTimeout(timeout);
    if(!loaded){ashore(i,view);h.message('船只尚未备齐，已在栈台歇脚。航行记录已保留。');return false;}
    begin(i,record);h.message('已续上双溪航程 · 可以继续摇橹');return true;
  }
  function checkpoint(){
    if(!active||waiting)return;
    journey.skiffVoyage={...hull(),dock:getDock(),view:before.view,cameraYaw:P.yaw,pitch:P.pitch};
    journey.last='sanjiang';h.save();saveTime=0;
  }
  function near(){
    const d0=distance(frame.position,SKIFF_MOORINGS[0]),d1=distance(frame.position,SKIFF_MOORINGS[1]);
    const i=d0<d1?0:1;return {i,d:Math.min(d0,d1)};
  }
  function action(){
    if(!active||waiting||legs)return '';
    const {i,d}=near();return d<=3.4?'靠泊 · '+config.stops[i]:'';
  }
  function guide(){
    if(waiting)return '正在备橹';
    if(legs)return '正在系缆 · '+config.stops[target];
    const {i,d}=near();
    if(d<=3.4)return config.stops[i]+' · 可靠泊，前推摇橹离岸';
    const destination=1-getDock();
    const berth=SKIFF_MOORINGS[destination],delta=turn(frame.rotation.y,Math.atan2(berth.x-frame.position.x,berth.z-frame.position.z));
    const octant=(Math.round(delta/(Math.PI/4))+8)%8;
    return (blocked>0?'已近浅岸 · 倒桨或转向 · ':'')+config.stops[destination]+'在'+['船头','左前','左舷','左后','船尾','右后','右舷','右前'][octant]+' '+Math.round(distance(frame.position,berth))+' 米';
  }
  function requestDock(){
    if(!active||waiting||legs)return;
    const {i,d}=near();
    if(d>3.4)return;
    legs=dockPath(hull(),SKIFF_MOORINGS[i]);
    if(!legs){h.message('船身尚未贴顺 · 向栈台外退半船，沿岸转正再靠');return;}
    target=i;legTime=0;speed=0;h.reset();
  }
  function stepDock(dt){
    const leg=legs[0];legTime+=dt;
    const t=Math.min(1,legTime/leg.duration);place(interpolate(leg.from,leg.to,t));
    if(t<1)return;
    legs.shift();legTime=0;if(legs.length)return;
    const yaw=leg.to.yaw;moor(target,yaw);delete journey.skiffVoyage;
    ashore(target,before.view,true);h.message('已系缆 · '+config.stops[target]);
  }
  function tick(dt){
    if(!active||waiting)return 0;
    if(legs){power=.25;phase+=dt*2;stepDock(dt);return 0;}
    const input=h.controls(),steer=clampAxis(input.steer),forward=clampAxis(input.forward);
    const start=hull(),p={...start};let travelled=0;
    const steps=Math.max(1,Math.ceil(dt/.04)),s=dt/steps;
    for(let i=0;i<steps;i++){
      const desired=forward*(forward<0?2.2:4.8);speed+=(desired-speed)*(1-Math.exp(-s*(forward?1.8:1.1)));
      if(Math.abs(speed)<.015&&!forward)speed=0;
      const yaw=turn(0,p.yaw+steer*s*1.14);
      if(steer&&skiffPoseIsClear(p.x,p.z,yaw))p.yaw=yaw;
      else if(steer)blocked=1;
      if(!speed)continue;
      const n=speed*s,x=p.x+Math.sin(p.yaw)*n,z=p.z+Math.cos(p.yaw)*n;
      if(skiffPoseIsClear(x,z,p.yaw)){p.x=x;p.z=z;travelled+=Math.abs(n);}
      else {speed=0;blocked=1;}
    }
    power+=(Math.min(1,Math.max(Math.abs(forward),Math.abs(steer)*.75))-power)*(1-Math.exp(-dt*4));
    const lastBeat=Math.floor(phase/(Math.PI*2));
    phase+=dt*(forward<-.02?-1:1)*(2.15+power*1.05);
    if((Math.abs(forward)>.08||Math.abs(steer)>.08)&&Math.floor(phase/(Math.PI*2))!==lastBeat)h.sound?.('oar');
    blocked=Math.max(0,blocked-dt);
    place(p);saveTime+=dt;
    if(saveTime>=5&&(travelled>.001||steer||distance(p,journey.skiffVoyage||p)>.03))checkpoint();
    return travelled;
  }
  function pose(f){
    if(!active||waiting||!f.elbR)return;
    const sweep=Math.sin(phase)*power;
    f.upper.rotation.y=.36+sweep*.11;f.upper.rotation.x=.05+.038*Math.cos(phase)*power;
    f.head.rotation.y=-.27;
    if(!oar)frame.traverse(node=>{if(node.userData.part==='艄橹')oar=node;});
    if(!oar)return;
    // The palm stays on the moving handle. Bend the elbow out from the torso
    // using the actual sleeve lengths of the selected traveller.
    const arm=f.armR,fore=f.elbR;
    oar.localToWorld(hand.set(.37,.627,-1.60));
    f.upper.worldToLocal(reach.copy(hand)).sub(arm.position);
    const upperLength=-fore.position.y*arm.scale.y,lowerLength=.284;
    const length=Math.min(upperLength+lowerLength-.0001,Math.max(.02,reach.length()));
    reach.normalize();
    elbow.set(.85,-.45,-.42);elbow.addScaledVector(reach,-elbow.dot(reach)).normalize();
    const along=(upperLength*upperLength+length*length-lowerLength*lowerLength)/(2*length);
    elbow.multiplyScalar(Math.sqrt(Math.max(0,upperLength*upperLength-along*along))).addScaledVector(reach,along);
    arm.quaternion.setFromUnitVectors(down,elbow.normalize());
    arm.worldToLocal(hand).sub(fore.position).normalize();
    fore.quaternion.setFromUnitVectors(down,hand);
  }
  return api;
}
