const PROFILES = Object.freeze({
  town: Object.freeze({cue:'bird',period:9.5}),
  roads: Object.freeze({cue:'bird',period:12}),
  temple: Object.freeze({cue:'bell',period:13}),
  water: Object.freeze({cue:'oar',period:3.2})
});

function profileFor(regionId, mode) {
  if (mode === 'skiff') return PROFILES.water;
  return PROFILES[regionId] || PROFILES.roads;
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
  let regionId=null,elapsed=0,nearTarget=false;
  const emit=(name,kind,distance=Infinity,pan=0)=>{if(typeof sound==='function')sound(name,{kind,...routeAudioCue(distance,pan)});};
  return {
    tick({regionId:nextRegion,mode='',dt=0,distance=Infinity,pan=0}={}) {
      if(regionId!==nextRegion){regionId=nextRegion;elapsed=0;nearTarget=false;}
      const profile=profileFor(regionId,mode);
      elapsed+=Math.max(0,Number(dt)||0);
      // A hidden tab or a long frame can advance the clock by many periods.
      // Keep the world feeling alive without replaying a backlog of identical
      // cues when the player returns; preserve the remainder for the next beat.
      if(elapsed>=profile.period){elapsed%=profile.period;emit(profile.cue,'ambience');}
      if(Number.isFinite(distance)&&distance<=8&&!nearTarget){nearTarget=true;emit('greet','target',distance,pan);}
      if(!Number.isFinite(distance)||distance>10)nearTarget=false;
    },
    reset(){regionId=null;elapsed=0;nearTarget=false;}
  };
}
