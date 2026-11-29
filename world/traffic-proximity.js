// Deterministic proximity waves let a moving carrier affect nearby roaming
// visitors without coupling the traffic system to rendering or collision.
export function createTrafficProximity({radius=6,segmentLength=5}={}) {
  let seen=new WeakMap();
  let regionId='';
  return {
    tick({regionId:nextRegion,traffic,npcs=[],dt=0}={}) {
      const currentRegion=String(nextRegion||'');
      if(currentRegion!==regionId){regionId=currentRegion;seen=new WeakMap();}
      if(!traffic?.active||!Array.isArray(traffic.position)||traffic.position.length<3)return [];
      const [x,y,z]=traffic.position;
      if(![x,y,z].every(Number.isFinite))return [];
      const progress=Number.isFinite(traffic.progress)?Math.max(0,traffic.progress):0;
      const segment=typeof traffic.key==='string'&&traffic.key?traffic.key:`${traffic.kind||'carrier'}:${Math.floor(progress/Math.max(.5,segmentLength))}`;
      const waves=[];
      npcs.forEach((npc,index)=>{
        if(!npc?.poi||!npc.p||npc.fixed)return;
        const dx=npc.p.x-x,dz=npc.p.z-z,distance=Math.hypot(dx,dz);
        if(distance>radius)return;
        const id=String(npc.schedule?.name||npc.f?.g?.name||npc.poi?.c||index);
        const key=`${currentRegion}:${segment}:${id}`;
        if(seen.get(npc)===key)return;
        seen.set(npc,key);
        waves.push({npc,key,delay:(Math.max(0,index)%5)*.12,distance,focus:[x,y,z]});
      });
      return waves;
    },
    reset(){seen=new WeakMap();regionId='';}
  };
}
