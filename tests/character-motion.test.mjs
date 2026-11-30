import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../three.module.min.js';
import {footwear,fitTravelJacket} from '../characters/wardrobe.js';
import {sewnJacket} from '../characters/tailoring.js';
import {createFigureMotion,footCycle,visitorFootCycle} from '../characters/motion.js';
globalThis.__SHANSI_THREE=T;
const {mergeGeometries}=await import('../vendor/BufferGeometryUtils.js');
const motion=createFigureMotion(T,{merge:mergeGeometries,floor:()=>0});
function figure(player,style){
 const g=new T.Group(),upper=new T.Group(),head=new T.Group(),feet=new T.Group(),mat=new T.MeshStandardMaterial({vertexColors:true});
 const piece=()=>new T.Mesh(new T.BoxGeometry(.1,.1,.1),mat),limb=()=>{const a=new T.Group();a.add(piece());return a;};
 const armL=limb(),armR=limb(),elbL=limb(),elbR=limb();armL.add(elbL);armR.add(elbR);head.add(piece());upper.add(piece(),head,armL,armR);feet.add(piece(),piece());
 const profile=player==='f'?Array.from({length:15},(_,i)=>new T.Vector2(.25-.072*i/14,.32+.68*i/14)):
  [new T.Vector2(.24,.02),new T.Vector2(.22,.45),new T.Vector2(.178,1)];
 const skirt=new T.Mesh(new T.LatheGeometry(profile,20),mat);g.add(upper,skirt,feet);
 if(style==='cheng'){
  const panels=fitTravelJacket(T,sewnJacket(T,geo=>geo,false),style);
  upper.userData.coatHem=panels[0].userData.coatHem;
  panels.forEach(geometry=>geometry.dispose());
 }
 const f={player,style,g,upper,head,feet,skirt,armL,armR,elbL,elbR,sit:0,bow:0,palms:0,swing:0,bob:0,moving:false};return motion.attach(f,0x6a4a5c);
}
test('two-bone solver keeps bone lengths and finite values at reachable and unreachable targets',()=>{
 for(const target of [[0,.08,0],[.1,.12,.4],[-.15,.08,.3],[0,-2,0],[0,.9,0]]){
  const hip=new T.Vector3(.1,.9,0),r=motion.solve(hip,new T.Vector3(...target),new T.Vector3(0,0,1));
  assert(Math.abs(r.knee.distanceTo(hip)-.42)<1e-8);assert(Math.abs(r.end.distanceTo(r.knee)-.41)<1e-8);
  assert(r.end.toArray().every(Number.isFinite));
 }
});
test('step stays on the ground in stance and has continuous lift at phase boundaries',()=>{
 for(const u of [0,.2,.519])assert.equal(footCycle(u*Math.PI*2,1.4).lift,0);
 for(const u of [.52,1]){const a=footCycle((u-1e-6)*Math.PI*2,1.4),b=footCycle((u+1e-6)*Math.PI*2,1.4);assert(Math.abs(a.z-b.z)<1e-5);assert(Math.abs(a.lift-b.lift)<1e-5);assert(Math.abs(a.pitch-b.pitch)<1e-5);}
 assert(footCycle(.76*Math.PI*2,1.4).lift>.1);
});
for(const speed of [1.15,3.1])test(`planted feet hold their world position at ${speed} m/s`,()=>{
 const f=figure(),prior=new Map();motion.step(f,1/60);let maxSlip=0,checked=0;
 for(let j=0;j<240;j++){f.g.position.z+=speed/60;f.moving=true;motion.step(f,1/60);motion.pose(f);f.g.updateMatrixWorld(true);
  for(const l of f.motion.legs){if(!l.anchor||f.motion.blend<.99)continue;const world=l.foot.getWorldPosition(new T.Vector3()),p=prior.get(l.anchor);
   if(p){maxSlip=Math.max(maxSlip,Math.hypot(world.x-p.x,world.z-p.z));checked++;}else prior.set(l.anchor,world.clone());}
 }
 assert(checked>100);assert(maxSlip<.012,`stance drift ${maxSlip}`);motion.dispose(f);
});
test('sitting spreads the lap without moving the waist seam or generating invalid normals',()=>{
 const f=figure();motion.step(f,1/60);f.sit=1;motion.pose(f);assert.equal(f.skirt.morphTargetInfluences[0],1);
 assert.equal(f.skirt.scale.y,1);assert(Math.abs(f.upper.position.y-.5)<1e-6);assert.equal(f.motion.mesh.skeleton.bones.length,7);
 const g=f.skirt.geometry,p=g.attributes.position,m=g.morphAttributes.position[0];
 let maxWidth=0;for(let i=0;i<p.count;i++){maxWidth=Math.max(maxWidth,Math.abs(p.getX(i)+m.getX(i)));if(p.getY(i)>.99)assert(Math.abs(p.getY(i)+m.getY(i)-.5)<1e-6);}
 assert(maxWidth>.24&&maxWidth<.65);for(const a of g.morphAttributes.normal)assert([...a.array].every(Number.isFinite));motion.dispose(f);
});
test('teleporting resets anchors instead of producing a high-speed stride',()=>{
 const f=figure();motion.step(f,1/60);f.moving=true;f.g.position.z=50;motion.step(f,1/60);motion.pose(f);
 assert.equal(f.motion.speed,0);assert.equal(f.motion.blend,0);assert(f.motion.legs.every(l=>!l.anchor));motion.dispose(f);
});
test('cloth weights stay normalized through stopping and lowering into a seat',()=>{
 const f=figure();motion.step(f,1/60);
 for(let i=0;i<=100;i++){f.sit=i/100;f.motion.blend=1;f.motion.phase=i*.11;motion.pose(f);
  const w=f.skirt.morphTargetInfluences;assert(w.every(v=>v>=0&&v<=1));assert(w.reduce((a,b)=>a+b,0)<=1+1e-8);
 }
 motion.dispose(f);
});
test('replacing a figure releases its own geometry and skeleton without disposing shared materials',()=>{
 const f=figure(),geometries=[f.motion.mesh.geometry,...f.motion.owned];let released=0,materials=0;
 for(const g of geometries)g.addEventListener('dispose',()=>released++);
 f.skirt.material.addEventListener('dispose',()=>materials++);
 f.motion.mesh.skeleton.computeBoneTexture();const texture=f.motion.mesh.skeleton.boneTexture;let textureReleased=0;texture.addEventListener('dispose',()=>textureReleased++);
 motion.dispose(f);motion.dispose(f);
 assert.equal(released,geometries.length);assert.equal(textureReleased,1);assert.equal(materials,0);
});

test('bench rest keeps uncrossed feet on the floor and cloth clear of the seat',()=>{
 const f=figure();motion.step(f,1/60);f.sit=1;f.bench=1;motion.pose(f);f.g.updateMatrixWorld(true);
 for(const l of f.motion.legs){
  assert(Math.abs(l.foot.position.y-.075)<1e-8);
  assert.equal(Math.sign(l.foot.position.x),l.side);
  assert(l.foot.position.z>.4);assert(Math.abs(l.foot.rotation.y)<1e-8);
  const hip=l.hip.getWorldPosition(new T.Vector3()),knee=l.shin.getWorldPosition(new T.Vector3()),ankle=l.ankle.getWorldPosition(new T.Vector3());
  assert(Math.abs(hip.y-.58)<1e-8);assert(Math.abs(hip.distanceTo(knee)-.42)<1e-8);assert(Math.abs(knee.distanceTo(ankle)-.41)<1e-8);
 }
 const g=f.skirt.geometry,p=g.attributes.position,m=g.morphAttributes.position[15];let draped=0;
 for(let i=0;i<p.count;i++){
  const y=p.getY(i)+m.getY(i),z=p.getZ(i)+m.getZ(i);
  if(y<.5){assert(z>.28,`cloth behind bench edge at ${y}, ${z}`);draped++;}
  if(p.getY(i)>.99)assert(Math.abs(y-f.upper.position.y)<1e-6);
 }
 assert(draped>0);assert(f.elbL.rotation.x<-.3&&f.elbR.rotation.x<-.3);motion.dispose(f);
});
test('bench morphs stay finite and normalized while sitting down and rising',()=>{
 const f=figure();motion.step(f,1/60);f.bench=1;
 for(let i=0;i<=100;i++){f.sit=i/100;f.motion.blend=1;motion.pose(f);const w=f.skirt.morphTargetInfluences;
  assert(w.every(v=>Number.isFinite(v)&&v>=0&&v<=1));assert(w.reduce((a,b)=>a+b,0)<=1+1e-8);
  for(const l of f.motion.legs)assert(l.foot.position.toArray().every(Number.isFinite));
 }
 for(const a of f.skirt.geometry.morphAttributes.normal)assert([...a.array].every(Number.isFinite));motion.dispose(f);
});

test('visitor walk rolls from heel to flat sole to toe before lifting',()=>{
 const cycle=u=>visitorFootCycle(u*2*Math.PI,1.18);
 assert(cycle(0).pitch<0 && cycle(0).stance);
 assert.equal(cycle(.23).pitch,0);
 assert(cycle(.55).pitch>.3 && cycle(.55).stance);
 assert(cycle(.77).lift>.065 && !cycle(.77).stance);
 for(const u of [0,.58,1]){
  const a=cycle(u-.000001),b=cycle(u+.000001);
  for(const k of ['z','lift','pitch'])assert(Math.abs(a[k]-b[k])<.00001);
 }
});

test('both visitors transfer weight over the supporting shoe and keep the sole planted',()=>{
 for(const player of ['m','f']){
  const f=figure(player),checks={left:0,right:0,toe:0},point=new T.Vector3();
  let slip=0,heightError=0;
  motion.step(f,1/60);
  for(let i=0;i<165;i++){
   f.g.position.z+=1.45/60;f.moving=true;motion.step(f,1/60);motion.pose(f);f.g.updateMatrixWorld(true);
   if(f.motion.blend<.99)continue;
   for(const [j,leg] of f.motion.legs.entries()){
    const phase=(f.motion.phase/(2*Math.PI)+j*.5)%1;
    if(phase<.19||phase>.55||!leg.anchor)continue;
    const toe=phase>.38,offset=toe?.142:0;
    leg.foot.localToWorld(point.set(0,-.035,offset));
    slip=Math.max(slip,Math.abs(point.z-leg.anchor.z-offset));
    heightError=Math.max(heightError,Math.abs(point.y));
    if(toe)checks.toe++;
    if(phase>.20&&phase<.29){
     assert.equal(Math.sign(f.upper.position.x),leg.side);
     checks[j?'right':'left']++;
    }
   }
  }
  assert(Object.values(checks).every(count=>count>6));
  assert(slip<.014,`foot slip ${slip}`);
  assert(heightError<.014,`sole height ${heightError}`);
  motion.dispose(f);
 }
});

test('walking skirt covers both knees and the trailing shin at full travel speed',()=>{
 const f=figure('f'),p=f.skirt.geometry.attributes.position,rest=p.array.slice();
 const skin=f.motion.mesh,point=new T.Vector3(),rings=15;
 const min=new Float32Array(rings),max=new Float32Array(rings);
 motion.step(f,1/24);f.moving=true;
 let samples=0;
 for(let step=0;step<50;step++){
  f.g.position.z+=5.1/24;motion.step(f,1/24);motion.pose(f);f.g.updateMatrixWorld(true);
  min.fill(Infinity);max.fill(-Infinity);
  for(let i=0;i<p.count;i++){
   const r=i%rings;min[r]=Math.min(min[r],p.getZ(i));max[r]=Math.max(max[r],p.getZ(i));
  }
  for(let i=0;i<skin.geometry.attributes.position.count;i+=5){
   skin.getVertexPosition(i,point);
   if(point.y<=p.getY(0)||point.y>.75)continue;
   let r=0;while(p.getY(r+1)<point.y)r++;
   const t=(point.y-p.getY(r))/(p.getY(r+1)-p.getY(r));
   assert(point.z>=min[r]*(1-t)+min[r+1]*t-.006);
   assert(point.z<=max[r]*(1-t)+max[r+1]*t+.006);samples++;
  }
 }
 assert(samples>1000);
 f.sit=1;f.bench=1;motion.pose(f);assert.deepEqual(p.array,rest);
 motion.dispose(f);
});


test('standing traveller rests over the turned-out back shoe with both soles grounded',()=>{
 const f=figure('m'),[back,front]=f.motion.legs;
 assert(back.foot.position.z<front.foot.position.z-.19);
 assert(back.foot.rotation.y<-.85&&Math.abs(front.foot.rotation.y)<.15);
 const middle=(back.foot.position.x+front.foot.position.x)/2;
 assert(f.upper.position.x<middle-.055&&f.upper.rotation.y<-.3);
 for(const l of [back,front])assert(Math.abs(l.foot.position.y-.035)<.003);
 f.bench=1;f.sit=1;motion.pose(f);
 assert(Math.abs(f.upper.rotation.y)<1e-8);
 assert(f.motion.legs.every(l=>l.foot.position.z>.4&&Math.abs(l.foot.rotation.y)<.001));
 motion.dispose(f);
});

test('free hem trails travel in world space, clears the waist and settles on stopping or teleport',()=>{
 const f=figure('f'),g=f.skirt.geometry,p=g.attributes.position,rest=p.array.slice();
 const rings=15,front=0,back=10*rings,right=5*rings,left=15*rings;
 function step(dx,dz){
  f.g.position.x+=dx;f.g.position.z+=dz;f.moving=!!(dx||dz);
  motion.step(f,1/60);motion.pose(f);
 }
 step(0,0);
 for(let i=0;i<70;i++)step(0,.03);
 assert(p.getY(back)>p.getY(front)+.065);
 assert(p.getZ(back)<rest[back*3+2]-.065);
 for(let i=rings-1;i<p.count;i+=rings){
  assert.deepEqual(Array.from(p.array.subarray(i*3,i*3+3)),Array.from(rest.subarray(i*3,i*3+3)));
 }
 // A turn in place doesn't instantly rotate the cloth's stored momentum.
 f.g.rotation.y=Math.PI/2;step(0,0);
 assert(p.getY(right)>p.getY(left)+.04);
 for(let i=0;i<90;i++)step(0,0);
 assert.deepEqual(p.array,rest);
 for(let i=0;i<30;i++)step(.03,0);
 step(5,0);assert.deepEqual(p.array,rest);
 motion.dispose(f);
});

test('the skin spans each bending knee with continuous weights between thigh and shin',()=>{
 const f=figure('f'),g=f.motion.mesh.geometry;
 const p=g.attributes.position,w=g.attributes.skinWeight,b=g.attributes.skinIndex;
 const mixed=[0,0];
 for(let i=0;i<p.count;i++){
  if(w.getX(i)===0||w.getX(i)===1)continue;
  assert.equal(b.getY(i),b.getX(i)+1);
  assert(Math.abs(w.getX(i)+w.getY(i)-1)<1e-6);
  mixed[p.getX(i)<0?0:1]++;
 }
 assert(mixed.every(n=>n>70));motion.dispose(f);
});


test('the bare instep stays sewn to both leather openings through a complete step',()=>{
 const f=figure('f'),mesh=f.motion.mesh,g=mesh.geometry;
 const pos=g.attributes.position,w=g.attributes.skinWeight,contact=[];
 for(const leg of f.motion.legs){
  const pieces=footwear(T,geo=>geo,true,leg.side),shoePoints=[];
  for(const geo of pieces){
   for(let i=0;i<geo.attributes.position.count;i++)shoePoints.push(new T.Vector3().fromBufferAttribute(geo.attributes.position,i));
   geo.dispose();
  }
  for(let i=0;i<pos.count;i++){
   if(w.getZ(i)!==1||Math.sign(pos.getX(i))!==leg.side)continue;
   const local=new T.Vector3(pos.getX(i)-leg.side*.10,pos.getY(i)-.025,pos.getZ(i)-.025);
   assert(shoePoints.some(p=>p.distanceToSquared(local)<1e-12));
   contact.push({i,local,foot:leg.foot});
  }
 }
 assert(contact.length>=80);
 const a=new T.Vector3(),b=new T.Vector3();let pitch=0;
 motion.step(f,1/60);f.moving=true;
 for(let frame=0;frame<85;frame++){
  f.g.position.z+=.028;motion.step(f,1/60);motion.pose(f);f.g.updateMatrixWorld(true);
  for(const {i,local,foot} of contact){
   mesh.localToWorld(mesh.getVertexPosition(i,a));foot.localToWorld(b.copy(local));
   assert(a.distanceToSquared(b)<1e-9);
   pitch=Math.max(pitch,foot.rotation.x);
  }
 }
 assert(pitch>.62);motion.dispose(f);
});

test('the split scholar coat follows the sewn jacket through walking, sitting and bowing',()=>{
 const f=figure('m','cheng'),skirt=f.skirt.geometry,uv=skirt.attributes.uv;
 const ring=Array.from({length:uv.count},(_,i)=>i).filter(i=>uv.getY(i)>.999);
 assert(ring.length>10);
 for(const [sit,bow,walking] of [[0,0,0],[0,0,1],[.5,0,0],[1,0,0],[0,.9,0]]){
  f.sit=sit;f.bow=bow;f.motion.blend=walking;f.motion.phase+=.6;motion.pose(f);f.g.updateMatrixWorld();
  const hem=f.upper.userData.coatHem.map(point=>f.upper.localToWorld(point.clone()));
  for(const i of ring){
   const point=f.skirt.localToWorld(f.skirt.getVertexPosition(i,new T.Vector3()));
   assert(Math.min(...hem.map(anchor=>anchor.distanceTo(point)))<.013);
  }
 }
 motion.dispose(f);
});

test('walking and sprinting skirt encloses thighs without clipping and shades upper-thigh lining',()=>{
 const g=new T.Group(),upper=new T.Group(),head=new T.Group(),feet=new T.Group(),mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
 const piece=()=>new T.Mesh(new T.BoxGeometry(.1,.1,.1),mat),limb=()=>{const a=new T.Group();a.add(piece());return a;};
 const armL=limb(),armR=limb(),elbL=limb(),elbR=limb();armL.add(elbL);armR.add(elbR);head.add(piece());upper.add(piece(),head,armL,armR);feet.add(piece(),piece());
 const profile=Array.from({length:20},(_,i)=>new T.Vector2(.245-.07*i/19,.21+.79*i/19));
 const skirt=new T.Mesh(new T.LatheGeometry(profile,48),mat);g.add(upper,skirt,feet);
 const f=motion.attach({player:'f',style:'lin',g,upper,head,feet,skirt,armL,armR,elbL,elbR,sit:0,bow:0,palms:0,swing:0,bob:0,moving:false},0xd4a88c);
 const skin=f.motion.mesh,colAttr=skin.geometry.attributes.color,posAttr=skin.geometry.attributes.position;
 let upperDark=0,lowerSkin=0;
 for(let i=0;i<posAttr.count;i++){
  const y=posAttr.getY(i),r=colAttr.getX(i);
  if(y>.52){assert(r<.28,`upper thigh should wear dark modesty lining at y=${y}`);upperDark++;}
  if(y>.12&&y<.35){assert(r>.55,`lower calf should preserve natural skin tone at y=${y}`);lowerSkin++;}
 }
 assert(upperDark>50&&lowerSkin>50);
 const ray=new T.Raycaster(),orig=new T.Vector3(),dir=new T.Vector3(),pt=new T.Vector3();
 for(const [dx,dz] of [[0,3.2/60],[0,10/60],[3.2/60,0],[0,-3.2/60]]){
  f.g.position.set(0,0,0);f.motion.previous=null;f.moving=true;motion.step(f,1/60);
  for(let step=0;step<48;step++){
   f.g.position.x+=dx;f.g.position.z+=dz;motion.step(f,1/60);motion.pose(f);f.g.updateMatrixWorld(true);
   if(step<16||step%6!==0)continue;
   for(let i=0;i<posAttr.count;i+=14){
    skin.getVertexPosition(i,pt);
    if(pt.y<.42||pt.y>.90)continue;
    const rLeg=Math.hypot(pt.x,pt.z);if(rLeg<.03)continue;
    orig.set(0,pt.y,0).applyMatrix4(f.g.matrixWorld);
    dir.set(pt.x/rLeg,0,pt.z/rLeg).transformDirection(f.g.matrixWorld);
    ray.set(orig,dir);ray.far=2;
    const hits=ray.intersectObject(skirt,false);
    assert(hits.length>0,`thigh/knee exposed at y=${pt.y.toFixed(3)}`);
    assert(rLeg<=hits[0].distance+.003,`thigh clips skirt by ${((rLeg-hits[0].distance)*1000).toFixed(1)}mm at y=${pt.y.toFixed(3)}`);
   }
  }
 }
 motion.dispose(f);
});
