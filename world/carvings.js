import {resourcesOf,releaseRegion} from './resources.js';
import {buildStatuePbrTextures} from './visual-polish.js';
import {buildMandorlaAureole,mandorlaProfileFor} from './shrine-sanctuary.js';

let loaderPromise;
async function readCarving(THREE,file){
 if(!loaderPromise){
  globalThis.__SHANSI_THREE=THREE;
  loaderPromise=Promise.all([import('../vendor/GLTFLoader.js'),import('../vendor/meshopt_decoder.module.js')])
   .then(([{GLTFLoader},{MeshoptDecoder}])=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder))
   .catch(error=>{loaderPromise=null;throw error;});
 }
 const {scene}=await (await loaderPromise).loadAsync(new URL('../models/'+file+'.glb',import.meta.url).href);
 scene.traverse(o=>{
  if(!o.isMesh)return;
  o.castShadow=o.receiveShadow=true;
  const mat=o.material;
  if(mat?.map){
   mat.map.anisotropy=4;
   const derived=buildStatuePbrTextures(THREE,mat.map);
   if(derived){
    mat.normalMap=derived.normalMap;
    mat.normalScale?.set(1.04,1.04);
    mat.roughnessMap=derived.ormMap;
    mat.metalnessMap=derived.ormMap;
    mat.roughness=1;
    mat.metalness=1;
   }
   // Warm low candlelight fill + subtle grazing gilt rim keeps carved folds luminous in shrines.
   mat.emissiveMap=mat.map;
   mat.emissive.setHex(0xffe4b6);
   mat.emissiveIntensity=.105;
   if(typeof mat.envMapIntensity==='number')mat.envMapIntensity=1.24;
   if(!mat.userData.__sansiStatueRim){
    mat.userData.__sansiStatueRim=true;
    const prev=mat.onBeforeCompile;
    mat.onBeforeCompile=(sh,r)=>{
     if(prev)prev.call(mat,sh,r);
     sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vStWp;varying vec3 vStWn;')
      .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvStWp=(modelMatrix*vec4(transformed,1.0)).xyz;\nvStWn=normalize(mat3(modelMatrix)*objectNormal);');
     sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vStWp;varying vec3 vStWn;')
      .replace('#include <tonemapping_fragment>',`{
       vec3 stV=normalize(cameraPosition-vStWp);
       float stF=pow(1.0-clamp(abs(dot(normalize(vStWn),stV)),0.0,1.0),2.8);
       gl_FragColor.rgb+=vec3(1.0,0.84,0.52)*stF*0.16*smoothstep(-0.2,0.7,vStWn.y+0.35);
      }
      #include <tonemapping_fragment>`);
    };
    mat.customProgramCacheKey=()=>'sansi-statue-gilt-rim-v2';
   }
   mat.needsUpdate=true;
  }
 });
 return scene;
}

// A region owns its altars. If a traveller leaves while the network is in
// flight an evicted region must neither attach nor retain the late model.
export function carvingGallery(THREE,solo,refreshShadow,retained){
 const slots=[];
 function place(file,name,position,height,turn,fallback,decorate){
  const distant=solo(fallback);
  slots.push({file,name,position,height,turn,distant,decorate,next:0});
 }
 async function load(slot,time){
  slot.next=Infinity;
  try{
   const scene=await readCarving(THREE,slot.file),parent=slot.distant.parent;
   if(!parent){releaseRegion(scene,{retained:()=>new Set()});return;}
   scene.name=slot.name;scene.position.copy(slot.position);scene.rotation.y=slot.turn*Math.PI/2;
   scene.scale.setScalar(slot.height);
   const mandorla=mandorlaProfileFor(slot.file);
   if(mandorla)scene.add(buildMandorlaAureole(THREE,mandorla));
   slot.decorate?.(scene);parent.add(scene);
   if(retained)releaseRegion(slot.distant,{retained});
   else{slot.distant.removeFromParent();for(const g of resourcesOf(slot.distant))if(g.isBufferGeometry)g.dispose();}
   slot.distant=null;refreshShadow();
  }catch(error){slot.next=time+30;console.warn('Unable to load '+slot.file,error);}
 }
 function update(position,time){
  for(const slot of slots)if(time>=slot.next&&position.distanceToSquared(slot.position)<28*28)load(slot,time);
 }
 return {place,update};
}
