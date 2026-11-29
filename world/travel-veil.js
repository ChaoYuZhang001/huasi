// Opacity of the continuity veil used while a streamed destination is built.
// Keep the departure scene readable during loading and reserve the darker
// interval for the short scene handoff.
export function travelVeilFor({phase,cached=false}={}){
  if(phase==='preparing')return cached?.08:.16;
  if(phase==='loading')return .2;
  if(phase==='building')return .24;
  if(phase==='activating')return cached?.28:.46;
  if(phase==='ready')return .08;
  return null;
}
