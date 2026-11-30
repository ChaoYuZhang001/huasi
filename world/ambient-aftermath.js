// A small authored prop layer makes the player's help choice visible after
// the event marker has faded into the background.  Keep this separate from
// the event clock so the persistent rule remains easy to test.
const AFTERMATH=Object.freeze({
  'town-market':Object.freeze({
    kind:'handoff-crate',
    label:'南门搬货绳',
    detail:'脚夫把新绳和木箱留在南门交接处，下一批茶货可以直接接上。'
  }),
  'sanjiang-water-mark':Object.freeze({
    kind:'mooring-board',
    label:'高桩系泊牌',
    detail:'理缆水手把高桩系泊牌立在干岸，晚船会按这块牌子交接。'
  }),
  'town-lanterns':Object.freeze({
    kind:'river-lantern',
    label:'河灯留盏',
    detail:'茶棚把一盏河灯留在临水席边，晚归的人可以沿灯影认回南门。'
  }),
  'road-caravan':Object.freeze({
    kind:'hitching-bundle',
    label:'换马草捆',
    detail:'换马棚把草捆和缰绳留在驿道边，下一班车队可以直接接上。'
  })
});

export function ambientAftermathSpec(event,record){
  if(!event?.id||record?.resolution!=='helped')return null;
  const spec=AFTERMATH[event.id];
  return spec?{...spec,eventId:event.id,regionId:event.regionId||'',phase:event.phase||'day'}:null;
}

export function ambientAftermathKinds(){return Object.fromEntries(Object.entries(AFTERMATH).map(([id,spec])=>[id,spec.kind]));}
