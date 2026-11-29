// A small approach detector gives nearby people a one-shot social response.
// It keys off entering/leaving a radius so a player standing beside someone
// does not retrigger a greeting every frame.
export function createPlayerProximity({radius=4.2,releaseRadius=6,groupRadius=7.5,groupReleaseRadius=9}={}) {
  let regionId='';
  let near=new WeakMap();
  let groupNear=new WeakMap();
  let approaches=new WeakMap();
  return {
    tick({regionId:nextRegion,player,npcs=[]}={}) {
      const currentRegion=String(nextRegion||'');
      if(currentRegion!==regionId){regionId=currentRegion;near=new WeakMap();groupNear=new WeakMap();approaches=new WeakMap();}
      if(!player||![player.x,player.y,player.z].every(Number.isFinite))return [];
      const waves=[];
      const points=[];
      for(const [index,npc] of npcs.entries()){
        if(!npc?.p||![npc.p.x,npc.p.y,npc.p.z].every(Number.isFinite))continue;
        const dx=npc.p.x-player.x,dy=npc.p.y-player.y,dz=npc.p.z-player.z;
        const distance=Math.hypot(dx,dy,dz),inside=distance<=radius,wasNear=near.get(npc)===true;
        points.push({index,npc,distance,inside,groupInside:distance<=groupRadius});
        if(inside&&!wasNear){
          near.set(npc,true);
          const id=String(npc.schedule?.name||npc.f?.g?.name||npc.poi?.c||index);
          const count=(approaches.get(npc)||0)+1;approaches.set(npc,count);
          waves.push({npc,key:`${currentRegion}:player:${id}:${count}`,delay:(Math.max(0,index)%4)*.1,distance,focus:[player.x,player.y,player.z]});
        }else if(!inside&&distance>=releaseRadius){
          near.set(npc,false);
        }
        if(distance>=groupReleaseRadius)groupNear.set(npc,false);
      }
      const trigger=points.find(point=>point.inside);
      if(trigger){
        const leader=String(trigger.npc.schedule?.name||trigger.npc.f?.g?.name||trigger.npc.poi?.c||trigger.index);
        for(const point of points){
          const {npc,index,distance}=point;
          if(!npc.poi||npc.fixed||distance>groupRadius||groupNear.get(npc)===true)continue;
          groupNear.set(npc,true);
          if(point.inside)continue;
          const id=String(npc.schedule?.name||npc.f?.g?.name||npc.poi?.c||index);
          const count=(approaches.get(npc)||0)+1;approaches.set(npc,count);
          waves.push({npc,key:`${currentRegion}:player-group:${leader}:${id}:${count}`,delay:.16+(Math.max(0,index)%5)*.12,distance,focus:[player.x,player.y,player.z]});
        }
      }
      return waves;
    },
    reset(){regionId='';near=new WeakMap();groupNear=new WeakMap();approaches=new WeakMap();}
  };
}
