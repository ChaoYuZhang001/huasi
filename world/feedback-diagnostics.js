// Runtime-only diagnostics for the browser audio and haptic path.
// The snapshot is deliberately descriptive: it never claims that a speaker
// or a physical actuator produced the cue.  A real device still needs a
// listening and touch check.

function errorText(error) {
  if (!error) return null;
  if (typeof error === 'string') return error;
  return String(error.message || error.name || error);
}

function finite(value) {
  return Number.isFinite(Number(value)) ? Number(value) : null;
}

function trim(list, max = 16) {
  if (list.length > max) list.splice(0, list.length - max);
  return list;
}

export function describeAudioContext(context) {
  if (!context) {
    return {
      available: false,
      state: 'unavailable',
      sampleRate: null,
      currentTime: null,
      baseLatency: null,
      outputLatency: null
    };
  }
  return {
    available: true,
    state: String(context.state || 'unknown'),
    sampleRate: finite(context.sampleRate),
    currentTime: finite(context.currentTime),
    baseLatency: finite(context.baseLatency),
    outputLatency: finite(context.outputLatency)
  };
}

export function createFeedbackDiagnostics({now = () => Date.now(), navigatorRef = globalThis.navigator} = {}) {
  const audio = {
    context: null,
    contextAttempts: 0,
    initialized: false,
    cues: 0,
    lastCue: null,
    recentCues: [],
    failures: []
  };
  const haptic = {
    supported: typeof navigatorRef?.vibrate === 'function',
    attempts: 0,
    accepted: 0,
    rejected: 0,
    last: null,
    failures: []
  };
  const fallbacks = [];
  const capturedAt = () => {
    const value = Number(now());
    return Number.isFinite(value) ? value : null;
  };
  const fallback = (path, reason, detail = null) => {
    const item = {path: String(path), reason: String(reason), at: capturedAt()};
    if (detail) item.detail = String(detail);
    trim(fallbacks).push(item);
    return item;
  };
  return {
    markAudioContext(context, {source = 'init'} = {}) {
      audio.contextAttempts++;
      if (context) {
        audio.context = context;
        audio.initialized = true;
        return describeAudioContext(context);
      }
      audio.context = null;
      audio.initialized = false;
      const item = {source: String(source), reason: 'AudioContext unavailable', at: capturedAt()};
      trim(audio.failures).push(item);
      fallback('audio', item.reason, source);
      return describeAudioContext(null);
    },
    markAudioFailure(reason, error = null, {source = 'audio'} = {}) {
      const item = {source: String(source), reason: String(reason), at: capturedAt()};
      const message = errorText(error);
      if (message) item.error = message;
      trim(audio.failures).push(item);
      fallback('audio', reason, message || source);
      return item;
    },
    recordAudioCue(name, {source = 'unknown', gain = null, pan = null, error = null, kind = null, scene = null} = {}) {
      audio.cues++;
      audio.lastCue = {
        name: String(name),
        source: String(source),
        gain: finite(gain),
        pan: finite(pan),
        at: capturedAt()
      };
      if (kind) audio.lastCue.kind=String(kind);
      if (scene) audio.lastCue.scene=String(scene);
      trim(audio.recentCues).push({...audio.lastCue});
      const message = errorText(error);
      if (message) this.markAudioFailure(`cue:${name}`, error, {source});
      return audio.lastCue;
    },
    recordHaptic({kind = 'action', pattern = null, accepted = false, reason = null, error = null, source = 'touch'} = {}) {
      const ok = accepted === true;
      haptic.attempts++;
      if (ok) haptic.accepted++; else haptic.rejected++;
      haptic.last = {
        kind: String(kind),
        pattern: Array.isArray(pattern) ? [...pattern] : pattern,
        accepted: ok,
        reason: reason ? String(reason) : null,
        source: String(source),
        at: capturedAt()
      };
      const message = errorText(error);
      if (message || reason === 'unsupported' || reason === 'cooldown' || reason === 'rejected') {
        const item = {kind: String(kind), reason: String(reason || (message ? 'error' : 'rejected')), at: haptic.last.at};
        if (message) item.error = message;
        trim(haptic.failures).push(item);
        if (reason !== 'cooldown') fallback('haptic', item.reason, message || source);
      }
      return haptic.last;
    },
    recordFallback(path, reason, detail = null) {
      return fallback(path, reason, detail);
    },
    snapshot({mix = null, buses = null, touchEnabled = null} = {}) {
      const context = describeAudioContext(audio.context);
      const layers = {
        mix: mix ? {
          fx: finite(mix.fx),
          amb: finite(mix.amb),
          chant: finite(mix.chant),
          chantOn: mix.chantOn === true,
          mus: finite(mix.mus)
        } : null,
        buses: buses ? {
          fx: !!buses.fx,
          amb: !!buses.amb,
          chant: !!buses.chant,
          master: !!buses.master
        } : null
      };
      const fallbackItems = fallbacks.map(item => ({...item}));
      const audioReady = context.available && context.state === 'running' && audio.initialized;
      return {
        version: 1,
        capturedAt: capturedAt(),
        touchEnabled: touchEnabled === null ? null : !!touchEnabled,
        audio: {
          ...context,
          initialized: audio.initialized,
          contextAttempts: audio.contextAttempts,
          cueCount: audio.cues,
          lastCue: audio.lastCue ? {...audio.lastCue} : null,
          recentCues: audio.recentCues.map(item => ({...item})),
          failures: audio.failures.map(item => ({...item}))
        },
        layers,
        haptic: {
          supported: haptic.supported,
          attempts: haptic.attempts,
          accepted: haptic.accepted,
          rejected: haptic.rejected,
          last: haptic.last ? {...haptic.last, pattern: Array.isArray(haptic.last.pattern) ? [...haptic.last.pattern] : haptic.last.pattern} : null,
          failures: haptic.failures.map(item => ({...item}))
        },
        fallbacks: fallbackItems,
        ready: {
          audio: audioReady,
          audioNeedsGesture: context.state === 'suspended',
          haptic: haptic.supported && haptic.accepted > 0
        },
        note: '浏览器诊断只证明调用路径；扬声器响度和真实触觉仍需真机验收。'
      };
    }
  };
}
