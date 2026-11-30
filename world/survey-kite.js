// A fictional bamboo survey kite for exploring the mountain skyline.
export function surveyKite(T){
  const craft=new T.Group();craft.name='road:survey-kite';
  const amber=new T.MeshStandardMaterial({color:0xbd965d,roughness:.76});
  const ivory=new T.MeshStandardMaterial({color:0xe1cea1,side:T.DoubleSide,roughness:.95});
  const green=new T.MeshStandardMaterial({color:0x476663,side:T.DoubleSide,roughness:.9});
  const red=new T.MeshStandardMaterial({color:0x973f2f,side:T.DoubleSide,roughness:.9});
  const cord=new T.MeshStandardMaterial({color:0x665137,roughness:1});
  function mesh(geo,mat,position){
    const o=new T.Mesh(geo,mat);if(position)o.position.set(...position);
    o.castShadow=o.receiveShadow=true;craft.add(o);return o;
  }
  function strut(from,to,r,mat=amber){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),d=b.clone().sub(a);
    const m=mesh(new T.CylinderGeometry(r*.88,r,d.length(),7),mat);
    m.position.copy(a.add(b).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
  }
  function panel(vertices,mat){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices.flat(),3));
    g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();mesh(g,mat);
  }
  // Cambered leading edge and scalloped trailing panels taper towards each wingtip.
  for(const side of [-1,1]){
    const spans=[0,.72,1.52,2.25,2.90,3.48,3.92],lead=[],trail=[],spar=[];
    for(const x of spans){
      const t=x/3.92,deck=1.69+.35*Math.sin(Math.PI*t)-.09*t;
      const z=.93-1.08*t*t,tail=-1.25+.37*t+.68*t*t;
      lead.push([side*x,deck,z]);trail.push([side*x,deck-.19,Math.min(z-.06,tail)]);spar.push([side*x,deck+.08,z*.62+Math.min(z-.06,tail)*.38]);
    }
    for(let i=1;i<spans.length;i++){
      const j=i-1;panel([lead[j],lead[i],spar[i],spar[j]],i===5?red:green);
      panel([spar[j],spar[i],trail[i],trail[j]],i%3===0?green:ivory);
      strut(lead[j],lead[i],.044);strut(spar[j],spar[i],.026);strut(lead[j],trail[j],.027);
    }
    strut([side*.24,.46,-.18],lead[4],.018,cord);strut([side*.24,.46,-.18],trail[4],.018,cord);
    strut([side*.30,.32,-.8],[side*.3,1.68,.58],.052);
    strut([side*.30,.32,-.8],[side*.29,.39,1.46],.058);
    const a=[0,.80,-2.23],b=[side*1.36,.91,-2.99],c=[side*1.22,.80,-3.34],d=[0,.72,-2.91];
    panel([a,b,c,d],green);strut(a,b,.038);strut(d,c,.032);
    strut([side*.3,.39,1.46],[0,.83,-2.85],.047);
  }
  mesh(new T.BoxGeometry(.65,.105,.51),amber,[0,.55,-.05]);
  strut([-.38,.26,.60],[.38,.26,.60],.053);
  strut([0,.75,-2.85],[0,1.41,-3.17],.033);
  panel([[0,.78,-2.05],[0,1.4,-3.17],[0,.98,-3.2],[0,.77,-2.86]],red);
  return craft;
}

export function airSurvey(T,root,on,h){
  const craft=surveyKite(T),{P,journey}=h;
  const savedX=journey.kiteMooring;
  craft.position.set(Number.isFinite(savedX)?Math.max(-790,Math.min(790,savedX)):-16,.06,Number.isFinite(savedX)?0:3.3);
  craft.rotation.y=Math.PI/2;root.add(craft);
  const post=craft.position.clone().add(new T.Vector3(0,1.15,-1.1));
  let flying=false,landing=false,wanted=18,heading=craft.rotation.y,elapsed=0,before=null,targetX=0,bank=0;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  on('roads:launch-kite',post,3.2,'乘木鸢巡山',()=>{
    if(flying||P.mode!=='walk')return;
    before=P.view;flying=true;landing=false;elapsed=0;wanted=18;bank=0;heading=craft.rotation.y;
    h.reset();P.view='third';P.mode='flight';P.pitch=-.23;P.yaw=heading+Math.PI+.28;P.vel.set(0,0,0);
    h.message('木鸢起飞 · 左右转向，前推爬升，后拉下降');
  });
  function land(){
    if(!flying||landing)return;
    targetX=clamp(craft.position.x+Math.sin(heading)*9,-790,790);
    landing=true;h.message('正在驿道降落');
  }
  function tick(dt){
    if(!flying)return;
    const p=craft.position,oldHeading=heading;elapsed+=dt;
    if(landing){
      const dx=targetX-p.x,dz=-p.z,d=Math.hypot(dx,dz);
      if(d>.35){
        const advance=Math.min(d,dt*14);p.x+=advance*dx/d;p.z+=advance*dz/d;
        heading+=clamp(Math.atan2(Math.sin(Math.atan2(dx,dz)-heading),Math.cos(Math.atan2(dx,dz)-heading)),-dt*1.3,dt*1.3);
      }
      p.y=Math.max(d>1?Math.min(14,d*.72+.25):.06,p.y-dt*8.5);
      bank*=Math.exp(-dt*4);
      if(d<1&&p.y<=.061){
        p.set(targetX,.06,0);craft.rotation.set(0,heading,0);post.set(targetX,1.2,-1.1);flying=false;landing=false;
        journey.kiteMooring=targetX;P.mode='walk';P.view=before;P.pos.set(targetX,.02,-1.9);P.camY=P.pos.y;P.vel.set(0,0,0);P.onG=true;
        h.reset();h.arrive();h.sound('arrive');h.message('木鸢已停稳 · 已回到驿道');return;
      }
    }else{
      const {steer,forward}=h.controls(),speed=Math.min(22,elapsed*5.5);
      // The bounded route follows the valley. At a valley wall the wind turns
      // the craft back along the ridge rather than letting it clip the distant scenery.
      let desired=heading+steer*dt*.96;
      let dx=Math.sin(desired),dz=Math.cos(desired);
      if(p.x>774&&dx>0||p.x< -774&&dx<0)dx=-dx;
      if(p.z>17&&dz>0||p.z< -31&&dz<0)dz=-dz;
      const adjusted=Math.atan2(dx,dz);
      heading+=clamp(Math.atan2(Math.sin(adjusted-heading),Math.cos(adjusted-heading)),-dt*1.25,dt*1.25);
      p.x=clamp(p.x+Math.sin(heading)*speed*dt,-795,795);p.z=clamp(p.z+Math.cos(heading)*speed*dt,-43,28);
      const safeHeight=10+Math.max(0,-p.z-3)*.66;
      wanted=clamp(wanted+forward*dt*11,safeHeight,96);
      p.y+=clamp(wanted-p.y,-dt*9,dt*10);bank+=(steer*.26-bank)*Math.min(1,dt*3.5);
    }
    craft.rotation.set(0,heading,bank,'YXZ');
    P.avYaw=heading;P.yaw+=Math.atan2(Math.sin(heading-oldHeading),Math.cos(heading-oldHeading));
    P.pos.copy(p);P.camY=p.y;
  }
  return {tick,land,get active(){return flying;},get label(){return landing?'正在驿道降落':'木鸢巡山 · 高度 '+Math.round(craft.position.y)+' 米';}};
}
