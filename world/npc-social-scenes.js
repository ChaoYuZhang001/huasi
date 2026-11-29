// Deterministic short conversations make a streamed region feel inhabited
// even when the player is not standing inside an interaction radius.
const SCENES = Object.freeze({
  town: Object.freeze({
    day: Object.freeze([{id:'tea-handoff',people:Object.freeze(['煮茶人','南门脚夫']),line:'茶篓先过秤，脚夫把绳结收紧。',cycle:42}]),
    evening: Object.freeze([{id:'ledger-close',people:Object.freeze(['客栈掌柜','抄书人']),line:'掌柜收好住客名册，抄书人替他核对最后一笔。',cycle:48}])
  }),
  roads: Object.freeze({
    day: Object.freeze([{id:'horse-change',people:Object.freeze(['押镖师傅','行旅货郎']),line:'换马之前先看路牌，货郎把备用绳递到驿站边。',cycle:44}]),
    evening: Object.freeze([{id:'lamp-round',people:Object.freeze(['结伴行路人','南门脚夫']),line:'路灯亮起，脚夫替晚归的人指认回镇的方向。',cycle:50}])
  }),
  sanjiang: Object.freeze({
    day: Object.freeze([{id:'water-check',people:Object.freeze(['理缆水手','双溪船娘']),line:'水尺又涨了一格，船娘把缆头抬到高桩。',cycle:40}]),
    evening: Object.freeze([{id:'berth-sign',people:Object.freeze(['理缆水手','候船脚夫']),line:'夜船留出空舱，候船脚夫把灯号挂到棚下。',cycle:46}])
  })
});

function specsFor(regionId, phase) {
  return SCENES[regionId]?.[phase] || [];
}

function personName(npc, index=0) {
  return String(npc?.schedule?.name || npc?.f?.g?.name || npc?.poi?.c || index);
}

export function socialSceneSpecs(regionId, phase) {
  return specsFor(String(regionId || ''), phase === 'evening' ? 'evening' : 'day').map(scene => ({...scene,people:[...scene.people]}));
}

export function createNpcSocialScenes() {
  let regionId='', phase='', elapsed=0, emitted=new Set(), last=null;
  return {
    tick({regionId:nextRegion,phase:nextPhase='day',dt=0,npcs=[]}={}) {
      const next=String(nextRegion || ''), currentPhase=nextPhase === 'evening' ? 'evening' : 'day';
      if(next!==regionId || currentPhase!==phase){regionId=next;phase=currentPhase;elapsed=0;emitted=new Set();last=null;}
      elapsed+=Number.isFinite(dt) ? Math.max(0,dt) : 0;
      const waves=[];
      for(const scene of specsFor(regionId,phase)){
        const cycle=Math.floor(elapsed/Math.max(8,scene.cycle||42));
        const key=`${regionId}:${phase}:${scene.id}:${cycle}`;
        if(emitted.has(key))continue;
        const participants=scene.people.map(name=>npcs.find((npc,index)=>personName(npc,index)===name)).filter(Boolean);
        if(participants.length<2)continue;
        emitted.add(key);
        for(const [index,npc] of participants.entries()){
          const other=participants[index?0:1];
          waves.push({npc,key,scene:scene.id,partner:personName(other),text:scene.line,delay:index?.24:0,focus:[other.p.x,other.p.y,other.p.z]});
        }
        last={key,scene:scene.id,regionId,phase,people:participants.map(personName),line:scene.line};
      }
      return waves;
    },
    snapshot(){return last ? {...last,elapsed} : {key:null,scene:null,regionId,phase,people:[],line:'',elapsed};},
    reset(){regionId='';phase='';elapsed=0;emitted=new Set();last=null;}
  };
}
