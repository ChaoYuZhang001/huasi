// A short, non-blocking camera response for world interactions.
// The state is deliberately serialisable so the runtime can keep the effect
// independent from Three.js and the player movement contract.
export const ACTION_BEAT_DURATION = 0.72;

const clamp01 = value => Math.max(0, Math.min(1, value));

export function createActionBeat(focus, duration = ACTION_BEAT_DURATION) {
  if (!Array.isArray(focus) || focus.length < 3 || !focus.slice(0, 3).every(Number.isFinite)) return null;
  const span = Number(duration);
  return {
    focus: focus.slice(0, 3),
    duration: Number.isFinite(span) ? Math.max(0.18, Math.min(1.4, span)) : ACTION_BEAT_DURATION,
    time: 0
  };
}

export function stepActionBeat(beat, dt) {
  if (!beat) return null;
  const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  const time = beat.time + elapsed;
  return time >= beat.duration ? null : {...beat, time};
}

export function actionBeatEnvelope(beat) {
  if (!beat || !(beat.duration > 0)) return 0;
  return Math.sin(Math.PI * clamp01(beat.time / beat.duration));
}
