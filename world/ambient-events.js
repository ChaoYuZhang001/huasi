// Small, deterministic world events make a region feel alive between quests.
// The clock emits only when the player crosses a region or the day/evening
// phase changes, so it cannot spam the HUD or audio bus every frame.
export const AMBIENT_EVENTS = Object.freeze({
  town: Object.freeze({
    day: Object.freeze({id:'town-market',message:'午市开秤 · 货郎与脚夫正在南门交接',sound:'take'}),
    evening: Object.freeze({id:'town-lanterns',message:'暮色归山 · 临水茶棚点起河灯',sound:'bell'})
  }),
  roads: Object.freeze({
    day: Object.freeze({id:'road-caravan',message:'驿道放行 · 北支车队正在换马',sound:'take'}),
    evening: Object.freeze({id:'road-lamps',message:'驿道入夜 · 路碑旁的灯笼逐盏亮起',sound:'bell'})
  }),
  temple: Object.freeze({
    day: Object.freeze({id:'temple-bell',message:'山门报时 · 少林钟声沿山谷传开',sound:'bell'}),
    evening: Object.freeze({id:'temple-evening',message:'暮鼓归众 · 后山松径暂时安静下来',sound:'bell'})
  }),
  wudang: Object.freeze({
    day: Object.freeze({id:'wudang-cloud-hands',message:'紫霄放晴 · 演式庭的云手随松风起势',sound:'bird'}),
    evening: Object.freeze({id:'wudang-lanterns',message:'东廊收灯 · 听松亭留下最后一盏引路灯',sound:'bell'})
  }),
  emei: Object.freeze({
    day: Object.freeze({id:'emei-tea-buds',message:'清音识芽 · 茶圃今日只开放嫩梢观察',sound:'take'}),
    evening: Object.freeze({id:'emei-cloud-bell',message:'峨眉暮云 · 采茶人把竹篓收进学舍',sound:'bell'})
  }),
  huashan: Object.freeze({
    day: Object.freeze({id:'huashan-sword-yard',message:'剑坪开场 · 山风把练剑木牌吹向东阶',sound:'take'}),
    evening: Object.freeze({id:'huashan-cliff-lamps',message:'削壁收锋 · 巡山弟子沿石阶点起护路灯',sound:'bell'})
  }),
  kunlun: Object.freeze({
    day: Object.freeze({id:'kunlun-snow-melt',message:'松雪谷解冻 · 琴院的水槽开始回响',sound:'bird'}),
    evening: Object.freeze({id:'kunlun-listening-snow',message:'听雪入夜 · 茶亭只留一壶热水给晚行人',sound:'bell'})
  }),
  kongtong: Object.freeze({
    day: Object.freeze({id:'kongtong-punch-yard',message:'拳坪起拍 · 皇城石阶传来第一声木板',sound:'take'}),
    evening: Object.freeze({id:'kongtong-grotto-lamp',message:'观山窟收势 · 石阶灯影提醒来客回亭',sound:'bell'})
  }),
  ming: Object.freeze({
    day: Object.freeze({id:'ming-workshop-open',message:'石灯院开炉 · 木作与水车工坊同时开门',sound:'take'}),
    evening: Object.freeze({id:'ming-workshop-lamps',message:'石灯初上 · 守火人把商路灯牌挂到南口',sound:'bell'})
  }),
  beggar: Object.freeze({
    day: Object.freeze({id:'beggar-gruel-line',message:'南埠开锅 · 分粥人按到岸先后摆好碗筷',sound:'take'}),
    evening: Object.freeze({id:'beggar-river-lamps',message:'河埠收摊 · 丐帮把最后一盏渡头灯留给晚客',sound:'bell'})
  }),
  escort: Object.freeze({
    day: Object.freeze({id:'escort-ledger-open',message:'平川开单 · 账房把两岸货单摊到前案',sound:'take'}),
    evening: Object.freeze({id:'escort-yard-close',message:'镖局封院 · 伙计逐件收好驮包和路引',sound:'bell'})
  }),
  persia: Object.freeze({
    day: Object.freeze({id:'persia-dye-market',message:'西域织市开棚 · 染布商把新布卷挂到风口',sound:'take'}),
    evening: Object.freeze({id:'persia-lantern-loom',message:'织市收色 · 灯下只保留一架经线给晚客看',sound:'bell'})
  }),
  vajra: Object.freeze({
    day: Object.freeze({id:'vajra-horse-change',message:'石关换牌 · 管马人先给驿马添水再交牌',sound:'take'}),
    evening: Object.freeze({id:'vajra-night-rein',message:'石关入夜 · 歇马棚挂起只给急客看的缰灯',sound:'bell'})
  }),
  wushan: Object.freeze({
    day: Object.freeze({id:'wushan-plank-walk',message:'峡口起雾 · 栈头茶娘把回程木牌转向桥北',sound:'oar'}),
    evening: Object.freeze({id:'wushan-bridge-lamp',message:'山寨收桥 · 栈桥两端亮起一对回程灯',sound:'bell'})
  }),
  sanjiang: Object.freeze({
    day: Object.freeze({id:'sanjiang-water-mark',message:'双溪水尺 · 理缆水手正在高桩边复核水痕',sound:'oar'}),
    evening: Object.freeze({id:'sanjiang-mooring-lamps',message:'双溪系灯 · 候渡棚为夜船留出空舱牌',sound:'bell'})
  }),
  fist: Object.freeze({
    day: Object.freeze({id:'fist-board-start',message:'柳巷起拍 · 拳馆木板在街口响了三声',sound:'take'}),
    evening: Object.freeze({id:'fist-street-lamp',message:'拳馆收势 · 茶座灯下还留着一条练步线',sound:'bell'})
  }),
  fivephoenix: Object.freeze({
    day: Object.freeze({id:'fivephoenix-forge-open',message:'竹溪开炉 · 送锄农人把待修农具排到案边',sound:'take'}),
    evening: Object.freeze({id:'fivephoenix-forge-bank',message:'铁铺封火 · 炉房只留一盏灯照着修具架',sound:'bell'})
  }),
  eagle: Object.freeze({
    day: Object.freeze({id:'eagle-water-gauge',message:'芦湾读水 · 候船脚夫正在水尺边记下水痕',sound:'oar'}),
    evening: Object.freeze({id:'eagle-shelter-lamp',message:'芦湾泊灯 · 观水棚为晚船标出高埠位置',sound:'bell'})
  }),
  sand: Object.freeze({
    day: Object.freeze({id:'sand-salt-crystal',message:'盐湾晒晶 · 盐仓伙计把浅池白晶收进筐里',sound:'take'}),
    evening: Object.freeze({id:'sand-warehouse-close',message:'盐湾封仓 · 潮气上来前盐筐已经平码入库',sound:'bell'})
  }),
  whale: Object.freeze({
    day: Object.freeze({id:'whale-keel-yard',message:'海门开坞 · 校板学徒沿船肋检查第一道接缝',sound:'oar'}),
    evening: Object.freeze({id:'whale-yard-lamp',message:'海门收潮 · 船行茶棚亮灯提醒来客避开修坞',sound:'bell'})
  }),
  islands: Object.freeze({
    day: Object.freeze({id:'islands-tide-mark',message:'海岛退潮 · 岬上巡灯人沿白沙湾查看潮痕',sound:'oar'}),
    evening: Object.freeze({id:'islands-lighthouse',message:'北岬点灯 · 灯塔礁为回程船亮出第一道光',sound:'bell'})
  })
});

// Local scene anchors for the events whose space is already authored in the
// whitebox.  Other events fall back to their region spawn in the runtime, so
// a world response still has a visible place after a cold reload.
export const AMBIENT_FOCI = Object.freeze({
  'town-market': Object.freeze([-3.95, 0, 39.7]),
  'town-lanterns': Object.freeze([-4.45, 0, 40.5]),
  'road-caravan': Object.freeze([0, 0, -7]),
  'road-lamps': Object.freeze([0, 0, -7]),
  'temple-bell': Object.freeze([0, 3.6, -1.3]),
  'temple-evening': Object.freeze([0, 3.6, -1.3]),
  'wudang-cloud-hands': Object.freeze([0, 3.6, -1.3]),
  'wudang-lanterns': Object.freeze([23.6, 3.6, 2]),
  'emei-tea-buds': Object.freeze([-26, 3, -17.1]),
  'emei-cloud-bell': Object.freeze([28, 6.5, -51]),
  'huashan-sword-yard': Object.freeze([1, 4.8, 9]),
  'huashan-cliff-lamps': Object.freeze([34.8, 11.9, -26]),
  'kunlun-snow-melt': Object.freeze([-14, 2.88, -20.3]),
  'kunlun-listening-snow': Object.freeze([-23, 2.4, -5]),
  'kongtong-punch-yard': Object.freeze([6, 2.4, 3.5]),
  'kongtong-grotto-lamp': Object.freeze([-32, 6.65, -21.8]),
  'ming-workshop-open': Object.freeze([28, 2.95, -22]),
  'ming-workshop-lamps': Object.freeze([0, 4, -5.7]),
  'beggar-gruel-line': Object.freeze([12, 0, -5]),
  'beggar-river-lamps': Object.freeze([37.1, 0, 43.5]),
  'escort-ledger-open': Object.freeze([.2, 0, -17]),
  'escort-yard-close': Object.freeze([0, 0, -18]),
  'persia-dye-market': Object.freeze([-10, 0, 7]),
  'persia-lantern-loom': Object.freeze([7, 0, -6]),
  'vajra-horse-change': Object.freeze([5, 0, -8]),
  'vajra-night-rein': Object.freeze([12, 0, 16]),
  'wushan-plank-walk': Object.freeze([2.7, 0, -2.3]),
  'wushan-bridge-lamp': Object.freeze([2.8, 0, 12]),
  'sanjiang-water-mark': Object.freeze([20.4, 0, 9]),
  'sanjiang-mooring-lamps': Object.freeze([42.15, 0, 16.25]),
  'fist-board-start': Object.freeze([4, 0, -5]),
  'fist-street-lamp': Object.freeze([4, 0, 3]),
  'fivephoenix-forge-open': Object.freeze([-15, .26, 6]),
  'fivephoenix-forge-bank': Object.freeze([-10, .26, 9]),
  'eagle-water-gauge': Object.freeze([21.6, 0, 1]),
  'eagle-shelter-lamp': Object.freeze([-14, 0, 10]),
  'sand-salt-crystal': Object.freeze([2, 0, -9]),
  'sand-warehouse-close': Object.freeze([3, 0, 12]),
  'whale-keel-yard': Object.freeze([-15, .26, 9]),
  'whale-yard-lamp': Object.freeze([-11, .26, 14]),
  'islands-tide-mark': Object.freeze([2, 0, -20]),
  'islands-lighthouse': Object.freeze([2, 0, .4])
});

function eventFor(regionId, phase) {
  return AMBIENT_EVENTS[regionId]?.[phase] || AMBIENT_EVENTS.roads[phase] || AMBIENT_EVENTS.roads.day;
}

export function createAmbientEventClock({emit=()=>{},save=()=>{},initial}={}) {
  let key=initial?.key||'';
  let last=initial?.regionId
    ? {...eventFor(initial.regionId,initial.phase),focus:AMBIENT_FOCI[eventFor(initial.regionId,initial.phase).id],regionId:initial.regionId,phase:initial.phase==='evening'?'evening':'day',resolution:typeof initial.resolution==='string'?initial.resolution:'',consequence:typeof initial.consequence==='string'?initial.consequence:''}
    : null;
  const persist=()=>{
    if(!last)return null;
    save({key,lastId:last.id,regionId:last.regionId,phase:last.phase,resolution:last.resolution||'',consequence:last.consequence||''});
    return last;
  };
  return {
    tick({regionId,phase='day'}={}) {
      const nextPhase=phase==='evening'?'evening':'day';
      const nextKey=`${regionId||'roads'}:${nextPhase}`;
      if(nextKey===key)return null;
      key=nextKey;
      const event=eventFor(regionId,nextPhase);
      last={...event,focus:AMBIENT_FOCI[event.id],regionId:regionId||'roads',phase:nextPhase,resolution:'',consequence:''};
      emit(last);
      persist();
      return last;
    },
    resolve(resolution,consequence='') {
      if(!last)return null;
      last={...last,resolution:typeof resolution==='string'?resolution:'',consequence:typeof consequence==='string'?consequence:''};
      persist();
      return {...last};
    },
    reset(){key='';last=null;},
    get state(){return last?{...last}:{key};}
  };
}
