import {jacketSurface,mapCloth,sewnJacket,solidTrim} from './tailoring.js';
import {points,faces} from './portrait-data.js';

const unpack=(data,Type)=>new Type(Uint8Array.from(atob(data),ch=>ch.charCodeAt(0)).buffer);
const coordinates=Float32Array.from(unpack(points,Int16Array),value=>value/10000),indices=unpack(faces,Uint16Array);
export const schools={daoist:[0x4c5461,0x777f84],temple:[0x91663c,0x694131],wudang:[0x465c69,0xabb4ab],emei:[0x839785,0xd0c7ae],huashan:[0x44546e,0x937a58],kunlun:[0x586877,0xe3dccc],kongtong:[0x73614e,0x433d38],ming:[0x683b38,0xe1a253],beggar:[0x656249,0x96745a]};

export function contour(THREE,rows,segments=24,seam=0){
 const geo=new THREE.LatheGeometry(rows.map(row=>new THREE.Vector2(1,row[0])),segments),pos=geo.attributes.position;
 for(let column=0;column<=segments;column++)for(let ring=0;ring<rows.length;ring++){
  const index=column*rows.length+ring,[height,width,depth,forward=0,lateral=0]=rows[ring],angle=seam+2*Math.PI*column/segments;
  pos.setXYZ(index,lateral+width*Math.sin(angle),height,forward+depth*Math.cos(angle));
 }geo.computeVertexNormals();return geo;
}

export function tailoredArm(THREE,part,color,skin,side,female){
 const size=female?.89:1,section=(tone,rows)=>part(contour(THREE,rows),tone,0,0,0,size,1,size);
 const fabric=(rows,elbow=false)=>{
  const geo=contour(THREE,rows,32,-Math.PI);
  const reach=female?.39:.546;
  mapCloth(geo,'sleeve',y=>(.039-y+(elbow?.26:0))/reach);
  return part(geo,0xffffff,0,0,0,size,1,size);
 };
 const sleeve=fabric([[-.277,.049,.051],[-.242,.051,.055],[-.15,.061,.067],[-.086,.064,.069],[-.035,.06,.066,0,-side*.006],[.014,.047,.056,0,-side*.026],[.036,.022,.031,0,-side*.045],[.04,.002,.003,0,-side*.055]]);
 const wrist=fabric([[-.246,.041,.044],[-.242,.045,.046],[-.227,.044,.046],[-.22,.042,.045],[-.134,.049,.054],[-.045,.052,.055],[.009,.047,.049],[.021,.031,.038]],true);
 const palm=section(skin,[[-.311,.009,.025,.006],[-.300,.015,.031,.004],[-.280,.019,.035],[-.258,.021,.028],[-.232,.018,.024]]);
 const fingers=[-.019,-.004,.011,.026].map((z,i)=>{
  const length=[.032,.042,.045,.039][i];
  return part(new THREE.SphereGeometry(1,12,8),skin,-side*.005,-.3-length*.43,z,
   .009,length*.65,.008,-.08,0,-side*.09);
 });
 const thumb=part(new THREE.SphereGeometry(1,12,8),skin,-side*.014,-.286,.028,.012,.028,.012,-.36,0,-side*.14);
 if(female){
  wrist.dispose();
  const forearm=section(skin,[[-.256,.020,.024],[-.213,.025,.031],[-.14,.033,.041],[-.064,.043,.048],[-.035,.042,.047]]);
  const shortCuff=fabric([[-.091,.053,.056],[-.089,.057,.058],[-.07,.056,.059],[-.035,.054,.057],[.018,.051,.053]],true);
  const binding=section(0x394253,[[-.092,.054,.057],[-.087,.0575,.059]]);
  return [[sleeve],solidTrim([shortCuff,binding,forearm,palm,...fingers,thumb])];
 }
 return [[sleeve],solidTrim([wrist,palm,...fingers,thumb])];
}

// The survey jacket blouses into a high waist and leaves room over the
// shoulder blades for a pack. The scholar's straighter fitted jacket meets
// a split overskirt. Warp all sewn panels together to retain shared seams.
export function fitTravelJacket(T,pieces,style){
 if(style!=='zhou'&&style!=='cheng')return pieces;
 for(const geo of pieces){
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
   const neck=1-T.MathUtils.smoothstep(y,.44,.60);
   const chest=Math.exp(-(((y-.33)/.20)**2));
   if(style==='zhou'){
    const waist=Math.exp(-(((y+.09)/.075)**2));
    pos.setXYZ(i,x*(1+neck*(.12*chest-.088*waist)), y+.087*(1-T.MathUtils.smoothstep(y,-.11,.12)),
     z*(1+neck*(.16*chest+.045-.10*waist)));
   }else{
    const hip=1-T.MathUtils.smoothstep(y,-.105,.11);
    pos.setXYZ(i,x*(1-.073*neck+.245*hip),y+.07*hip,z*(1-.055*neck+.23*hip));
   }
  }
  geo.computeVertexNormals();
 }
 if(style==='cheng'){
  const body=pieces[0],columns=body.parameters.widthSegments+1;
  const start=body.parameters.heightSegments*columns,p=body.attributes.position;
  body.userData.coatHem=Array.from({length:columns},(_,i)=>new T.Vector3().fromBufferAttribute(p,start+i));
 }
 return pieces;
}

// Shoulder slope, sleeve head and elbow overlap are cut as a pair of cloth
// sections. Tea work leaves the forearm bare; the clerk has a weighted cuff.
export function workSleeves(T,part,role,side,color,skin){
 const kitchen=role==='kitchen';
 const shaped=(rows,pleats)=>{const geo=contour(T,rows,36),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(x,z);
   const fold=1+pleats*(.6*Math.cos(7*a+4*y)+.4*Math.cos(4*a-9*y));
   p.setXYZ(i,x*fold,y,z*fold);
  }
  geo.computeVertexNormals();return geo;
 };
 const capRows=kitchen?[
  [-.28,.048,.051,.006],[-.24,.051,.058,.004],[-.18,.056,.066,0],[-.12,.062,.070,-.003],[-.06,.065,.073,-.005],
  [-.018,.063,.072,-.006,-side*.009],[.008,.057,.068,-.008,-side*.022],[.029,.049,.06,-.007,-side*.040],
  [.045,.034,.047,-.006,-side*.06],[.052,.016,.027,-.006,-side*.077],[.053,.004,.008,-.006,-side*.088]
 ]:[
  [-.278,.051,.053,.006],[-.215,.053,.059,.003],[-.15,.056,.065],[-.08,.060,.068,-.004],
  [-.026,.060,.07,-.003,-side*.012],[.005,.053,.064,-.005,-side*.029],[.027,.040,.054,-.006,-side*.049],
  [.043,.024,.037,-.006,-side*.066],[.049,.004,.009,-.005,-side*.084]
 ];
 const sleeve=[part(shaped(capRows,.026),color)];
 const wrist=residentHand(T,part,skin,side,false);
 if(kitchen){
  wrist.push(part(shaped([[-.252,.020,.025,.004],[-.213,.023,.030,.003],[-.16,.032,.041],[-.113,.040,.046],[-.074,.041,.047]],.006),skin));
  const rollTone=new T.Color(color).lerp(new T.Color(0xc6b796),.34).getHex();
  wrist.push(part(shaped([[-.124,.048,.050],[-.119,.057,.058],[-.110,.059,.061],[-.102,.055,.057],
   [-.096,.057,.060],[-.081,.055,.059],[-.068,.049,.053],[-.025,.054,.059],[.021,.048,.052]],.037),rollTone));
 }else{
  const cuff=shaped([[-.242,.052,.055,.003],[-.237,.056,.060,.004],[-.22,.059,.061,.002],
   [-.17,.063,.067,-.005],[-.12,.058,.065,-.007],[-.07,.054,.061,-.004],[-.02,.052,.057],[.019,.048,.052]],.042);
  const pos=cuff.attributes.position;
  for(let i=0;i<pos.count;i++){
   const y=pos.getY(i),bend=1-T.MathUtils.smoothstep(y,-.24,-.115);
   pos.setY(i,y+.025*bend*Math.sin(Math.atan2(pos.getX(i),pos.getZ(i))*side));
  }
  cuff.computeVertexNormals();wrist.push(part(cuff,color));
 }
 return [sleeve,wrist];
}

// A peasant's loose gauntlet ends above a visible wrist. Give each finger
// a knuckle, a relaxed curl and a rounded pad. The pilgrim's right hand is
// sculpted in a second pose around his stave, in the same elbow coordinates.
export function residentHand(T,part,tone,side,grip){
 const skin=[];
 const oval=(center,radii,roll=0)=>skin.push(part(new T.SphereGeometry(1,14,10),tone,...center,...radii,0,0,roll));
 const digit=(points,radii)=>{
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const tube=new T.TubeGeometry(curve,12,1,8,false),v=tube.attributes.position;
  for(let ring=0;ring<=12;ring++){
   const t=ring/12,center=curve.getPointAt(t),at=t*(radii.length-1),i=Math.min(radii.length-2,Math.floor(at));
   const r=T.MathUtils.lerp(radii[i],radii[i+1],at-i);
   for(let j=0;j<=8;j++){const k=ring*9+j,point=new T.Vector3().fromBufferAttribute(v,k).sub(center).multiplyScalar(r).add(center);v.setXYZ(k,...point.toArray());}
  }
  tube.computeVertexNormals();skin.push(part(tube,tone));
  const r=radii.at(-1);oval(points.at(-1),[r,r,r]);
 };
 oval([side*.004,-.254,.001],[.022,.031,.027]);
 if(grip){
  oval([side*.008,-.285,.004],[.022,.040,.037],side*.12);
  for(let i=0;i<4;i++){
   const y=-.271-.013*i;
   digit([[side*.011,y,.029],[side*.001,y-.002,.042],[-side*.016,y-.003,.036],[-side*.024,y-.004,.020]],[.010,.009,.008,.0065]);
  }
  digit([[side*.014,-.265,-.008],[side*.004,-.268,-.023],[-side*.013,-.273,-.012],[-side*.022,-.279,.005]],[.012,.011,.009,.007]);
 }else{
  oval([side*.003,-.281,.002],[.024,.038,.034],-side*.09);
  for(let i=0;i<4;i++){
   const z=.026-i*.016,length=[.040,.043,.039,.03][i],x=side*(.011-.005*i);
   digit([[x,-.297,z],[x+side*.002,-.311,z], [x-side*.004,-.297-length*.76,z+.003],[x-side*.013,-.297-length,z+.006]],[.009,.0095,.0078,.0062]);
  }
  digit([[-side*.010,-.269,.022],[-side*.017,-.283,.036],[-side*.016,-.298,.042],[-side*.011,-.306,.044]],[.012,.010,.0088,.0075]);
 }
 return skin;
}

const pumpOpening=[.024,.034,-.080,.073];
function shoePoint(T,row,angle,side,female,collar=0){
 // Last sections give height, width, heel and toe. Draw in the arch and
 // bring the big-toe side slightly toward the midline on each foot.
 const [y,w,back,front]=row,c=Math.cos(angle),s=Math.sin(angle);
 const waist=1-.20*Math.exp(-((c+.30)**2)/.13)-.12*Math.max(0,-c)+.17*Math.max(0,c);
 return new T.Vector3(w*waist*s-side*.005*Math.max(0,c)**2,
  y+collar*((female?.029:.012)*Math.max(0,-c)**2-(female?.006:0)*Math.max(0,c)),
  (back+front)/2+(front-back)*c/2);
}

export function studentLeg(T,side){
 // The lowest loop is the actual opening of the pump. Its vertices follow
 // the shoe. The four rings above it transfer smoothly back to the shin.
 const ankleLevels=[0,.22,.48,.72,.90],calf=[
  [-.780,.026,.034,-.010],[-.73,.029,.038,-.012],[-.67,.039,.049,-.015],[-.61,.050,.058,-.015],
  [-.57,.053,.060,-.012],[-.535,.050,.057,-.006],[-.495,.044,.052,.002],
  [-.458,.044,.050,.007],[-.432,.049,.054,.011],[-.410,.052,.056,.012],
  [-.389,.054,.057,.009],[-.356,.055,.060,.004],[-.30,.058,.066],
  [-.22,.066,.074],[-.13,.069,.079],[-.04,.075,.088]
 ];
 const rows=[...ankleLevels.map(t=>[-.85+.069*t,.026,.032]),...calf];
 const g=contour(T,rows,40),p=g.attributes.position;
 for(let col=0;col<=40;col++){
  const angle=col*Math.PI/20,rim=shoePoint(T,pumpOpening,angle,side,true,1);
  rim.y-=.875;rim.z+=.025;
  const ankle=new T.Vector3(calf[0][1]*Math.sin(angle),calf[0][0],calf[0][3]+calf[0][2]*Math.cos(angle));
  for(const [ring,t] of ankleLevels.entries()){
   const v=rim.clone().lerp(ankle,t);
   // The instep runs low over the metatarsals before it rises to the ankle.
   v.z=ankle.z+(rim.z-ankle.z)*(1-t)**1.6;
   p.setXYZ(col*rows.length+ring,v.x,v.y,v.z);
  }
 }
 g.computeVertexNormals();
 g.userData.ankleWeights=[1,.94,.67,.30,.08];
 g.userData.rings=rows.length;
 return g;
}

export function footwear(T,part,female,side){
 const leather=female?0x453e39:0x2b2928,welt=female?0x382f2a:0x383431;
 const pieces=[],point=(row,angle,collar=0)=>shoePoint(T,row,angle,side,female,collar);
 function loft(rows,tone,shape){
  const geo=contour(T,rows.map(([y])=>[y,1,1]),40),p=geo.attributes.position;
  for(let i=0;i<=40;i++)for(let j=0;j<rows.length;j++){
   const angle=i*Math.PI/20;
   const v=shape(rows[j],angle,j);
   p.setXYZ(i*rows.length+j,v.x,v.y,v.z);
  }
  geo.computeVertexNormals();pieces.push(part(geo,tone));
 }
 const heel=[[-.035,.001,-.060,-.058],[-.035,female?.025:.033,-.088,-.024],
  [-.032,female?.026:.034,-.09,-.022],[female?-.009:-.014,.035,-.091,-.018]];
 loft(heel,0x302b28,(row,angle)=>point(row,angle));
 const sole=[[-.033,.001,-.057,.100],[-.035,.045,-.089,.151],[-.031,.047,-.091,.154],
  [-.024,.048,-.092,.155],[-.021,.047,-.090,.153]];
 loft(sole,welt,(row,angle)=>{
  const v=point(row,angle);
  const arch=1-smoothstep((v.z+.015)/.082),toe=smoothstep((v.z-.127)/.026);
  v.y+=arch*(female?.025:.016)+toe*.005;
  return v;
 });
 const upper=[[-.023,.047,-.091,.153],[-.016,.049,-.092,.154],[-.003,.050,-.092,.151],
  [.009,.047,-.090,.143],female?[.016,.041,-.086,.122]:[.022,.045,-.088,.124],
  female?[.023,.035,-.082,.075]:[.038,.040,-.084,.094],
  female?pumpOpening:[.054,.036,-.078,.047]];
 function upperPoint(row,angle,j){
  const v=point(row,angle,(j/(upper.length-1))**2);
  const arch=1-smoothstep((v.z+.015)/.082);
  v.y+=arch*(female?.025:.016)*(1-j/(upper.length-1))**2;
  return v;
 }
 loft(upper,leather,upperPoint);
 const last=upper.length-1;
 const rim=Array.from({length:40},(_,i)=>upperPoint(upper[last],i*Math.PI/20,last));
 function seam(points,tone,radius,closed=false){
  const curve=new T.CatmullRomCurve3(points,closed);
  pieces.push(part(new T.TubeGeometry(curve,closed?40:12,radius,5,closed),tone));
 }
 seam(rim,female?0x362e2a:0x242322,.0018,true);
 if(!female){
  const tongue=contour(T,[[.031,.032,.053,.029],[.042,.029,.045,.016],
   [.060,.025,.033,.004],[.069,.020,.026,-.008],[.069,.001,.001,-.008]],32);
  pieces.push(part(tongue,leather));
  for(let n=0;n<3;n++){
   const y=.041+n*.005,z=.061-n*.012;
   for(const hand of [-1,1])seam([new T.Vector3(hand*.019,y,z),
    new T.Vector3(0,y+.003,z-.004),new T.Vector3(-hand*.019,y+.006,z-.009)],0x4a4340,.0014);
  }
 }
 return pieces;
}

function smoothstep(value){
 const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);
}

export function portrait(THREE,part,look,skin,hair){
 const mesh=new THREE.BufferGeometry(),female=look.player==='f'||look.school==='emei';
 const width=female?.94:1.02,shape=coordinates.slice();
 for(let i=0;i<shape.length;i+=3){shape[i]*=width*(female&&shape[i+1]<-.045?.96:1);if(look.player){const blend=Math.max(0,Math.min(1,(shape[i+1]-.033)/.053));shape[i]*=1-.14*blend;shape[i+1]-=.018*blend;shape[i+2]*=1-.13*blend;}}
 mesh.setAttribute('position',new THREE.BufferAttribute(shape,3));mesh.setIndex(new THREE.BufferAttribute(indices,1));mesh.computeVertexNormals();mesh.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(shape.length/3*2),2));
 const result=[part(mesh,skin)],colors=mesh.attributes.color,lip=new THREE.Color(female?0xa65e58:0x975f55);
 const complexion=new THREE.Color(skin),flush=new THREE.Color(female?0xca8279:0xb97c67),mixed=new THREE.Color();
 for(let i=0;i<colors.count;i++){const offset=i*3,x=shape[offset],y=shape[offset+1],z=shape[offset+2];if(z<.048)continue;
  const cheek=Math.exp(-((Math.abs(x)-.052)**2/.00055+(y+.035)**2/.00035)),mouth=Math.exp(-((x/.027)**4+((y+.067)/.007)**2))*Math.max(0,Math.min(1,(z-.085)/.014));mixed.copy(complexion).lerp(flush,.32*cheek).lerp(lip,.67*mouth);colors.setXYZ(i,mixed.r,mixed.g,mixed.b);}
 const oval=(tone,x,y,z,w,h,d,tilt=0)=>part(new THREE.SphereGeometry(1,16,10),tone,x,y,z,w,h,d,0,0,tilt);
 for(const side of [-1,1])result.push(oval(0xddd1c0,side*.0375*width,-.002,.079,.015,.012,.014),oval(hair,side*.039*width,.021,.102,.019,.003,.003,-side*.10));
 if(look.player){const cap=new THREE.SphereGeometry(1,40,20,0,2*Math.PI,0,Math.PI/2),pos=cap.attributes.position;
  const surface=(angle,t)=>{const front=(Math.cos(angle)+1)/2,edge=(female?2.55-1.42*front**3:2.12-1.02*front**2)+front*.13*Math.sin(2*angle+.4),theta=t*edge,wave=Math.sin(theta),sweep=Math.sin(angle-.5)*wave,lock=.002*Math.cos(23*angle+3*t)*wave;return new THREE.Vector3((.104+lock)*Math.sin(angle)*wave-.009*(1-t),.022+(.13-.012*sweep)*Math.cos(theta),-.005+(.118+lock)*Math.cos(angle)*wave);};
  for(let i=0;i<pos.count;i++){const point=surface(Math.atan2(pos.getX(i),pos.getZ(i)),Math.acos(Math.min(1,Math.max(0,pos.getY(i))))/(Math.PI/2));pos.setXYZ(i,point.x,point.y,point.z);}cap.computeVertexNormals();result.push(part(cap,hair));
  for(let strand=0;strand<27;strand++){const angle=strand*2*Math.PI/27,curve=new THREE.CatmullRomCurve3(Array.from({length:8},(_,step)=>{const t=.19+step*.109;return surface(angle+.58*(1-t),t).multiplyScalar(1.007);}));result.push(part(new THREE.TubeGeometry(curve,8,.00125,4,false),strand%3===0?0x44352d:0x312820));}
  if(female){result.push(oval(0x302622,0,-.061,-.093,.063,.067,.049),oval(0x524036,.006,-.071,-.12,.05,.045,.027,-.35));}}
 return result;
}

export function garments(THREE,part,look,color,skin){
 const shell=(tone,rows,depth)=>part(new THREE.LatheGeometry(rows.map(([r,y])=>new THREE.Vector2(r,y)),32),tone,0,0,0,1,1,depth);
 const box=(tone,x,y,z,w,h,d,angle=0)=>part(new THREE.BoxGeometry(w,h,d),tone,x,y,z,1,1,1,0,0,angle);
 const oval=(tone,x,y,z,w,h,d,angle=0)=>part(new THREE.SphereGeometry(1,16,10),tone,x,y,z,w,h,d,0,0,angle);
 if(look.player){const female=look.player==='f';
  const surface=jacketSurface(female),body=sewnJacket(THREE,part,female,surface);
  if(female){
   body.push(shell(0x303440,[[.154,.194],[.156,.203],[.152,.226]],.78));
   // The flat sling crosses the wearer's chest and returns across her back.
   const leather=0x694735,edge=0x4c372e;
   // Sample the same sewn surface as the blouse. Over the crest of the
   // shoulder the leather needs clearance upwards as well as outwards.
   function onShirt(angle,y){
    const at=(a,h)=>new THREE.Vector3(...surface(a,h));
    const point=at(angle,y),along=at(angle+.004,y).sub(at(angle-.004,y));
    const up=at(angle,y+.001).sub(at(angle,y-.001));
    return point.addScaledVector(along.cross(up).normalize(),.0045);
   }
   const v=(x,y,z)=>new THREE.Vector3(x,y,z);
   const path=new THREE.CatmullRomCurve3([
    ...[[2.17,.521],[1.90,.537],[1.57,.541],[1.27,.537],[1.04,.526],[.82,.511],
     [.70,.488],[.66,.452],[.69,.385],[.55,.303],[.20,.225]]
     .map(([a,h])=>onShirt(a,h)),
    v(-.050,.162,.122),v(-.113,.119,.115),v(-.155,.070,.091),v(-.225,.071,-.068),
    v(-.149,.108,-.092),v(-.084,.169,-.113),
    ...[[-2.72,.222],[-2.98,.303],[2.95,.377],[2.63,.455],[2.38,.501]]
     .map(([a,h])=>onShirt(a,h))
   ],true);
   const strap=new THREE.PlaneGeometry(1,1,1,64),sp=strap.attributes.position;
   for(let i=0;i<=64;i++){
    const v=path.getPointAt(i/64),tangent=path.getTangentAt(i/64);
    const outward=new THREE.Vector3(v.x*.6,Math.max(0,v.y-.47)*3,v.z).normalize();
    const across=new THREE.Vector3().crossVectors(outward,tangent).normalize().multiplyScalar(.010);
    for(let j=0;j<2;j++){const point=v.clone().addScaledVector(across,j?1:-1);sp.setXYZ(i*2+j,point.x,point.y,point.z);}
   }
   strap.computeVertexNormals();body.push(part(strap,leather));
   const underside=strap.clone(),si=underside.index.array;
   for(let k=0;k<si.length;k+=3)[si[k+1],si[k+2]]=[si[k+2],si[k+1]];
   underside.computeVertexNormals();body.push(part(underside,edge));
   const bagWidth=.203,bagHeight=.188,r=.012,hw=bagWidth/2,hh=bagHeight/2;
   const outline=new THREE.Shape();
   outline.moveTo(-hw+r,-hh);outline.lineTo(hw-r,-hh);outline.quadraticCurveTo(hw,-hh,hw,-hh+r);
   outline.lineTo(hw,hh-r);outline.quadraticCurveTo(hw,hh,hw-r,hh);outline.lineTo(-hw+r,hh);
   outline.quadraticCurveTo(-hw,hh,-hw,hh-r);outline.lineTo(-hw,-hh+r);outline.quadraticCurveTo(-hw,-hh,-hw+r,-hh);
   const bagShell=new THREE.ExtrudeGeometry(outline,{depth:.041,bevelEnabled:true,bevelSize:.003,
    bevelThickness:.003,bevelSegments:2,curveSegments:5});
   bagShell.setIndex(Array.from({length:bagShell.attributes.position.count},(_,i)=>i));
   const mount=(geo,tone)=>part(geo,tone,-.193,-.021,.008,1,1,1,0,-1.17,.035);
   body.push(mount(bagShell,edge));
   // A curved front gives the photographed flap a raised edge and keeps
   // the gusset visible as the visitor turns away from the camera.
   const panel=new THREE.PlaneGeometry(1,1,24,28);
   mapCloth(panel,'satchel',y=>.5-y);
   const pos=panel.attributes.position;
   for(let i=0;i<pos.count;i++){
    const u=pos.getX(i),v=.5-pos.getY(i),y=(.5-v)*bagHeight;
    const inset=Math.max(0,Math.abs(y)-hh+r);
    const width=hw-r+Math.sqrt(Math.max(0,r*r-inset*inset));
    const dome=(1-4*u*u)*Math.sin(Math.PI*v);
    const flap=1-smoothstep((v-.46-.035*Math.cos(2*Math.PI*u))/.04);
    pos.setXYZ(i,u*2*width,y,.0445+.004*dome+.004*flap);
   }
   panel.computeVertexNormals();body.push(mount(panel,0xffffff));
  }
  return solidTrim(body);
 }
 const trim=schools[look.school][1],pieces=[];
 if(['daoist','wudang','kunlun','huashan','emei'].includes(look.school))pieces.push(shell(trim,[[.245,look.school==='kunlun'?.31:.42],[.251,.46],[.20,.51],[.084,.559]],.81));
 if(look.school==='emei')pieces.push(box(trim,-.12,.25,.14,.034,.40,.014,-.18));
 if(look.school==='temple'||look.school==='kongtong')pieces.push(box(trim,-.035,.28,.146,look.school==='temple'?.074:.047,.53,.017,-.48));
 if(look.school==='ming')pieces.push(box(trim,0,.33,.153,.115,.024,.014));
 if(look.school==='beggar')for(const [x,y] of [[-.10,.25],[.095,.1],[-.07,.42]])pieces.push(box(trim,x,y,.14,.066,.059,.012,x));
 return pieces;
}

// Garment sections are in local metres above the hip. The crossed facings
// and the sash sample the same surface as the cloth, including its folds.
export function residentRobe(T,part,look,color){
 const female=look.school==='emei'||/师姐|师妹|娘|妇|沈姨|温如/.test(look.role||'');
 const rows=[[-.132,.191,.148],[-.086,.194,.153],[.016,.17,.134],[.103,.153,.125],[.19,.159,.128],
  [.292,.183,.145],[.386,.194,.151],[.456,.205,.136],[.49,.195,.111],[.524,.151,.095],
  [.556,.106,.076],[.573,.069,.060],[.588,.058,.054]];
 const work=look.role==='沈姨'?'kitchen':look.role==='阿简'?'scribe':null;
 if(work){
  // Carry the slope down from the neck over the deltoid. The tea apron
  // sits over a rounded work jacket; the clerk wears a narrow long robe.
  for(const row of rows){
   const [y]=row,shoulder=Math.exp(-(((y-.473)/.071)**2));
   row[1]*=1-(work==='kitchen'?.12:.16)*shoulder;
   row[2]*=1+(work==='kitchen'?.09:-.05)*Math.exp(-(((y-.30)/.22)**2));
  }
 }
 const w=female?.92:1,parts=[],shade=new T.Color(color);
 const accent=schools[look.school]?.[1]||0xb4a48b;
 const lining=shade.clone().lerp(new T.Color(accent),.59).getHex();
 const under=shade.clone().multiplyScalar(.44).getHex();
 function surface(angle,y,lift=0){
  let k=1;while(k<rows.length-1&&rows[k][0]<y)k++;
  const [ay,ax,az]=rows[k-1],[by,bx,bz]=rows[k],t=T.MathUtils.clamp((y-ay)/(by-ay),0,1);
  const ease=(1-T.MathUtils.smoothstep(y,.38,.545)),fold=ease*(.0028*Math.cos(angle*11+y*4)+.0016*Math.cos(angle*17-y*7));
  return [Math.sin(angle)*(T.MathUtils.lerp(ax,bx,t)*w+fold+lift),y,
   Math.cos(angle)*(T.MathUtils.lerp(az,bz,t)+fold+lift)-.005];
 }
 function grid(cols,levels,point,tone){
  const v=[],uv=[],ix=[];
  for(let j=0;j<=levels;j++)for(let i=0;i<=cols;i++){
   v.push(...point(i/cols,j/levels));uv.push(i/cols,j/levels);
   if(j&&i){const k=j*(cols+1)+i;ix.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
  parts.push(part(geo,tone));
 }
 grid(48,32,(u,t)=>surface(u*Math.PI*2,-.132+.720*t),color);
 const trim=(start,finish,from,to,width,lift,tone)=>{
  // Traverse from hem to collar for outward normals on both front panels.
  grid(4,36,(u,t)=>{
   const y=T.MathUtils.lerp(finish,start,t);
   const angle=T.MathUtils.lerp(to,from,t)+(u-.5)*width;
   return surface(angle,y,lift+.0014*Math.sin(Math.PI*u));
  },tone);
 };
 trim(.585,.31,1.42,-.24,.35,.003,lining);
 trim(.585,.095,-1.42,1.38,.42,.0045,lining);
 trim(.585,.095,-1.60,1.20,.045,.006,under);
 const belt=(bottom,top,margin,tone)=>grid(48,4,(u,t)=>{
  const a=u*2*Math.PI,tilt=.01*Math.sin(a+.7);
  return surface(a,T.MathUtils.lerp(bottom,top,t)+tilt,margin+.002*Math.sin(Math.PI*t));
 },tone);
 belt(.064,.122,.009,under);belt(.076,.084,.012,lining);belt(.10,.106,.012,lining);
 return parts;
}

export function wovenMaterial(T,base){
 const size=128,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const warp=Math.cos(x*Math.PI/2),weft=Math.cos(y*Math.PI/2);
  const yarn=((x>>2)+(y>>2))%2?warp:weft;
  const fleck=Math.sin(x*127.1+y*311.7)*43758.5453;
  const value=Math.round(224+17*yarn+7*(fleck-Math.floor(fleck))+
   4*Math.sin(2*Math.PI*(x+2*y)/size));
  const i=4*(y*size+x);data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
 }
 const tex=new T.DataTexture(data,size,size);tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
 tex.repeat.set(6,4);tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;
 const cloth=base.clone();cloth.map=tex;cloth.roughness=.94;cloth.bumpMap=tex;cloth.bumpScale=.00016;return cloth;
}
