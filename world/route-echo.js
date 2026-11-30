// A completed tea route leaves a small, physical trace in the region where
// the player travels next.  The visual builders consume this pure spec so the
// persistence gate is testable without a renderer.
const ECHOES={
  detour:{
    regionId:'roads',
    anchor:[0,-31],
    title:'北门旧道 · 新刻线',
    body:'北门旧道的拓记和备用绳已经挂在岔口。绕行的茶箱到了这里，可以照新刻线接着走。'
  },
  ferry:{
    regionId:'sanjiang',
    anchor:[42.15,16.25],
    title:'东渡船灯 · 回程记号',
    body:'东渡的船灯已经重新挂好。下一班船看见这盏灯，就知道茶单已经在对岸签收。'
  },
  negotiated:{
    regionId:'sanjiang',
    anchor:[20.45,-3.7],
    title:'空舱牌 · 交接绳',
    body:'东石桥边留着空舱牌和交接绳。下次遇到临时借渡的货箱，可以按这条绳结核账。'
  }
};

/**
 * Return a route echo only after the next-day review and aftercare are both
 * complete.  Pending aftercare deliberately stays invisible in the world.
 */
export function routeEchoSpec(regionId,state){
  const route=state?.route;
  const spec=ECHOES[route];
  if(!spec||spec.regionId!==regionId||state?.routeReview!==true||state?.aftercare!=='done')return null;
  return {...spec,route};
}

export function routeEchoSpecs(regionId){
  return Object.entries(ECHOES).filter(([,spec])=>spec.regionId===regionId).map(([route,spec])=>({...spec,route}));
}

export const ROUTE_ECHOES=Object.freeze(Object.fromEntries(Object.entries(ECHOES).map(([id,spec])=>[id,Object.freeze({...spec})])));
