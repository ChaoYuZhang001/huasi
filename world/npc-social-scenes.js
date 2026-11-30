// Deterministic short conversations make a streamed region feel inhabited
// even when the player is not standing inside an interaction radius.
const SCENES = Object.freeze({
  town: Object.freeze({
    day: Object.freeze([{id:'tea-handoff',people:Object.freeze(['煮茶人','南门脚夫']),line:'茶篓先过秤，脚夫把绳结收紧。',routeLines:Object.freeze({ferry:'东渡回条已经压进茶账，南门脚夫先把绳结送到渡头。',detour:'北门旧道路牌已补好，南门脚夫把备用绳递给煮茶人。',negotiated:'空舱牌已经认下，煮茶人把下一批茶篓移到北岸。'}),cycle:42}]),
    evening: Object.freeze([{id:'ledger-close',people:Object.freeze(['客栈掌柜','抄书人']),line:'掌柜收好住客名册，抄书人替他核对最后一笔。',cycle:48}])
  }),
  roads: Object.freeze({
    day: Object.freeze([{id:'horse-change',people:Object.freeze(['押镖师傅','行旅货郎']),line:'换马之前先看路牌，货郎把备用绳递到驿站边。',cycle:44}]),
    evening: Object.freeze([{id:'lamp-round',people:Object.freeze(['结伴行路人','南门脚夫']),line:'路灯亮起，脚夫替晚归的人指认回镇的方向。',cycle:50}])
  }),
  sanjiang: Object.freeze({
    day: Object.freeze([{id:'water-check',people:Object.freeze(['理缆水手','双溪船娘']),line:'水尺又涨了一格，船娘把缆头抬到高桩。',cycle:40}]),
    evening: Object.freeze([{id:'berth-sign',people:Object.freeze(['理缆水手','候船脚夫']),line:'夜船留出空舱，候船脚夫把灯号挂到棚下。',cycle:46}])
  }),
  wudang: Object.freeze({
    day: Object.freeze([{id:'cloud-hands',people:Object.freeze(['传习道人','习拳弟子']),line:'教习先松肩，弟子把脚下的虚实站稳。',cycle:44}]),
    evening: Object.freeze([{id:'corridor-question',people:Object.freeze(['张三丰','问道弟子']),line:'廊下收灯，问道弟子把今天的云手疑问记进袖中。',cycle:50}])
  }),
  emei: Object.freeze({
    day: Object.freeze([{id:'tea-bud-check',people:Object.freeze(['守舍师姐','看茶师姐']),line:'嫩梢要看枝顶，守舍师姐把竹篓向清音学舍挪近。',cycle:46}]),
    evening: Object.freeze([{id:'cloud-steps',people:Object.freeze(['看茶师姐','歇脚师妹']),line:'暮云压阶，看茶师姐提醒师妹沿石阶慢慢回舍。',cycle:52}])
  }),
  huashan: Object.freeze({
    day: Object.freeze([{id:'sword-yard-reset',people:Object.freeze(['持剑教习','守舍弟子']),line:'剑坪收势，教习把两人的木剑放回东阶。',cycle:45}]),
    evening: Object.freeze([{id:'cliff-tea',people:Object.freeze(['守舍弟子','煮茶山客']),line:'山风起了，守舍弟子给亭里的煮茶山客指回程石阶。',cycle:51}])
  }),
  kunlun: Object.freeze({
    day: Object.freeze([{id:'qin-window',people:Object.freeze(['守琴人','煨茶客']),line:'琴声停在四弦，煨茶客把雪水添进小壶。',cycle:48}]),
    evening: Object.freeze([{id:'snow-terrace',people:Object.freeze(['煨茶客','看山人']),line:'听雪入夜，看山人替晚客把望雪台的路灯拨亮。',cycle:54}])
  }),
  kongtong: Object.freeze({
    day: Object.freeze([{id:'punch-yard',people:Object.freeze(['授拳教习','看舍人']),line:'拳坪起拍，看舍人把观山窟的回程路牌摆正。',cycle:46}]),
    evening: Object.freeze([{id:'grotto-return',people:Object.freeze(['歇脚老者','驿亭主人']),line:'石阶收灯，驿亭主人替歇脚老者留下一盏回山灯。',cycle:53}])
  }),
  ming: Object.freeze({
    day: Object.freeze([{id:'wheel-workshop',people:Object.freeze(['木作匠','水车匠']),line:'木梁和轮叶同时开工，两位匠人先对好水槽尺寸。',cycle:47}]),
    evening: Object.freeze([{id:'forge-lamp',people:Object.freeze(['守火人','远行客商']),line:'石灯初上，守火人替远行客商指认山口的灯牌。',cycle:55}])
  }),
  beggar: Object.freeze({
    day: Object.freeze([{id:'gruel-line',people:Object.freeze(['分粥人','候粥客']),line:'先到岸的先领碗，候粥客把空碗递回分粥人的桌边。',cycle:43}]),
    evening: Object.freeze([{id:'river-story',people:Object.freeze(['摆渡客','说书人']),line:'渡头留灯，说书人把最后一段水路故事讲给摆渡客听。',cycle:49}])
  }),
  escort: Object.freeze({
    day: Object.freeze([{id:'cargo-ledger',people:Object.freeze(['账房先生','渡船伙计']),line:'茶庄的货单要垫软，渡船伙计把前舱的空位记给账房。',cycle:45}]),
    evening: Object.freeze([{id:'yard-close',people:Object.freeze(['账房先生','渡船伙计']),line:'镖局封院，账房先生与渡船伙计把最后一件货单收进木匣。',cycle:52}])
  })
});

function specsFor(regionId, phase) {
  return SCENES[regionId]?.[phase] || [];
}

function personName(npc, index=0) {
  return String(npc?.schedule?.name || npc?.f?.g?.name || npc?.poi?.c || index);
}

function sceneLine(scene, journey) {
  const route=journey?.npcMemory?.riverRoute;
  if(route?.reviewed===true && scene.routeLines?.[route.route])return scene.routeLines[route.route];
  return scene.line;
}

export function socialSceneSpecs(regionId, phase) {
  return specsFor(String(regionId || ''), phase === 'evening' ? 'evening' : 'day').map(scene => ({...scene,people:[...scene.people]}));
}

export function createNpcSocialScenes() {
  let regionId='', phase='', elapsed=0, emitted=new Set(), last=null;
  return {
    tick({regionId:nextRegion,phase:nextPhase='day',dt=0,npcs=[],journey=null}={}) {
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
        const line=sceneLine(scene,journey);
        for(const [index,npc] of participants.entries()){
          const other=participants[index?0:1];
          waves.push({npc,key,scene:scene.id,partner:personName(other),text:line,delay:index?.24:0,focus:[other.p.x,other.p.y,other.p.z]});
        }
        last={key,scene:scene.id,regionId,phase,people:participants.map(personName),line};
      }
      return waves;
    },
    snapshot(){return last ? {...last,elapsed} : {key:null,scene:null,regionId,phase,people:[],line:'',elapsed};},
    reset(){regionId='';phase='';elapsed=0;emitted=new Set();last=null;}
  };
}
