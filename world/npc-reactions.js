// Small, deterministic reactions that let scheduled NPCs acknowledge a
// world event. The event clock owns when an event fires; this module only
// maps that event to a few nearby people and persists which greeting was read.
const REACTIONS = Object.freeze({
  'town-market': Object.freeze({
    '行旅货郎': Object.freeze({text:'午市开秤，货郎把新到的路牌和粗绳摊到南门边，等脚夫来挑。',focus:[-3.95,0,39.7],delay:0}),
    '南门脚夫': Object.freeze({text:'南门刚开秤，脚夫把扁担横在货车旁，先替茶户清出一条进街的路。',focus:[-3.95,0,39.7],delay:.22}),
    '热汤摊主': Object.freeze({text:'午市一开，汤摊主把锅沿往街边挪了挪，给交货的人留出落脚处。',focus:[-3.95,0,39.7],delay:.44})
  }),
  'town-lanterns': Object.freeze({
    '煮茶人': Object.freeze({text:'河灯已经点起，煮茶人把温茶移到临水席边，给晚归的人留一盏。',focus:[-4.45,0,40.5],delay:0}),
    '结伴行路人': Object.freeze({text:'暮色落下，结伴行路人朝河灯看了一眼，开始替晚归的人认回镇的路。',focus:[-4.45,0,40.5],delay:.24}),
    '客栈掌柜': Object.freeze({text:'河灯亮了，掌柜把最后一盏门灯挂到檐下，准备清点晚归的住客。',focus:[-4.45,0,40.5],delay:.48})
  }),
  'road-caravan': Object.freeze({
    '挑担客': Object.freeze({text:'北支车队换马，挑担客先把肩上的绳结收紧，给车队让出路面。',focus:[0,0,-7],delay:0}),
    '候镖人': Object.freeze({text:'驿道放行，候镖人朝换马棚看了一眼，准备跟上下一班护送车。',focus:[0,0,-7],delay:.26}),
    '听水人': Object.freeze({text:'车队过桥前，听水人停下来辨了辨河声，提醒后来的人别靠近湿滑的南岸。',focus:[0,0,-7],delay:.52})
  }),
  'road-lamps': Object.freeze({
    '过桥人': Object.freeze({text:'路碑旁的灯一盏盏亮起，过桥人放慢脚步，等前面的灯影连起来。',focus:[0,0,-7],delay:0}),
    '看书人': Object.freeze({text:'天色暗下来，看书人把路牌拓本收进包里，借着驿灯认回镇方向。',focus:[0,0,-7],delay:.26}),
    '远行客': Object.freeze({text:'驿道入夜，远行客跟着灯笼走，不再从山岭近路抄行。',focus:[0,0,-7],delay:.52})
  }),
  'sanjiang-water-mark': Object.freeze({
    '理缆水手': Object.freeze({text:'水尺又落了一格，理缆水手把高桩边的余绳往上收，给夜船留出干岸。',focus:[20.4,0,9],delay:0}),
    '双溪船娘': Object.freeze({text:'渡头水位稳了，双溪船娘把候渡牌转向栈板，提醒来客先看缆头。',focus:[20.4,0,9],delay:.28})
  }),
  'sanjiang-mooring-lamps': Object.freeze({
    '理缆水手': Object.freeze({text:'夜船要靠高桩，理缆水手亮起空舱牌，先把交接绳放在北岸。',focus:[42.15,0,16.25],delay:0}),
    '双溪船娘': Object.freeze({text:'渡头亮灯，双溪船娘把最后一盏灯移到候渡棚边，等晚到的茶箱。',focus:[42.15,0,16.25],delay:.28})
  }),
  'wudang-cloud-hands': Object.freeze({
    '传习道人': Object.freeze({text:'松风起势，传习道人把云手的第一拍放慢，给后来者留出跟拍位置。',focus:[0,3.6,-1.3],delay:0}),
    '习拳弟子': Object.freeze({text:'演式庭开拍，习拳弟子退到线外，让出一整块转身的石坪。',focus:[0,3.6,-1.3],delay:.28})
  }),
  // Kunlun's clock used to be a HUD-only beat: the thaw message fired, but
  // neither of the nearby people acknowledged it.  Keep the response local
  // to the authored court so a return visit has a visible, deterministic
  // reaction without creating another quest or moving a landmark.
  'kunlun-snow-melt': Object.freeze({
    '守琴人': Object.freeze({text:'琴院水槽开始回响，守琴人把第一拍放慢，等你听清雪水从石槽里回来。',focus:[-14,2.88,-20.3],delay:0}),
    '看山人': Object.freeze({text:'雪水沿石槽解冻，看山人朝琴院回望一眼，提醒晚到的人沿干阶走。',focus:[-14,2.88,-20.3],delay:.28})
  }),
  'kunlun-listening-snow': Object.freeze({
    '煨茶客': Object.freeze({text:'听雪入夜，煨茶客把热水移到檐下，给晚行人留一盏认路的灯。',focus:[-23,2.4,-5],delay:0}),
    '看山人': Object.freeze({text:'茶亭只留一壶热水，看山人沿回廊看过灯号，确认下山石阶没有积雪。',focus:[-23,2.4,-5],delay:.28})
  })
});

// Unscheduled passers-by should also acknowledge a public event. These are
// visual reactions only: named duty NPCs keep the richer, greetable reactions
// above, while a nearby crowd pauses and turns in a deterministic wave.
const CROWD_REACTIONS = Object.freeze({
  'town-market': Object.freeze({focus:[-3.95,0,39.7],base:.68,step:.16}),
  'road-caravan': Object.freeze({focus:[0,0,-7],base:.62,step:.18})
});

function eventKey(event) {
  return `${event?.regionId||'roads'}:${event?.phase||'day'}:${event?.id||''}`;
}

export function npcReactionFor(event, name) {
  const reaction=REACTIONS[event?.id]?.[name];
  if (!reaction) return null;
  return {...reaction,key:eventKey(event),eventId:event.id,regionId:event.regionId||'roads',phase:event.phase||'day',delay:Number.isFinite(reaction.delay)?reaction.delay:0};
}

export function crowdReactionFor(event, index=0) {
  const spec=CROWD_REACTIONS[event?.id];
  if(!spec)return null;
  const i=Math.max(0,Math.floor(Number(index)||0));
  return {key:eventKey(event),eventId:event.id,regionId:event.regionId||'roads',phase:event.phase||'day',focus:[...spec.focus],delay:spec.base+Math.min(i,5)*spec.step};
}

export function createNpcReactionStore(initial={}, save=()=>{}) {
  let current={
    key:typeof initial.key==='string'?initial.key:'',
    eventId:typeof initial.eventId==='string'?initial.eventId:(typeof initial.lastId==='string'?initial.lastId:''),
    regionId:typeof initial.regionId==='string'?initial.regionId:'',
    phase:initial.phase==='evening'?'evening':'day',
    seen:initial.seen&&typeof initial.seen==='object'?{...initial.seen}:{}
  };
  const snapshot=()=>({...current,seen:{...current.seen}});
  const setEvent=event=>{
    if (!event?.id) return null;
    const key=eventKey(event);
    if (key===current.key) return snapshot();
    current={key,eventId:event.id,regionId:event.regionId||'roads',phase:event.phase==='evening'?'evening':'day',seen:{}};
    save(snapshot());
    return snapshot();
  };
  const peek=name=>current.eventId?npcReactionFor({id:current.eventId,regionId:current.regionId,phase:current.phase},name):null;
  const take=name=>{
    const reaction=peek(name);
    if (!reaction||current.seen[name]) return null;
    current.seen[name]=true;save(snapshot());return reaction;
  };
  return {setEvent,peek,take,get state(){return snapshot();}};
}
