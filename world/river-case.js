// The town's water dispute is part of the player's local journey. A receipt and
// its purse mutation are saved together so reopening a conversation is harmless.
export const riverStations = {
  shen: { name: '沈姨', action: '接茶单', x: -2.65, z: 41 },
  yun: { name: '云生', action: '问桥况', x: -3.15, z: 1.8 },
  ferry: { name: '杜艄公', action: '看水尺', x: 35.1, z: -.85 },
  clerk: { name: '阿简', action: '验货签收', x: 34.7, z: -14.5 },
  archive: { name: '过桥书铺', action: '查旧票', x: 17.1, z: -23.4 },
  hearing: { name: '北门公案', action: '议水约', x: -3.7, z: -38.1 }
};

const routeReviews = Object.freeze({
  ferry: '你按约付清东渡船钱。杜艄公把旧船账收进抽屉，往后遇到水尺异常会先来南门报信。',
  detour: '你绕北门旧道送到茶。北门的石刻路牌添了一道新刻线，脚夫们开始把这条旧道当作备用货路。',
  negotiated: '你替茶栈记下船账。杜艄公答应把下一班船的空舱留给赈茶，沈姨的茶票上多了一枚议价印。'
});

// The hearing's decision should leave one small, actionable trace in the town.
// This is separate from npcMemory.riverRoute: it is a persisted follow-up that
// the player can physically return to and archive after the route is over.
const aftercareOutcomes = Object.freeze({
  ferry: Object.freeze({
    label: '归档 · 东渡船账',
    title: '东渡后果 · 旧船账归档',
    short: '旧船账',
    body: '杜艄公把水尺上的泥线抄进船账。以后再遇水尺突涨，南门会先收到一声报信；你把这张东渡回条压进南门台账。'
  }),
  detour: Object.freeze({
    label: '归档 · 北门路牌',
    title: '北门后果 · 旧道路牌归档',
    short: '旧道路牌',
    body: '北门石刻添上的新线已经干了。脚夫把这条旧道当作备用货路，你把路牌拓记交给南门，下一趟绕行便有了明确去处。'
  }),
  negotiated: Object.freeze({
    label: '归档 · 赈茶议价印',
    title: '议价后果 · 空舱牌归档',
    short: '空舱牌',
    body: '杜艄公把下一班船的空舱留给赈茶。你把议价印登记在南门，下一次运茶可以先按这张空舱牌找船。'
  })
});

// Once the route consequence is archived, the market keeps one concrete
// handoff item visible beside the ledger. This is a physical trace of the
// player's choice, separate from dialogue-only route memory.
const aftercareGoods = Object.freeze({
  ferry: Object.freeze({title:'东渡回条 · 船灯',description:'旧船灯和水尺回条已经挂到南门台账旁。下次水尺突涨，短驳会先走高埠。'}),
  detour: Object.freeze({title:'北门路牌 · 备用绳',description:'北门旧道的拓记和备用绳放在台边。绕行的茶箱到了岔口，可以照新刻线接着走。'}),
  negotiated: Object.freeze({title:'空舱牌 · 交接绳',description:'议价印和北岸交接绳已经留在台边。下一班赈茶货队可凭空舱牌直接找船。'})
});

export function riverAftercareReview(s) {
  return aftercareOutcomes[s?.route] || aftercareOutcomes.ferry;
}

export function riverAftercareGoods(s) {
  if (s?.aftercare !== 'done') return null;
  return aftercareGoods[s?.route] || aftercareGoods.ferry;
}

export function riverRouteReview(s) {
  return routeReviews[s?.route] || routeReviews.ferry;
}

export function riverOutcomeSnapshot(s) {
  return {
    day: s?.day === 2 ? 2 : 1,
    route: ['ferry','detour','negotiated'].includes(s?.route) ? s.route : 'ferry',
    order: ['offered','carrying','shipped','delivered'].includes(s?.order) ? s.order : 'offered',
    receipt: Number.isFinite(s?.receipt) ? s.receipt : 28,
    water: s?.water === true,
    paper: s?.paper === true,
    end: typeof s?.end === 'string' ? s.end : '',
    returned: s?.returned === true,
    routeReview: s?.routeReview === true
  };
}

export function riverOutcomeDiff(before, after) {
  const left=riverOutcomeSnapshot(before),right=riverOutcomeSnapshot(after),diff={};
  for(const key of Object.keys(left)) if(left[key]!==right[key]) diff[key]={before:left[key],after:right[key]};
  return diff;
}

const outcomes = {
  rotate: ['分时行水', '两岸换班看尺。午时开桥，晚间卸水，船家的桌脚终于不用再锯短。'],
  protect: ['先护下游', '西桥留作检修。茶商改走东桥，渡户把矮桌从屋梁上搬了下来。'],
  market: ['保市偿损', '西桥开市。两家茶行在赔付簿上盖了章，杜艄公留下第一张修船收条。']
};

const routeIncidents = Object.freeze({
  ferry: Object.freeze({
    title: '东渡 · 水尺突涨',
    focus: Object.freeze({x:35.1,y:1.25,z:-.85}),
    body: '船刚离桩，水尺又跳高一格。杜艄公把茶篓往船舱里拖，缆绳在湿木上打滑。',
    help: ['帮忙压住茶篓', 'ferry-secured', '你压住篓封，杜艄公把船头转进缓流。茶叶没有沾水。', 'take'],
    skip: ['先让船开', 'ferry-rushed', '杜艄公咬牙收紧缆绳，茶篓安稳了，但他把这次水急记进了船账。', 'greet']
  }),
  detour: Object.freeze({
    title: '北门旧道 · 路牌松脱',
    focus: Object.freeze({x:0,y:1.1,z:-31}),
    body: '雨脚把一块石刻路牌冲歪了。旧道分出两道浅辙，挑担的脚夫都停在路口等认路。',
    help: ['扶正路牌', 'marker-repaired', '你把路牌扶回原槽，后来的人沿着新刻线继续赶路。', 'step'],
    skip: ['留下记号再走', 'marker-marked', '你用茶绳在树枝上打结，脚夫有了临时方向，但旧道仍要慢走。', 'greet']
  }),
  negotiated: Object.freeze({
    title: '东石桥 · 船账受潮',
    focus: Object.freeze({x:35.1,y:1.25,z:-.85}),
    body: '议价船账被水花打湿，杜艄公按住纸角，等你决定是否替他护住那枚议价印。',
    help: ['替他护住船账', 'ledger-covered', '你用油布压住船账，议价印没有晕开，下一班船仍认这笔约定。', 'take'],
    skip: ['先把茶送到', 'ledger-wet', '杜艄公把湿账夹进木匣，议价印还能辨认，但往后要多核一遍。', 'greet']
  })
});

const routeIncidentReviews = Object.freeze({
  'ferry-secured': '途中水尺突涨时你帮忙压住茶篓，茶叶没有沾水。',
  'ferry-rushed': '途中水尺突涨，杜艄公把这次水急记进了船账。',
  'marker-repaired': '途中北门路牌松脱，你把石刻路牌扶回原槽。',
  'marker-marked': '途中北门路牌松脱，你用茶绳给脚夫留下了临时记号。',
  'ledger-covered': '途中船账受潮，你替杜艄公护住了议价印。',
  'ledger-wet': '途中船账受潮，议价印仍在但需要再核一遍。'
});

export function riverJournal(s, combat = null) {
  const entries = [];
  if (s?.opened) {
    entries.push('沈姨托付周转钱 30 文。');
    if (s.order !== 'offered') entries.push('沈姨处购茶 −18 文。');
    if (s.route === 'ferry' && ['shipped','delivered'].includes(s.order)) entries.push('东渡雇船 −4 文。');
    if (s.order === 'delivered') entries.push('北岸签收 +'+s.receipt+' 文。');
    if (s.route === 'detour') entries.push('运输路线 · 绕北门旧道，避开东渡。');
    if (s.route === 'negotiated') entries.push('运输路线 · 与杜艄公议价，运费记入下次船账。');
    if (s.credit === 'lent') entries.push('垫茶 −2 文 · 碗底还有两文待收。');
    if (s.credit === 'settled') entries.push('垫茶 −2 文；次日从碗底收回 +2 文。');
    if (s.water) entries.push('实见 · 水尺的泥痕比晴市票标的水位高两格。');
    if (s.paper) entries.push('实见 · 十七张旧票的第四栏，留着同一枚代押。');
    if (s.promise) entries.push('桥头之约 · '+({waiting:'云生答应收摊前在桥边等你。',kept:'你赶上了约定，云生愿为实测作证。',late:'你错过了赴约，云生的巡桥簿仍可查阅。'}[s.promise]));
    if (s.routeEvent && routeIncidentReviews[s.routeEvent]) entries.push('途中插曲 · '+routeIncidentReviews[s.routeEvent]);
    if (s.end) entries.push('两岸议定 · '+outcomes[s.end][0]+'。');
    if (s.routeReview) entries.push('路线回访 · '+riverRouteReview(s));
    if (s.aftercare === 'pending') entries.push('路线后果 · '+riverAftercareReview(s).short+'待归档。');
    if (s.aftercare === 'done') entries.push('路线后果 · '+riverAftercareReview(s).short+'已归档。');
  }
  if (combat?.outcome && combat.impression) entries.push('东桥切磋 · '+combat.impression+'。');
  return entries;
}

export function riverObjective(s) {
  if (!s?.opened) return ['shen','南门找沈姨'];
  if (s.order === 'offered') return ['shen','向沈姨取茶'];
  if (s.order === 'carrying') return ['ferry','沿南岸往东，给杜艄公交运费'];
  if (s.order === 'shipped') {
    if (s.route === 'detour') return ['clerk','沿北门旧道到北岸，找阿简签收'];
    if (s.route === 'negotiated') return ['clerk','过东石桥到北岸，找阿简签收'];
    return ['clerk','过东石桥，找阿简签收'];
  }
  if (!s.water) return ['ferry','去东渡读水尺'];
  if (!s.paper) return ['archive','进书铺比对旧票'];
  if (s.day === 1) return ['shen','回南门找沈姨收摊'];
  if (!s.end) return ['hearing','到北门议水约'];
  return ['shen','回南门听沈姨的回话'];
}

// A compact, durable mission spine for the HUD.  The compass tells the player
// where to go; this tells them how much of the agreement has actually been
// carried through, including the optional post-route archive.
export function riverProgress(s) {
  const steps = [
    ['接下茶单', s?.opened === true],
    ['茶篓出货', ['shipped','delivered'].includes(s?.order)],
    ['北岸签收', s?.order === 'delivered'],
    ['查水尺', s?.water === true],
    ['查旧票', s?.paper === true],
    ['议定水约', typeof s?.end === 'string' && s.end.length > 0],
    ['归档后果', s?.aftercare === 'done']
  ];
  const done = steps.reduce((sum,[,complete])=>sum+(complete?1:0),0);
  const next = steps.find(([,complete])=>!complete)?.[0] || '已完成';
  return {done,total:steps.length,next,complete:done===steps.length};
}

export function openRiverCase(journey, ledger, save, card, sound, dawn, evening, message=()=>{}, beat=()=>{}, taskHandoff=()=>{}) {
  const raw = journey.riverCase || {};
  const orders = ['offered','carrying','shipped','delivered'];
  const state = journey.riverCase = {
    opened: raw.opened === true, order: orders.includes(raw.order) ? raw.order : 'offered',
    day: raw.day === 2 ? 2 : 1, receipt: [22,24,26,28].includes(raw.receipt) ? raw.receipt : 28,
    water: raw.water === true, paper: raw.paper === true,
    credit: ['lent','settled'].includes(raw.credit)?raw.credit:'',
    promise: ['waiting','kept','late'].includes(raw.promise) ? raw.promise : '',
    routeEvent: typeof raw.routeEvent === 'string' ? raw.routeEvent : '',
    route: ['ferry','detour','negotiated'].includes(raw.route) ? raw.route : 'ferry',
    end: Object.hasOwn(outcomes,raw.end) ? raw.end : '', returned: raw.returned === true,
    routeReview: raw.routeReview === true,
    aftercare: raw.aftercare === 'done' ? 'done' : (raw.aftercare === 'pending' || Object.hasOwn(outcomes,raw.end) ? 'pending' : '')
  };
  const bridgeClosed = () => state.opened && state.order !== 'offered' && (!state.end || state.end === 'protect' || state.end==='rotate' && evening());
  const portraits={shen:'shen',yun:'yun',ferry:'du',clerk:'jian'};
  let speaker=null;
  function say(title,body,choices=[],sub='天衡之局 · '+(state.day===1?'头一日':'次日')) {
    const station=riverStations[speaker];
    const item={title,sub,body:'<p>'+body+'</p>',portrait:portraits[speaker],speaker:station?.name,stage:station&&portraits[speaker]?'dialogue':undefined,focus:station&&portraits[speaker]?{x:station.x,y:0,z:station.z}:undefined};
    if (choices.length) {
      item.opts=choices.map(([label])=>label);
      item.onPick=i=>choices[i]?.[1]();
    }
    card(item);
  }
  function evidence(key,title,description) {
    state[key]=true; save();sound('take');say(title,description);
  }
  function rememberNetwork() {
    if (!journey.npcMemory || typeof journey.npcMemory !== 'object') journey.npcMemory={};
    journey.npcMemory.riverRoute={route:state.route,receipt:state.receipt,event:state.routeEvent||'',end:state.end,reviewed:true};
  }
  function routeIncident(route, after) {
    if (state.routeEvent) { after(); return; }
    const event=routeIncidents[route];
    if (!event) { after(); return; }
    const choose=(result)=>{if(state.routeEvent)return;state.routeEvent=result[1];save();sound(result[3]);beat({kind:'incident',x:event.focus.x,y:event.focus.y,z:event.focus.z,duration:.9,message:'中途插曲 · '+event.title});message(result[2]);after();};
    say(event.title,event.body,[
      [event.help[0],()=>choose(event.help)],
      [event.skip[0],()=>choose(event.skip)]
    ],'天衡之局 · 河上插曲');
  }
  function offerTea() {
    if (!state.opened) {
      say('沈姨把茶篓挪出雨檐','“人家等着这篓茶办赈棚。你肯跑一趟？我借你三十文作本，茶十八，船四。今儿签收二十八，隔夜只收二十二。”',[
        ['接下周转钱',()=>{if(state.opened)return;state.opened=true;ledger.earn('沈姨托本',30,30);taskHandoff({kind:'handoff',x:riverStations.shen.x,y:1.25,z:riverStations.shen.z,duration:1.35,message:'任务交接 · 茶篓与南岸路线'});offerTea();}],
        ['先走走',()=>{}]
      ]);return;
    }
    if(state.order==='offered'){
      say('南门 · 赈茶单','一篓干茶十八文；渡资到码头另付四文。钱篓里现有 '+ledger.purse.balance+' 文。',[
        ['付 18 文，把茶带上',()=>{
          if(state.order!=='offered')return;
          if(!ledger.pay(18,'南门买茶',()=>state.order='carrying')){say('还差茶本','长街旧书摊有送书短工。赚足十八文再来，沈姨会替你留着茶。');return;}
          sound('take');say('沈姨系好篓口','一声桥锣从河上响起。西边的正桥拉起了横木。沿南岸往东，带着茶去找杜艄公。');
        }],['稍后再取',()=>{}]
      ]);return;
    }
    if(state.day===2 && state.credit==='lent'){
      say('沈姨翻过一只粗瓷碗','碗底压着两文钱。“挑担的孩子天刚亮就来还了，你垫的，你自己收。”',[
        ['收回 2 文',()=>{if(state.credit!=='lent')return;state.credit='settled';ledger.earn('还垫茶钱',2,2);offerTea();}],
        ['先让沈姨保管',()=>{}]
      ]);return;
    }
    if(state.end){state.returned=true;state.routeReview=true;if(!state.aftercare)state.aftercare='pending';rememberNetwork();save();message('天衡之局完成 · '+outcomes[state.end][0]);say('沈姨收起两岸的回条',outcomes[state.end][1]+' '+riverRouteReview(state)+' 沈姨把写着你名字的茶票折好，夹进账簿。',[],'天衡之局 · '+outcomes[state.end][0]);return;}
    if(state.day===1) {
      const late=state.order!=='delivered';
      say('沈姨拨了拨灯芯',late?'茶栈还没签收。此刻收摊，这篓茶明天只能卖二十二文。':'茶账已经对清。明日开案，两岸要商议这十七年的水约。',[
        ['继续今日的行程',()=>{}],
        ['收摊，过一夜',()=>{if(state.day!==1)return;state.day=2;if(state.promise==='waiting')state.promise='late';dawn();save();say('次日清晨','渡口的水退下去，旧泥痕还留在木尺上。北门树下已经摆好了公案。');}]
      ]);return;
    }
    say('南门茶幌',riverObjective(state)[1]+'。');
  }
  function aftercare() {
    if (!state.end) { say('南门回条台账','两岸还没有落款。先完成北门公案，再回来归档路线后果。'); return; }
    const review=riverAftercareReview(state);
    if (state.aftercare === 'done') { say(review.title,review.body+' 这张回条已经在南门台账里。',[],'天衡之局 · 路线后果'); return; }
    state.aftercare='done';
    const gain=ledger.earn('路线回条',3,3);
    save();sound('take');message('路线后果已归档 · '+review.short+' · +'+gain+' 文');
    say(review.title,review.body+' 台账另记 +'+gain+' 文的回条费。',[],'天衡之局 · 路线后果');
  }
  function atFerry(){
    const choices=[['核对水尺',()=>evidence('water','东渡 · 木尺','你用手拂开浮泥。水面在第三格，昨夜的湿痕却在第五格。杜艄公把矮桌翻过来，桌脚上有年年锯短的旧茬。')]];
    if(state.order==='carrying')choices.unshift(['付 4 文装船',()=>{
      if(state.order!=='carrying')return;
      if(!ledger.pay(4,'东渡运费',()=>{state.order='shipped';state.route='ferry';})){say('船钱还差一点','杜艄公先替你留着舱位。可以到旧书摊领一趟送书短工。');return;}
      sound('pour');routeIncident('ferry',()=>say('茶篓已过水','杜艄公把茶送向北岸。沿东石桥过河，到桥头青篷下找阿简领签收钱。'));
    }],['绕北门旧道，省下船钱',()=>{
      if(state.order!=='carrying')return;
      state.order='shipped';state.route='detour';save();sound('step');routeIncident('detour',()=>say('北门旧道','你把茶篓绑紧，沿北门旧道绕过东渡。沿途的石刻路牌替你认路，茶隔夜后按二十四文签收。'));
    }],['替茶栈说情，先记船账',()=>{
      if(state.order!=='carrying')return;
      state.order='shipped';state.route='negotiated';save();sound('greet');routeIncident('negotiated',()=>say('杜艄公点头','你把沈姨的赈茶单递给杜艄公。他答应先放船，运费记在下次船账，今日按二十六文签收。'));
    }]);
    say('杜艄公 · 东渡','“西桥封了，东桥还能过人。你看这尺子，昨儿市上写的是晴，我家门槛底下流的可是真水。”',choices);
  }
  function atClerk(){
    if(state.order==='shipped'){
      const amount=state.day===1?(state.route==='detour'?24:state.route==='negotiated'?26:28):22;
      const settlement=state.day===1
        ? (state.route==='detour'?'绕行多走一段，按二十四文签收。':state.route==='negotiated'?'船账后结，按二十六文签收。':'按今日原价结二十八文。')
        : '茶隔了一夜，依约结二十二文。';
      say('阿简翻开赈茶收簿','篓封完好。'+settlement,[
        ['交茶，收 '+amount+' 文',()=>{
          if(state.order!=='shipped')return;
          state.order='delivered';state.receipt=amount;ledger.earn('赈茶签收',amount,amount);sound('take');message('赈茶已签收 · +'+amount+' 文');
          say('北岸 · 茶款两清','阿简把钱一枚枚数给你，又悄悄推来半张纸：“要是真想知道那天的水去了哪儿，去书铺查第四栏。”');
        }],['暂留货单',()=>{}]
      ]);return;
    }
    if(state.order==='delivered' && state.day===1 && !state.credit){
      say('阿简压住茶碗','挑担的孩子嗓子都哑了，翻遍衣袋还差两文。阿简朝南门一指：“肯替他垫上，明早沈姨在碗底给你留钱。”',[
        ['替他垫 2 文',()=>{if(state.credit)return;if(ledger.pay(2,'垫茶钱',()=>state.credit='lent'))say('一碗热茶','他捧起粗瓷碗，小心地记下了你的名字。');else say('钱袋见底','孩子朝你点点头，先去帮人卸货。');}],
        ['先去查票',()=>{}]
      ]);return;
    }
    say('阿简 · 北岸收货处',state.order==='delivered'?'“你那笔茶钱已经签收。往西走，过桥书铺砚台旁边压着历年的水票。”':'阿简替茶栈守着收簿，要见到杜艄公送来的篓封才能付钱。');
  }
  function atBridge(){
    if(!state.promise && state.day===1){
      say('云生把斗笠按低','“劳你跑东桥。收摊前再到这里来一趟，我让你看看两岸换班时的水刻。”',[
        ['应下桥头之约',()=>{state.promise='waiting';save();say('云生在簿上画了一笔','“送罢茶再回来，我等你。”');}],['这趟先不应约',()=>{}]
      ]);return;
    }
    if(state.promise==='waiting'&&state.order==='delivered'&&state.day===1){state.promise='kept';save();say('云生践约','你们在锣声里对过两岸的水刻。云生收好巡桥簿：“明天公案前，我替你把这话说一遍。”');return;}
    say('云生 · 巡桥簿',state.promise==='late'?'“昨儿我等到灯灭。不过簿子在这里，你还可以自己读。”':bridgeClosed()?'桥头横木还在。沿南堤向东，到第二座桥过河。':'“从西桥上可以看见两岸。走时留意水尺。”');
  }
  function atHearing(){
    if(state.end){say('北门 · 新水约',outcomes[state.end][1],[],outcomes[state.end][0]);return;}
    if(state.order!=='delivered'||!state.water||!state.paper||state.day!==2){say('北门 · 两岸公案',riverObjective(state)[1]+'。两岸要见到签收单、水尺实测和旧票，次日才开案。');return;}
    const options=Object.entries(outcomes).map(([key,[label,consequence]])=>[label,()=>{
      say('在水约上落款',consequence,[
        ['署名议定',()=>{if(state.end)return;state.end=key;save();sound('bell');say('两岸收下新约',consequence+' 回南门，把回条交给沈姨。',[],'天衡之局 · '+label);}],
        ['再听别的办法',atHearing]
      ]);
    }]);
    say('北门树下 · 两岸议水', '晴市票放在巡桥簿旁。'+(state.promise==='kept'?'云生到场作证。':'杜艄公举起标着旧泥线的木尺。')+'你亲眼看过两份证据。两岸等你提出水约。',options);
  }
  function interact(key){
    speaker=key;
    if(key==='shen'){offerTea();return;}
    if(!state.opened){say(riverStations[key].name,'南门的沈姨正等一个肯替两岸跑腿的人。');return;}
    if(key==='ferry')atFerry();
    if(key==='clerk')atClerk();
    if(key==='yun')atBridge();
    if(key==='hearing')atHearing();
    if(key==='archive')evidence('paper','过桥书铺 · 第四栏','你把旧票按年排开。十七年前那页写着“急借一夜”；往后每一年，受水户的署名都被同一枚代押盖住。');
  }
  function aftercareLabel() {
    return state.end && state.aftercare !== 'done' ? riverAftercareReview(state).label : null;
  }
  return {state,interact,aftercare,aftercareLabel,aftercareReview:riverAftercareReview,bridgeClosed};
}
