import {enhancePortraitTemplate} from '../world/character-polish.js';

const portraits=new Map(),castTemplates=new Map();
export const portraitResources=new Set();

// Refit the scan behind the ear in local metres. Preserve the jaw, ears
// and mouth as well as the original UV map and facial animation targets.
function fitNape(T,skin){
 const geo=skin.geometry,p=geo.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const nape=1-T.MathUtils.smoothstep(y,-.106,-.037);
  if(!nape||z>=0)continue;
  const t=T.MathUtils.smoothstep(y,-.137,-.037);
  const backLimit=.033+.077*t;
  const depth=-z/backLimit;
  // Smooth saturation prevents a flat shelf at the back of the jaw.
  const fitted=-backLimit*Math.tanh(depth);
  p.setXYZ(i,x*(1-.12*nape*(1-T.MathUtils.smoothstep(z,-.065,0))),y,T.MathUtils.lerp(z,fitted,nape));
 }
 p.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();
}
export function portraitTemplate(THREE,sex){
 if(!portraits.has(sex)){
  globalThis.__SHANSI_THREE=THREE;
  portraits.set(sex,import('../vendor/GLTFLoader.js').then(({GLTFLoader})=>
   new GLTFLoader().loadAsync(new URL('./visitor-'+sex+'.glb',import.meta.url).href)
  ).then(({scene})=>{
   scene.name='visitor-portrait:'+sex;fitNape(THREE,scene.getObjectByName('skin'));
   enhancePortraitTemplate(THREE,scene);
   scene.traverse(node=>{if(node.isMesh){portraitResources.add(node.material);portraitResources.add(node.geometry);node.castShadow=true;}});
   return scene;
  }).catch(error=>{portraits.delete(sex);throw error;}));
 }
 return portraits.get(sex);
}
const castFeatures={
 zhou:{width:1.06,cheek:.046,jaw:.064,nose:.004,skin:0xf0dcce},
 xu:{width:1.045,cheek:-.049,jaw:.072,nose:.005,skin:0xe5c4ac},
 cheng:{width:.955,cheek:-.045,jaw:-.035,nose:-.003,skin:0xf4e6de},
 song:{width:1.036,cheek:.045,jaw:-.025,nose:-.002,skin:0xf4d8bf},
 shen:{width:.978,cheek:-.021,jaw:.05,nose:.003,skin:0xf3dfcc},
 gu:{width:.964,cheek:-.044,jaw:-.03,nose:.004,skin:0xeed6c5}
};
function styleTemplate(T,base,style){
 const features=castFeatures[style];
 if(!features)return base;
 if(castTemplates.has(style))return castTemplates.get(style);
 const template=base.clone(true),skin=template.getObjectByName('skin');
 template.scale.set(features.width,1,1);
 skin.geometry=skin.geometry.clone();portraitResources.add(skin.geometry);
 const points=skin.geometry.attributes.position;
 for(let i=0;i<points.count;i++){
  const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
  const cheek=Math.exp(-(((y+.036)/.027)**2)),jaw=Math.exp(-(((y+.086)/.031)**2));
  const tip=Math.exp(-((x/.021)**2)-(((y+.042)/.016)**2))*T.MathUtils.smoothstep(z,.08,.102);
  points.setXYZ(i,x*(1+features.cheek*cheek+features.jaw*jaw),y,z+features.nose*tip);
 }
 skin.geometry.computeVertexNormals();
 skin.material=skin.material.clone();skin.material.color.setHex(features.skin);portraitResources.add(skin.material);
 castTemplates.set(style,template);return template;
}
export async function dressPortrait(THREE,figure){
 const sex=figure.player==='f'?'female':'male';
 try{
  const template=await portraitTemplate(THREE,sex);
  if(!figure.g.parent)return;
  const portrait=styleTemplate(THREE,template,figure.style).clone(true);
  figure.eyelids=[];
  portrait.traverse(node=>{
   if(node.morphTargetDictionary?.blink===0)figure.eyelids.push(node);
   if(node.morphTargetDictionary?.tailSway===0)figure.ponytail=node;
  });
  figure.head.children[0].visible=false;
  figure.eyes.forEach(eye=>eye.visible=false);
  portrait.position.y=figure.head.userData.eyeHeight;
  figure.head.add(portrait);
 }catch(error){console.warn('Using the local fallback portrait',error);}
}
