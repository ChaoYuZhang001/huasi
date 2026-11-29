const PROFILES = Object.freeze({
  town: Object.freeze({cue:'bird',period:9.5}),
  roads: Object.freeze({cue:'bird',period:12}),
  temple: Object.freeze({cue:'bell',period:13}),
  water: Object.freeze({cue:'oar',period:3.2})
});

const LAYERS = Object.freeze({
  town_day: Object.freeze({ambience:1,fade:.55}),
  town_evening: Object.freeze({ambience:.82,fade:.8}),
  temple_day: Object.freeze({ambience:.72,fade:.9}),
  temple_evening: Object.freeze({ambience:.58,fade:1.1}),
  roads_day: Object.freeze({ambience:1.08,fade:.45}),
  roads_evening: Object.freeze({ambience:.76,fade:.7}),
  carriage_day: Object.freeze({ambience:1.14,fade:.35}),
  carriage_evening: Object.freeze({ambience:.9,fade:.5}),
  water_day: Object.freeze({ambience:.92,fade:.45}),
  water_evening: Object.freeze({ambience:.68,fade:.7})
});

function profileFor(regionId, mode) {
  if (mode === 'skiff') return PROFILES.water;
  return PROFILES[regionId] || PROFILES.roads;
}

function layerFor(regionId, mode, phase) {
  const place=mode==='skiff'?'water':mode==='carriage'?'carriage':(regionId||'roads');
  const key=`${place}_${phase==='evening'?'evening':'day'}`;
  return {id:key,...(LAYERS[key]||LAYERS.roads_day)};
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Keep the cue contract deterministic so a real audio backend can apply the
// same distance falloff and stereo position as the browser test backend.
export function routeAudioCue(distance=Infinity, pan=0) {
  const d=Number.isFinite(distance)?Math.max(0,Number(distance)):Infinity;
  const gain=d===Infinity?.65:clamp(1/(1+d*.08),.18,1);
  const side=Number.isFinite(pan)?clamp(Number(pan),-1,1):0;
  return {distance:d,pan:Number(side.toFixed(3)),gain:Number(gain.toFixed(3))};
}

export function routeAudioProfile(regionId, mode='') {
  const profile=profileFor(regionId,mode);
  return {cue:profile.cue,period:profile.period};
}

export function createRouteAudio(sound=()=>{}) {
  let regionId=null,elapsed=0,nearTarget=false,layer=null;
  const emit=(name,kind,distance=Infinity,pan=0)=>{if(typeof sound==='function')sound(name,{kind,...routeAudioCue(distance,pan)});};
  return {
    tick({regionId:nextRegion,mode='',phase='day',dt=0,distance=Infinity,pan=0}={}) {
      if(regionId!==nextRegion){regionId=nextRegion;elapsed=0;nearTarget=false;}
      const nextLayer=layerFor(regionId,mode,phase);
      if(layer?.id!==nextLayer.id){
        layer=nextLayer;
        if(typeof sound==='function')sound('layer',{kind:'layer',scene:layer.id,ambience:layer.ambience,fade:layer.fade});
      }
      const profile=profileFor(regionId,mode);
      elapsed+=Math.max(0,Number(dt)||0);
      // A hidden tab or a long frame can advance the clock by many periods.
      // Keep the world feeling alive without replaying a backlog of identical
      // cues when the player returns; preserve the remainder for the next beat.
      if(elapsed>=profile.period){elapsed%=profile.period;emit(profile.cue,'ambience');}
      if(Number.isFinite(distance)&&distance<=8&&!nearTarget){nearTarget=true;emit('greet','target',distance,pan);}
      if(!Number.isFinite(distance)||distance>10)nearTarget=false;
    },
    reset(){regionId=null;elapsed=0;nearTarget=false;layer=null;},
    snapshot(){return layer?{...layer}:null;}
  };
}
