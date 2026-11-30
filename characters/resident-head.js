import {portraitTemplate,portraitResources} from './visitor-head.js';
import {roleOf} from './costume.js';
const library=new Map(),scalpMaps=new Map();
export function residentLook(o){
 const role=roleOf(o),name=o.role||'',elder=Boolean(o.beard||/老|掌事|师父|闻守衡|沈姨|杜艄公/.test(name)),female=!!(/师姐|师妹|娘|妇|沈姨|温如/.test(name)||o.school==='emei'&&!/僧/.test(name));
 let hash=31;for(const c of (name||role))hash=(hash*31+c.charCodeAt(0))>>>0;
 return {role,sex:female?'female':'male',elder,bald:!!(o.bald||role==='monk'),variant:hash%4,bun:!!(o.bun||o.dao||female)};
}
const keep=r=>(portraitResources.add(r),r);
async function createHead(T,look){
 const base=await portraitTemplate(T,look.sex),group=base.clone(true);
 group.name='resident-face';const skin=group.getObjectByName('skin');const geo=keep(skin.geometry.clone()),a=geo.getAttribute('position');
 const k=look.variant,tone=[0xffffff,0xf2ddca,0xe6c9ae,0xf0d7bc][k];skin.geometry=geo;skin.material=keep(skin.material.clone());skin.material.color.setHex(tone);
 for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),cheek=Math.exp(-(((y+.035)/.038)**2)),chin=Math.exp(-(((y+.085)/.035)**2)),nose=Math.exp(-((x/.022)**2)-((y+.029)/.022)**2)*Math.max(0,Math.min(1,(z-.076)/.035));
  // Taper the cropped scan into the neck opening. The nape used to
  // retain the width and posterior depth of the skull below the ear.
  const neck=1-T.MathUtils.smoothstep(y,-.163,-.071),back=1-T.MathUtils.smoothstep(z,-.052,.015);
  a.setXYZ(i,x*(1-neck*.22)*(1+cheek*[-.045,.047,.083,-.02][k]+chin*(look.elder?.08:[.07,-.08,.03,-.03][k])),y-(look.elder?.006*chin:0),z+neck*back*.003+nose*[.002,.006,-.004,.004][k]);
 }
 geo.computeVertexNormals();
 const hair=group.getObjectByName(look.sex==='male'?'side-part':'low-ponytail');
 if(hair)hair.visible=!look.bald&&!look.bun;
 const fiber=keep(new T.MeshStandardMaterial({color:look.elder?0x686159:0x302823,roughness:.92}));
 const ell=(x,y,z,w,h,d,mat=fiber)=>{const m=new T.Mesh(keep(new T.SphereGeometry(1,20,14)),mat);m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;group.add(m);return m;};
 if(look.bald||look.bun){
  const style=look.bald?'tonsure':look.elder?'silver':'tied';
  const filename=look.sex+'-'+style;
  if(!scalpMaps.has(filename)){
   const url=new URL('./cast/'+filename+'.webp',import.meta.url);
   scalpMaps.set(filename,new T.TextureLoader().loadAsync(url.href).then(texture=>{
    texture.colorSpace=T.SRGBColorSpace;texture.flipY=false;return keep(texture);
   }).catch(error=>{scalpMaps.delete(filename);throw error;}));
  }
  skin.material.map=await scalpMaps.get(filename);
  if(!look.bald){
   const y=look.sex==='female'?.045:.095,z=look.sex==='female'?-.111:-.075;
   const bun=ell(0,y,z,.040,.032,.039);
   for(let i=0;i<6;i++){
    const section=new T.TorusGeometry(1,.044,5,24,Math.PI*1.6);
    const coil=new T.Mesh(keep(section),fiber);coil.rotation.set(.8,i*Math.PI/6,.24);
    coil.scale.set(.036,.031,.041);bun.parent.add(coil);coil.position.set(0,y,z);
   }
   const pinMat=keep(new T.MeshStandardMaterial({color:look.elder?0x857246:0x735a42,roughness:.58}));
   const pin=new T.Mesh(keep(new T.CylinderGeometry(.0022,.003,.105,8)),pinMat);
   pin.rotation.z=1.28;pin.position.set(.002,y+.004,z-.006);group.add(pin);
  }
 }
 if(look.elder&&look.sex==='male'&&!look.bald){
  // Whiskers follow the upper lip. Keep the chin and throat silhouette exposed.
  for(const side of [-1,1]){
   const curve=new T.CatmullRomCurve3([[.003,-.055,.090],[.013,-.055,.088],[.026,-.060,.082],[.033,-.063,.075]].map(([x,y,z])=>new T.Vector3(side*x,y,z)));
   group.add(new T.Mesh(keep(new T.TubeGeometry(curve,10,.0026,5,false)),fiber));
  }
 }
 return group;
}
export function updateResidentHead(T,f,near){
 const look=f.residentLook;if(!look)return;
 if(f.residentFace){f.residentFace.visible=near;f.head.children[0].visible=!near;f.eyes.forEach(e=>e.visible=!near);return;}
 if(!near||f.waitingFace)return;
 f.waitingFace=true;const key=[look.sex,look.elder,look.bald,look.bun,look.variant].join('/');
 if(!library.has(key))library.set(key,createHead(T,look).catch(e=>{library.delete(key);throw e;}));
 library.get(key).then(template=>{if(!f.g.parent)return;const face=template.clone(true);face.position.y=f.head.userData.eyeHeight;f.head.add(face);f.residentFace=face;f.head.children[0].visible=false;f.eyes.forEach(e=>e.visible=false);
 f.eyelids=[];face.traverse(m=>{if(m.morphTargetDictionary?.blink===0)f.eyelids.push(m);});}).catch(()=>{}).finally(()=>{f.waitingFace=false});
}
