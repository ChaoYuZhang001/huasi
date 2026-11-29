// A small approach detector gives nearby people a one-shot social response.
// It keys off entering/leaving a radius so a player standing beside someone
// does not retrigger a greeting every frame.
export function createPlayerProximity({radius=4.2,releaseRadius=6}={}) {
  let regionId='';
  let near=new WeakMap();
  let approaches=new WeakMap();
  return {
    tick({regionId:nextRegion,player,npcs=[]}={}) {
      const currentRegion=String(nextRegion||'');
      if(currentRegion!==regionId){regionId=currentRegion;near=new WeakMap();approaches=new WeakMap();}
      if(!player||![player.x,player.y,player.z].every(Number.isFinite))return [];
      const waves=[];
      for(const [index,npc] of npcs.entries()){
        if(!npc?.p||![npc.p.x,npc.p.y,npc.p.z].every(Number.isFinite))continue;
        const dx=npc.p.x-player.x,dy=npc.p.y-player.y,dz=npc.p.z-player.z;
        const distance=Math.hypot(dx,dy,dz),inside=distance<=radius,wasNear=near.get(npc)===true;
        if(inside&&!wasNear){
          near.set(npc,true);
          const id=String(npc.schedule?.name||npc.f?.g?.name||npc.poi?.c||index);
          const count=(approaches.get(npc)||0)+1;approaches.set(npc,count);
          waves.push({npc,key:`${currentRegion}:player:${id}:${count}`,delay:(Math.max(0,index)%4)*.1,distance,focus:[player.x,player.y,player.z]});
        }else if(!inside&&distance>=releaseRadius){
          near.set(npc,false);
        }
      }
      return waves;
    },
    reset(){regionId='';near=new WeakMap();approaches=new WeakMap();}
  };
}
