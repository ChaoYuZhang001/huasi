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
  })
});

export function ambientAftermathSpec(event,record){
  if(!event?.id||record?.resolution!=='helped')return null;
  const spec=AFTERMATH[event.id];
  return spec?{...spec,eventId:event.id,regionId:event.regionId||'',phase:event.phase||'day'}:null;
}

export function ambientAftermathKinds(){return Object.fromEntries(Object.entries(AFTERMATH).map(([id,spec])=>[id,spec.kind]));}
