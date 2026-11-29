// A short easing state keeps a director shot from snapping back to the
// player's camera on the first frame after control is returned.
export const CAMERA_RECOVERY_DURATION = .24;

function finiteArray(value, length) {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

export function createCameraRecovery({position, quaternion, fov}, duration=CAMERA_RECOVERY_DURATION) {
  if (!finiteArray(position, 3) || !finiteArray(quaternion, 4) || !Number.isFinite(fov)) return null;
  const span=Number(duration);
  return {position:[...position],quaternion:[...quaternion],fov,
    duration:Number.isFinite(span)?Math.max(.08,Math.min(.6,span)):CAMERA_RECOVERY_DURATION,elapsed:0};
}

export function stepCameraRecovery(state, dt) {
  if (!state) return null;
  const elapsed=state.elapsed+Math.max(0,Number(dt)||0);
  return elapsed>=state.duration?null:{...state,elapsed};
}

export function cameraRecoveryEnvelope(state) {
  if (!state||!(state.duration>0)) return 1;
  const t=Math.max(0,Math.min(1,state.elapsed/state.duration));
  return t*t*(3-2*t);
}
