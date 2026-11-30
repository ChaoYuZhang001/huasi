// Coordinates exported from the independent full-world whitebox.
// The playable regions keep their existing local physics frames. These anchors
// are used by the map preview and by later collision/navigation alignment work.
export const WHITEBOX_ANCHORS=Object.freeze({
  kunlun:[-720,-430],
  ming:[-500,-300],
  kongtong:[-380,-500],
  huashan:[-120,-390],
  temple:[110,-450],
  wudang:[520,-380],
  emei:[630,-310],
  beggar:[760,-100],
  escort:[650,160],
  town:[0,220],
  sanjiang:[300,360],
  whale:[830,360],
  persia:[-650,-20],
  vajra:[-850,180],
  wushan:[560,350],
  fist:[-250,360],
  fivephoenix:[0,410],
  eagle:[480,410],
  sand:[680,420],
  islands:[960,480],
});

// These are the existing local physics origins for regions that are already
// playable. They stay separate from the global whitebox anchors above.
export const PLAYABLE_ANCHORS=Object.freeze({
  kunlun:[-800,-106],
  ming:[-600,-107],
  kongtong:[-400,-106],
  huashan:[-200,-105],
  temple:[0,-108.2],
  wudang:[200,-105],
  emei:[400,-105],
  beggar:[600,-102],
  escort:[800,-78],
  town:[0,94],
});

export function whiteboxAnchor(id){
  const anchor=WHITEBOX_ANCHORS[id];
  return anchor? [...anchor] : null;
}

export function playableAnchor(id){
  const anchor=PLAYABLE_ANCHORS[id];
  return anchor? [...anchor] : null;
}

export function assertWhiteboxAnchor(id,actual,epsilon=1){
  const expected=WHITEBOX_ANCHORS[id];
  if(!expected||!Array.isArray(actual)||actual.length<2)return false;
  return Math.abs(expected[0]-actual[0])<=epsilon&&Math.abs(expected[1]-actual[1])<=epsilon;
}
