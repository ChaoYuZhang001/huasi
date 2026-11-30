import {routeAudioCue} from './route-audio.js';

// NPC-to-NPC scenes use the same listener-relative contract as route cues.
// This keeps a short conversation readable without making it a global sound.
export function socialSceneAudioCue({listener,focus}={}) {
  if(!listener||!Array.isArray(focus)||focus.length<3)return null;
  const values=[listener.x,listener.y,listener.z,listener.yaw,...focus];
  if(!values.every(Number.isFinite))return null;
  const dx=focus[0]-listener.x,dy=focus[1]-listener.y,dz=focus[2]-listener.z;
  const distance=Math.hypot(dx,dy,dz);
  if(!Number.isFinite(distance)||distance>24)return null;
  const bearing=Math.atan2(dx,dz);
  const pan=Math.sin(bearing-listener.yaw);
  const cue=routeAudioCue(distance,pan);
  return {...cue,kind:'social'};
}
