import {carvingGallery} from './carvings.js';

export function shaolinIcons(THREE,solo,worldPoint,quarterTurns,refreshShadow){
 const gallery=carvingGallery(THREE,solo,refreshShadow);
 function place(name,x,y,z,height,buildDistant,asset,finish){
  const file=asset||(name==='damo'?'shaolin-damo':'shaolin/'+name);
  // Layered gilded mandorla aureoles are now attached centrally inside carvingGallery
  // for all sacred icons across Shaolin and regional temples.
  gallery.place(file,'shaolin:'+name,worldPoint(x,y,z),height,quarterTurns(),buildDistant,scene=>{
   if(finish)scene.traverse(o=>{if(o.isMesh)finish(o.material);});
  });
 }
 return {place,update:gallery.update};
}
