const TOWN_SCHEDULES = Object.freeze({
  '客栈掌柜': Object.freeze({
    period: 48,
    stops: Object.freeze([[-23, .51, 18], [-18, .51, 14]]),
    day: '白天在客栈迎客，入夜后会到前桌清点住客名册。',
    evening: '掌柜正在核对住客名册，若要投宿请先等他收好账。',
    stock: Object.freeze(['通铺还有空位','灯下只留一间空房'])
  }),
  '煮茶人': Object.freeze({
    period: 48,
    stops: Object.freeze([[16.8, .4, 11.8], [21.2, .4, 17.2]]),
    day: '水还温着，煮茶人守在茶桌旁看火候。',
    evening: '暮色落到水面，煮茶人把茶罐带到临水席边。',
    stock: Object.freeze(['清茶可试一盏','只留温茶和一壶热水'])
  }),
  '抄书人': Object.freeze({
    period: 48,
    stops: Object.freeze([[22.2, .51, -29.4], [19.5, .51, -25.1]]),
    day: '抄书人正在书铺整理山川行记。',
    evening: '灯亮以后，抄书人会把当天的地图带到街口复核。',
    stock: Object.freeze(['旧票和山川行记可查','灯下只开放水票第四栏'])
  }),
  '押镖师傅': Object.freeze({
    period: 48,
    stops: Object.freeze([[-19, .51, -32], [-24, .51, -26]]),
    day: '押镖师傅在驿站检查货单和驮包。',
    evening: '押镖师傅到门口点货，准备下一班出镇的驿车。',
    stock: Object.freeze(['平川镖单可接一件','夜车只收轻货和急件'])
  }),
  '行旅货郎': Object.freeze({
    period: 48,
    stops: Object.freeze([[-6.9, .51, 34], [-9.5, .51, 27]]),
    day: '货郎在杂货摊前理绳、火折和路牌，替远行人补齐行囊。',
    evening: '货郎把摊子收向旧书巷，只留灯油和雨布给晚归的人。',
    stock: Object.freeze(['粗绳、火折、路牌','灯油、雨布'])
  }),
  '热汤摊主': Object.freeze({
    period: 48,
    stops: Object.freeze([[6.9, .51, 34], [10.2, .51, 30]]),
    day: '汤摊主在南街看火，现煮的汤面给脚夫和香客垫脚。',
    evening: '汤摊主把锅移到灯下，夜里只做热汤和一碗清粥。',
    stock: Object.freeze(['热汤面和街坊粥','热汤和清粥'])
  }),
  '结伴行路人': Object.freeze({
    period: 48,
    stops: Object.freeze([[1.6, 0, -43.5], [-1.8, 0, -39]]),
    day: '结伴行路人在树荫下等同路人，先把出镇的路牌认熟。',
    evening: '入夜后结伴行路人移到北门边，替晚归的人指认回镇的路。',
    stock: Object.freeze(['同行位置可约','只带一盏回镇灯'])
  }),
  '南门脚夫': Object.freeze({
    period: 48,
    stops: Object.freeze([[3.8, 0, 39], [0.6, 0, 36]]),
    day: '南门脚夫在门边清点扁担和绳结，替茶户把货送到街内。',
    evening: '天暗后脚夫把担子收向南街，只接短途急件和回门货。',
    stock: Object.freeze(['扁担、粗绳可借','只接短途急件'])
  })
});

// Waystop residents keep a short, local circuit as the player moves through
// the wider map. The second stop stays within the same courtyard or landing,
// so a schedule adds life without making a quest target disappear across the
// region.
const WAYSTOP_SCHEDULES = Object.freeze({
  '染布商': Object.freeze({period:48,stops:Object.freeze([[7,0,-8],[6,0,-5]]),day:'染布商在织架旁理顺经线，先把深浅两卷分开。',evening:'染布商把布卷收进里棚，只留一盏灯给晚到的客商。',stock:Object.freeze(['经线与染料可看','灯下只接小卷'])}),
  '管马人': Object.freeze({period:48,stops:Object.freeze([[12,.26,16],[9,.26,16]]),day:'管马人在槽边添草，过关的驿马先喝水再上路。',evening:'管马人把夜草推到棚内，门边只留给报到的换马客。',stock:Object.freeze(['草料和清水','夜草与换牌'])}),
  '栈头茶娘': Object.freeze({period:48,stops:Object.freeze([[9,.26,18],[10,.26,14]]),day:'栈头茶娘在桥口整理茶票，过栈的脚夫先认木牌。',evening:'栈头茶娘把茶票移到檐下，雾起时仍给回程客留一盏灯。',stock:Object.freeze(['干茶与茶票','灯下茶票'])}),
  '理缆水手': Object.freeze({period:48,stops:Object.freeze([[20.4,0,9],[22,0,9]]),day:'理缆水手在缆绳棚边盘绳，先给渡头留出落脚处。',evening:'理缆水手把余绳收向高桩，夜里靠岸要先看灯号。',stock:Object.freeze(['缆绳和水尺回条','高桩灯号'])}),
  '练步学徒': Object.freeze({period:48,stops:Object.freeze([[8,0,5.7],[10,0,5]]),day:'练步学徒在第一道线边热身，等教习敲板起拍。',evening:'练步学徒把木板收回廊下，夜里只复习收势步。',stock:Object.freeze(['步线可练','收势线可看'])}),
  '送锄农人': Object.freeze({period:48,stops:Object.freeze([[-6,0,4],[-4,0,5]]),day:'送锄农人在竹棚边看修具，等铁匠把木柄装稳。',evening:'送锄农人把农具靠到棚里，留一把手灯给晚来的乡亲。',stock:Object.freeze(['待修锄具','手灯与木柄'])}),
  '候船脚夫': Object.freeze({period:48,stops:Object.freeze([[20.6,0,9],[18,0,10]]),day:'候船脚夫在水尺旁记水痕，茶箱交接先按岸线排好。',evening:'候船脚夫把短驳牌移到棚下，夜船靠岸先报水位。',stock:Object.freeze(['短驳绳结','夜船水位牌'])}),
  '盐仓伙计': Object.freeze({period:48,stops:Object.freeze([[-10,.26,7],[-12,.26,8]]),day:'盐仓伙计在浅池边收晶，先把湿盐与干盐分筐。',evening:'盐仓伙计把盐筐平码进仓，潮气重时只开内门。',stock:Object.freeze(['盐筐与晒晶','内仓干盐'])}),
  '校板学徒': Object.freeze({period:48,stops:Object.freeze([[-9,.26,7],[-7,.26,6]]),day:'校板学徒沿船肋检查木板，先找出受潮的接缝。',evening:'校板学徒把木尺收回坞边，灯下只复核船肋编号。',stock:Object.freeze(['木尺与船板','船肋编号'])}),
  '岬上巡灯人': Object.freeze({period:48,stops:Object.freeze([[4,.26,22],[5,.26,20]]),day:'岬上巡灯人在灯塔礁边添油，先看白沙湾的潮痕。',evening:'岬上巡灯人沿北岬巡灯，回程客可按灯号认岸。',stock:Object.freeze(['灯油与潮簿','北岬灯号'])})
});

const ROUTE_MEMORY = Object.freeze({
  '抄书人': Object.freeze({
    ferry: Object.freeze({stock:'东渡船账回条可查',speech:'抄书人把杜艄公的船账回条压在第四栏，往后遇到水尺异常会先抄一份。'}),
    detour: Object.freeze({stock:'北门旧道路牌抄本可查',speech:'抄书人新添了北门旧道的路牌抄本，脚夫来问路时不必再翻全册。'}),
    negotiated: Object.freeze({stock:'赈茶议价印可查',speech:'抄书人把赈茶议价印描进水约册，下一班船的空舱有了凭据。'})
  }),
  '行旅货郎': Object.freeze({
    ferry: Object.freeze({stock:'水尺异常便宜船灯',speech:'货郎听说杜艄公会先报水尺异常，摊边多备了两盏船灯。'}),
    detour: Object.freeze({stock:'北门路牌和备用绳',speech:'货郎把北门旧道的路牌列进货单，绕行的脚夫可以顺手补绳。'}),
    negotiated: Object.freeze({stock:'赈茶空舱牌和雨布',speech:'货郎收到下一班空舱的消息，给赈茶脚夫留了雨布和醒目的空舱牌。'})
  }),
  '押镖师傅': Object.freeze({
    ferry: Object.freeze({stock:'东渡签收副本可查',speech:'押镖师傅把东渡回条夹进货单，下一趟沿河押运会先核水尺。'}),
    detour: Object.freeze({stock:'北门旧道护送单可查',speech:'押镖师傅在北门旧道护送单上补了路牌位置，绕行的驮队不用再摸黑找岔口。'}),
    negotiated: Object.freeze({stock:'空舱借渡批注可查',speech:'押镖师傅把议价借渡的批注写进空舱单，下一班货队可以照单交接。'})
  }),
  '南门脚夫': Object.freeze({
    ferry: Object.freeze({stock:'河埠短驳可约',speech:'南门脚夫听说东渡水尺涨了，先把短驳路线挪到高埠，免得茶箱泡水。'}),
    detour: Object.freeze({stock:'旧道补绳可借',speech:'南门脚夫把备用绳挂到北门路牌旁，绕行的茶箱到了岔口就能补牢。'}),
    negotiated: Object.freeze({stock:'空舱交接可约',speech:'南门脚夫认下空舱牌的记号，议价借渡的茶箱会在交接前先点一遍。'})
  }),
  '候镖人': Object.freeze({
    ferry: Object.freeze({stock:'东渡水尺护送单可查',speech:'候镖人听说东渡水尺涨过，接下一趟护送时会先把船账回条压在货单上。'}),
    detour: Object.freeze({stock:'北门旧道护送单可查',speech:'候镖人把北门旧道的路牌位置记进护送单，绕行的茶箱到了岔口就有人接应。'}),
    negotiated: Object.freeze({stock:'空舱借渡护送单可查',speech:'候镖人认得议价借渡的空舱牌，下一班货队会按记号在北岸交接。'})
  }),
  '摆渡客': Object.freeze({
    ferry: Object.freeze({stock:'旧船灯、油纸',speech:'摆渡客听说东渡的水尺异常，先把旧船灯和油纸摆到后河埠，免得夜里摸黑过水。'}),
    detour: Object.freeze({stock:'路牌拓片、备用绳',speech:'摆渡客认得北门旧道，提醒脚夫照着新刻的路牌走，备用绳也别忘在驮包底。'}),
    negotiated: Object.freeze({stock:'空舱牌、雨布',speech:'摆渡客收到下一班空舱的消息，把醒目的空舱牌和雨布留给替茶栈跑腿的人。'})
  }),
  '理缆水手': Object.freeze({
    ferry: Object.freeze({stock:'东渡水尺回条可核',speech:'理缆水手把东渡回条夹在缆绳簿里，下一次水尺涨时先收高岸缆头。'}),
    detour: Object.freeze({stock:'北门旧道缆车单可查',speech:'理缆水手记下北门旧道的交接点，绕行的货队到了渡头也能找到备用缆桩。'}),
    negotiated: Object.freeze({stock:'空舱牌交接绳可借',speech:'理缆水手认得空舱牌的记号，议价货队靠岸时会先把交接绳留在北岸。'})
  }),
  '候船脚夫': Object.freeze({
    ferry: Object.freeze({stock:'高埠短驳单可接',speech:'候船脚夫听过东渡水尺的异常，夜里短驳改在高埠，茶箱不再贴着湿岸走。'}),
    detour: Object.freeze({stock:'旧道接力牌可查',speech:'候船脚夫把北门旧道的接力牌抄进驿簿，绕行茶箱到水驿就有人接手。'}),
    negotiated: Object.freeze({stock:'空舱借渡交接单可查',speech:'候船脚夫把空舱借渡的交接单压在船簿上，下一班货队不用重复解释船账。'})
  }),
  '栈头茶娘': Object.freeze({
    ferry: Object.freeze({stock:'东渡船账茶票可查',speech:'栈头茶娘替东渡回条留了一张茶票，水尺再涨时先把干茶搬到高架。'}),
    detour: Object.freeze({stock:'北门旧道路牌茶票可查',speech:'栈头茶娘照北门旧道的新线整理茶票，绕行的脚夫到了峡口便能认回栈门。'}),
    negotiated: Object.freeze({stock:'空舱牌茶票可查',speech:'栈头茶娘把空舱牌画进茶票，议价借渡的货队在雾里也能认出交接记号。'})
  }),
  '岬上巡灯人': Object.freeze({
    ferry: Object.freeze({stock:'东渡回条灯油可领',speech:'岬上巡灯人听说东渡水尺涨过，多留了一盏灯油给带船账回条的夜行人。'}),
    detour: Object.freeze({stock:'北门旧道灯牌可查',speech:'岬上巡灯人把北门旧道的路牌画进灯簿，绕行货队沿海岸也不会错过回程灯。'}),
    negotiated: Object.freeze({stock:'空舱牌灯号可查',speech:'岬上巡灯人认得空舱牌的灯号，议价货队靠岸时会按记号亮灯交接。'})
  })
});

// A small cross-region relationship graph turns a route result into a promise
// between people who live in different streamed scenes.  The record is kept
// separately from ROUTE_MEMORY so a line can describe trust and a concrete
// next action instead of only repeating the route's cargo note.
const RELATIONSHIP_NETWORK = Object.freeze({
  '南门脚夫': Object.freeze({
    partner: '理缆水手',
    region: 'town',
    partnerRegion: 'sanjiang',
    routes: Object.freeze({
      ferry: Object.freeze({trust: 2, stock: '高埠短驳与水尺回条', speech: '南门脚夫和理缆水手约定：水尺一变，先互报，再把茶箱抬到高埠。'}),
      detour: Object.freeze({trust: 1, stock: '旧道接力牌与备用缆绳', speech: '南门脚夫把北门路牌拓本交给理缆水手，绕行的茶箱到渡头会有人接手。'}),
      negotiated: Object.freeze({trust: 3, stock: '空舱交接绳与赈茶印', speech: '南门脚夫认下议价借渡的空舱印，理缆水手会预留一根北岸交接绳。'})
    })
  }),
  '理缆水手': Object.freeze({
    partner: '南门脚夫',
    region: 'sanjiang',
    partnerRegion: 'town',
    routes: Object.freeze({
      ferry: Object.freeze({trust: 2, stock: '水尺回条与高埠缆位', speech: '理缆水手答应南门脚夫：东渡水尺异常时先升高缆头，给茶箱留干岸。'}),
      detour: Object.freeze({trust: 1, stock: '旧道接力牌与备用缆桩', speech: '理缆水手照南门脚夫的旧道路牌留好备用缆桩，绕行货队到渡头不用再问路。'}),
      negotiated: Object.freeze({trust: 3, stock: '空舱牌与北岸交接绳', speech: '理缆水手收到南门脚夫的空舱印，下一班议价货队靠岸即可直接交接。'})
    })
  }),
  '摆渡客': Object.freeze({
    partner: '南门脚夫',
    region: 'beggar',
    partnerRegion: 'town',
    routes: Object.freeze({
      ferry: Object.freeze({trust: 2, stock: '旧船灯与油纸', speech: '摆渡客替南门脚夫留了旧船灯，水尺异常时短驳改走后河埠。'}),
      detour: Object.freeze({trust: 1, stock: '路牌拓片与备用绳', speech: '摆渡客把北门路牌拓片交给南门脚夫，绕行茶箱到了岔口便能补绳。'}),
      negotiated: Object.freeze({trust: 3, stock: '空舱牌与雨布', speech: '摆渡客认下南门脚夫的空舱牌，议价借渡的茶箱会先盖好雨布。'})
    })
  })
});

// Relationship inputs only change after a route review or a persisted world
// consequence.  Keep the last compact key per journey object so the runtime
// can call syncNpcRelationships from its frame loop without serialising the
// whole relationship graph every frame.
const RELATIONSHIP_INPUT_KEYS = new WeakMap();

function routeReviewOf(journey) {
  const route = journey?.npcMemory?.riverRoute?.route || journey?.riverCase?.route;
  const reviewed = journey?.npcMemory?.riverRoute?.reviewed === true || journey?.riverCase?.routeReview === true;
  return reviewed && Object.hasOwn(RELATIONSHIP_NETWORK['南门脚夫'].routes, route) ? route : '';
}

function eventEchoOf(journey, name) {
  const consequences = journey?.worldConsequences;
  if (!consequences || typeof consequences !== 'object') return null;
  const entries = Object.values(consequences);
  const helped = entries.find(item => item?.resolution === 'helped' &&
    ((name === '南门脚夫' && item.regionId === 'town') ||
     (name === '理缆水手' && item.regionId === 'sanjiang') ||
     (name === '摆渡客' && item.regionId === 'beggar')));
  if (!helped) return null;
  if (name === '南门脚夫') return '南门脚夫记下这次搭手，下一班茶箱会先给渡头报一声。';
  if (name === '理缆水手') return '理缆水手听见你替南门把货物安顿好，答应下次先留高桩缆位。';
  return '摆渡客听说南门有人搭手，替晚到的茶箱多留了一块雨布。';
}

function relationshipInputKey(journey) {
  const route = routeReviewOf(journey);
  const consequences = journey?.worldConsequences;
  if (!consequences || typeof consequences !== 'object') return route + '|';
  const events = Object.keys(consequences).sort().map(id => {
    const item = consequences[id] || {};
    return `${id}:${item.regionId || ''}:${item.resolution || ''}:${item.consequence || ''}`;
  });
  return `${route}|${events.join(';')}`;
}

export function syncNpcRelationships(journey, save = () => {}) {
  if (!journey || typeof journey !== 'object') return {};
  const inputKey = relationshipInputKey(journey);
  if (RELATIONSHIP_INPUT_KEYS.get(journey) === inputKey) return journey.npcRelationships || {};
  RELATIONSHIP_INPUT_KEYS.set(journey, inputKey);
  const route = routeReviewOf(journey);
  const next = {};
  for (const [name, profile] of Object.entries(RELATIONSHIP_NETWORK)) {
    const routeRecord = route ? profile.routes[route] : null;
    const eventEcho = eventEchoOf(journey, name);
    if (!routeRecord && !eventEcho) continue;
    next[name] = {
      name,
      partner: profile.partner,
      region: profile.region,
      partnerRegion: profile.partnerRegion,
      route: route || '',
      trust: routeRecord?.trust || 1,
      stock: routeRecord?.stock || '临时互通信物',
      speech: routeRecord?.speech || eventEcho,
      eventEcho: eventEcho || ''
    };
  }
  const current = journey.npcRelationships && typeof journey.npcRelationships === 'object' ? journey.npcRelationships : {};
  if (JSON.stringify(current) !== JSON.stringify(next)) {
    journey.npcRelationships = next;
    save(journey);
  }
  return next;
}

export function npcRelationshipMemory(journey, name) {
  const record = journey?.npcRelationships?.[name];
  return record && typeof record === 'object' ? {...record} : null;
}

function copyStop(stop) {
  return [stop[0], stop[1], stop[2]];
}

export function createNpcSchedule(region, name, start, saved) {
  const profile = region === 'town' ? TOWN_SCHEDULES[name] : WAYSTOP_SCHEDULES[name];
  if (!profile) return null;
  const initial = Array.isArray(start) ? start : profile.stops[0];
  const storedElapsed = Number(saved?.elapsed);
  const elapsed = Number.isFinite(storedElapsed) && storedElapsed >= 0
    ? storedElapsed % profile.period
    : 0;
  const phase = elapsed < profile.period / 2 ? 'day' : 'evening';
  const stop = phase === 'day' ? 0 : 1;
  return {
    name,
    period: profile.period,
    elapsed,
    phase,
    stop,
    start: copyStop(initial),
    target: copyStop(profile.stops[stop]),
    stock: profile.stock?.[stop] || '',
    profile
  };
}

export function advanceNpcSchedule(schedule, dt) {
  if (!schedule) return null;
  const before = schedule.phase;
  const elapsed = (schedule.elapsed + Math.max(0, Number(dt) || 0)) % schedule.period;
  const half = schedule.period / 2;
  schedule.elapsed = elapsed;
  schedule.phase = elapsed < half ? 'day' : 'evening';
  schedule.stop = schedule.phase === 'day' ? 0 : 1;
  schedule.target = copyStop(schedule.profile.stops[schedule.stop]);
  schedule.stock = schedule.profile.stock?.[schedule.stop] || '';
  return {
    phase: schedule.phase,
    changed: before !== schedule.phase,
    target: copyStop(schedule.target),
    speech: schedule.profile[schedule.phase],
    stock: schedule.stock
  };
}

export function npcScheduleSnapshot(schedule) {
  if (!schedule) return null;
  return {
    name: schedule.name,
    phase: schedule.phase,
    stop: schedule.stop,
    elapsed: schedule.elapsed,
    target: copyStop(schedule.target),
    stock: schedule.stock
  };
}

export function npcNetworkMemory(journey, name) {
  const route=journey?.npcMemory?.riverRoute?.route||journey?.riverCase?.route;
  const reviewed=journey?.npcMemory?.riverRoute?.reviewed===true||journey?.riverCase?.routeReview===true;
  if (!reviewed || !['ferry','detour','negotiated'].includes(route)) return null;
  return ROUTE_MEMORY[name]?.[route] || null;
}

const COMBAT_WITNESSES = new Set(['南门脚夫', '押镖师傅', '行旅货郎', '热汤摊主', '抄书人', '理缆水手']);

export function npcCombatMemory(journey, name) {
  const combat = journey?.npcMemory?.combat || journey?.combat;
  if (!combat?.outcome || !COMBAT_WITNESSES.has(name)) return null;
  const lines = {
    subdued: `听说你在东桥三招卸了${combat.foe || '郑七'}的力道，茶篓一点没晃，街坊都在夸你有章法。`,
    negotiated: `听说你在东桥不动干戈就说服了${combat.foe || '郑七'}，往后跑这条线的茶户也省心不少。`,
    yielded: `听说东桥起了一点争执，你稳住没硬拼。歇妥了带份实凭过去，也能平顺解开。`,
    withdrawn: `听说你在东桥先退了一步，留出余地再谈，倒是不急躁。`
  };
  return lines[combat.outcome] || null;
}
