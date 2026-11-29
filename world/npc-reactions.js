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
  }),
  'emei-tea-buds': Object.freeze({
    '看茶师姐': Object.freeze({text:'清音学舍今日只看嫩梢，看茶师姐把浅色芽叶分到对照盘里。',focus:[-33,1.98,-20],delay:0}),
    '守舍师姐': Object.freeze({text:'茶圃开了早课，守舍师姐把竹篓靠到石阶边，给认芽的人留出路。',focus:[-33,1.98,-20],delay:.28})
  }),
  'emei-cloud-bell': Object.freeze({
    '歇脚师妹': Object.freeze({text:'暮云压低山脊，歇脚师妹把竹篓收进学舍，提醒晚行人沿有灯的石阶下山。',focus:[23,2.07,4],delay:0}),
    '看茶师姐': Object.freeze({text:'茶圃要收了，看茶师姐把最后一盘嫩梢移到檐下，等明早再摊开。',focus:[23,2.07,4],delay:.28})
  }),
  'huashan-sword-yard': Object.freeze({
    '持剑教习': Object.freeze({text:'剑坪开场，持剑教习把木牌扶正，先让后来者看清东阶的风向。',focus:[1,4.8,2.2],delay:0}),
    '守舍弟子': Object.freeze({text:'山风把练剑牌吹向东阶，守舍弟子退开一步，给收势的人让出空处。',focus:[1,4.8,2.2],delay:.28})
  }),
  'huashan-cliff-lamps': Object.freeze({
    '煮茶山客': Object.freeze({text:'削壁入夜，煮茶山客把亭边的茶灯移向石阶，给晚到的人认回阳台。',focus:[-11,11.1,-29],delay:0}),
    '守舍弟子': Object.freeze({text:'巡山灯沿崖亮起，守舍弟子收好木剑，确认过桥处的护路灯没有熄。',focus:[-11,11.1,-29],delay:.28})
  }),
  'kongtong-punch-yard': Object.freeze({
    '授拳教习': Object.freeze({text:'拳坪起拍，授拳教习把第一声木板敲慢，给新来的人留出守式距离。',focus:[6,2.4,-3],delay:0}),
    '看舍人': Object.freeze({text:'拳院开场，看舍人把练步线旁的座椅收拢，免得挡住收势的弟子。',focus:[6,2.4,-3],delay:.28})
  }),
  'kongtong-grotto-lamp': Object.freeze({
    '驿亭主人': Object.freeze({text:'观山窟收势，驿亭主人先点亮亭檐灯，给下山的人留一处看路的亮色。',focus:[16,8.665,-48],delay:0}),
    '看舍人': Object.freeze({text:'石阶灯影往下连，看舍人把回拳坪的路牌转向来客，免得夜里走错岔口。',focus:[16,8.665,-48],delay:.28})
  }),
  'ming-workshop-open': Object.freeze({
    '木作匠': Object.freeze({text:'石灯院开炉，木作匠把新立的斜撑推到案边，等水车匠来核对尺寸。',focus:[-24.7,2.8,-20.3],delay:0}),
    '水车匠': Object.freeze({text:'水车开始转，水车匠把轮叶旁的通道清出来，让来访者能看见传力轴。',focus:[-24.7,2.8,-20.3],delay:.28})
  }),
  'ming-workshop-lamps': Object.freeze({
    '守火人': Object.freeze({text:'石灯初上，守火人把商路灯牌挂到南口，先替晚到的客商照出炉房边界。',focus:[-5.5,2.8,-16],delay:0}),
    '领路人': Object.freeze({text:'工坊收灯，领路人把最后一盏灯引向东侧石道，提醒来客沿中轴回广场。',focus:[-5.5,2.8,-16],delay:.28})
  }),
  'beggar-gruel-line': Object.freeze({
    '分粥人': Object.freeze({text:'南埠开锅，分粥人按到岸先后摆好碗筷，先给刚下船的人留位。',focus:[16.5,0,43.65],delay:0}),
    '守灶人': Object.freeze({text:'灶火正旺，守灶人把米斗和水桶挪到一侧，让分粥的队伍沿饭棚排开。',focus:[16.5,0,43.65],delay:.28})
  }),
  'beggar-river-lamps': Object.freeze({
    '摆渡客': Object.freeze({text:'河埠收摊，摆渡客把最后一盏渡头灯挂到靠岸处，给晚客认准南边老街。',focus:[54,.45,-29],delay:0}),
    '说书人': Object.freeze({text:'渡头留灯，说书人把故事说慢一段，等最后一班船把客人送过来。',focus:[54,.45,-29],delay:.28})
  }),
  'escort-ledger-open': Object.freeze({
    '账房先生': Object.freeze({text:'平川开单，账房先生把两岸货单摊开，先在茶庄货栏旁压住纸角。',focus:[.2,0,-17],delay:0}),
    '渡船伙计': Object.freeze({text:'货单一开，渡船伙计清出前舱，给账房先生标出的茶盏留出干位。',focus:[.2,0,-17],delay:.28})
  }),
  'escort-yard-close': Object.freeze({
    '渡船伙计': Object.freeze({text:'镖局封院，渡船伙计把最后一批货移到后篷，提醒晚到的客人别靠近封线。',focus:[14.6,0,-.7],delay:0}),
    '账房先生': Object.freeze({text:'账房收灯，账房先生把路引和货单压回前案，等明早再接下一班船。',focus:[14.6,0,-.7],delay:.28})
  }),
  'persia-dye-market': Object.freeze({
    '染布商': Object.freeze({text:'西域织市开棚，染布商把新布卷挂到风口，让来客先看清颜色的层次。',focus:[7,0,-8],delay:0}),
    '织坊掌柜': Object.freeze({text:'织机起梭，织坊掌柜把经线边的空处让出来，免得来客碰到绷紧的线。',focus:[7,0,-8],delay:.28})
  }),
  'persia-lantern-loom': Object.freeze({
    '远行客商': Object.freeze({text:'织市收色，远行客商把最后一卷布移到灯下，给晚客看清经纬线。',focus:[-12,0,8],delay:0}),
    '染布商': Object.freeze({text:'灯下只留一架经线，染布商收好湿布卷，提醒夜行人从商旅茶棚绕开。',focus:[-12,0,8],delay:.28})
  }),
  'vajra-horse-change': Object.freeze({
    '管马人': Object.freeze({text:'石关换牌，管马人先给驿马添水，再把缰绳挂回棚口。',focus:[12,.26,16],delay:0}),
    '石关驿卒': Object.freeze({text:'里程牌换新，石关驿卒把下一站写进驿簿，给要赶路的人留出查牌位置。',focus:[12,.26,16],delay:.28})
  }),
  'vajra-night-rein': Object.freeze({
    '石关驿卒': Object.freeze({text:'石关入夜，石关驿卒把急客用的缰灯挂到歇马棚，照出空槽和水位。',focus:[12,.26,16],delay:0}),
    '管马人': Object.freeze({text:'歇马棚留灯，管马人收好草料袋，确认夜里牵马不会挡住关口。',focus:[12,.26,16],delay:.28})
  }),
  'wushan-plank-walk': Object.freeze({
    '栈头茶娘': Object.freeze({text:'峡口起雾，栈头茶娘把回程木牌转向桥北，给先过桥的人认路。',focus:[9,.26,18],delay:0}),
    '守栈山民': Object.freeze({text:'雾沿栈桥上来，守栈山民把栏边空处清出来，提醒后来者别贴着水面走。',focus:[9,.26,18],delay:.28})
  }),
  'wushan-bridge-lamp': Object.freeze({
    '守栈山民': Object.freeze({text:'山寨收桥，守栈山民在栈桥两端点起回程灯，等最后一批客人过桥。',focus:[9,.26,18],delay:0}),
    '栈头茶娘': Object.freeze({text:'桥头亮灯，栈头茶娘把茶棚门帘收好，给晚行人留一条不滑的路。',focus:[9,.26,18],delay:.28})
  }),
  'fist-board-start': Object.freeze({
    '练步学徒': Object.freeze({text:'柳巷起拍，练步学徒先踩稳第一道线，等拳馆教习敲出第二声。',focus:[8,0,5.7],delay:0}),
    '拳馆教习': Object.freeze({text:'拳馆开场，拳馆教习把练步线边的木板摆正，给后来者留下收势位置。',focus:[8,0,5.7],delay:.28})
  }),
  'fist-street-lamp': Object.freeze({
    '拳馆教习': Object.freeze({text:'拳馆收势，拳馆教习把茶座灯移到练步线旁，照出夜里的落脚点。',focus:[8,0,5.7],delay:0}),
    '练步学徒': Object.freeze({text:'街口留灯，练步学徒收好木板，沿茶座边把回拳馆的步线重新走了一遍。',focus:[8,0,5.7],delay:.28})
  }),
  'fivephoenix-forge-open': Object.freeze({
    '送锄农人': Object.freeze({text:'竹溪开炉，送锄农人把待修农具排到案边，先给炉房腾出过道。',focus:[-6,0,4],delay:0}),
    '修具铁匠': Object.freeze({text:'炉火起了，修具铁匠把锄头样件移到亮处，等送修的人核对刃口。',focus:[-6,0,4],delay:.28})
  }),
  'fivephoenix-forge-bank': Object.freeze({
    '修具铁匠': Object.freeze({text:'铁铺封火，修具铁匠把最后一件农具归架，炉房只留检修灯。',focus:[-10.8,.26,8.75],delay:0}),
    '送锄农人': Object.freeze({text:'炉房留灯，送锄农人把修好的锄具带离过道，等明早回来取用。',focus:[-10.8,.26,8.75],delay:.28})
  }),
  'eagle-water-gauge': Object.freeze({
    '候船脚夫': Object.freeze({text:'芦湾读水，候船脚夫把水尺刻痕记进驿簿，给下一班船留出水位。',focus:[20.6,0,9],delay:0}),
    '芦湾驿妇': Object.freeze({text:'水位落了一格，芦湾驿妇把观水棚的候船牌转向高埠，提醒来客先看水痕。',focus:[20.6,0,9],delay:.28})
  }),
  'eagle-shelter-lamp': Object.freeze({
    '芦湾驿妇': Object.freeze({text:'芦湾泊灯，芦湾驿妇把灯挂到观水棚边，给晚船标出高埠位置。',focus:[-14,0,10],delay:0}),
    '候船脚夫': Object.freeze({text:'观水棚亮灯，候船脚夫把缆绳收到干岸，留出晚客落脚的木板。',focus:[-14,0,10],delay:.28})
  }),
  'sand-salt-crystal': Object.freeze({
    '盐仓伙计': Object.freeze({text:'盐湾晒晶，盐仓伙计把浅池白晶收进筐里，先平码到盐仓门边。',focus:[3,0,12],delay:0}),
    '守滩盐户': Object.freeze({text:'盐花起了，守滩盐户把浅池边的盐筐移到干处，避免潮气打湿晶层。',focus:[3,0,12],delay:.28})
  }),
  'sand-warehouse-close': Object.freeze({
    '守滩盐户': Object.freeze({text:'盐湾封仓，守滩盐户趁潮气上来前把最后一筐盐平码入库。',focus:[3,0,12],delay:0}),
    '盐仓伙计': Object.freeze({text:'盐仓留灯，盐仓伙计把门闩和盐簿放回案上，等明早再开池。',focus:[3,0,12],delay:.28})
  }),
  'whale-keel-yard': Object.freeze({
    '校板学徒': Object.freeze({text:'海门开坞，校板学徒沿船肋检查第一道接缝，把松动的木楔放到案边。',focus:[-9,.26,7],delay:0}),
    '船坞木匠': Object.freeze({text:'船肋开工，船坞木匠把校板线拉直，让来客看清木板怎样贴合。',focus:[-9,.26,7],delay:.28})
  }),
  'whale-yard-lamp': Object.freeze({
    '船坞木匠': Object.freeze({text:'海门收潮，船坞木匠把修坞灯挂到茶棚边，提醒晚客避开船肋。',focus:[-9,.26,7],delay:0}),
    '校板学徒': Object.freeze({text:'船行留灯，校板学徒收好木楔，沿干燥的边线回到茶棚。',focus:[-9,.26,7],delay:.28})
  }),
  'islands-tide-mark': Object.freeze({
    '岬上巡灯人': Object.freeze({text:'海岛退潮，岬上巡灯人沿白沙湾查看潮痕，先在木桥口留下记号。',focus:[4,.26,22],delay:0}),
    '北岬守灯人': Object.freeze({text:'潮线退开，北岬守灯人把灯塔礁的方向牌转向回程桥，给晚到的人认路。',focus:[4,.26,22],delay:.28})
  }),
  'islands-lighthouse': Object.freeze({
    '北岬守灯人': Object.freeze({text:'北岬点灯，北岬守灯人把第一道光调向灯塔礁，等回程船认出白沙湾。',focus:[3,.26,1],delay:0}),
    '岬上巡灯人': Object.freeze({text:'礁上亮起航标，岬上巡灯人沿木桥查看潮痕，确认夜里仍有干路可走。',focus:[3,.26,1],delay:.28})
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
