// Small, user initiated haptic cues for coarse-pointer controls.
// Keep this module independent of navigator so it can be exercised in Node.
const PATTERNS = Object.freeze({
  action: Object.freeze({pattern: 10, cooldownMs: 160}),
  menu: Object.freeze({pattern: 6, cooldownMs: 120}),
  confirm: Object.freeze({pattern: Object.freeze([8, 20, 8]), cooldownMs: 240})
});

function patternFor(kind) {
  return PATTERNS[kind] || PATTERNS.action;
}

export function interactionFeedbackSpec(kind='action') {
  const spec = patternFor(kind);
  return {
    pattern: Array.isArray(spec.pattern) ? [...spec.pattern] : spec.pattern,
    cooldownMs: spec.cooldownMs
  };
}

export function createHapticFeedback({vibrate=null, now=()=>Date.now(), onAttempt=null}={}) {
  let lastAt = -Infinity;
  const report=(detail)=>{try{if(typeof onAttempt==='function')onAttempt(detail);}catch(_){} };
  return {
    trigger(kind='action') {
      const spec = patternFor(kind);
      const pattern = Array.isArray(spec.pattern) ? [...spec.pattern] : spec.pattern;
      if(typeof vibrate !== 'function') {
        report({kind,pattern,accepted:false,reason:'unsupported'});
        return false;
      }
      const current = Number(now());
      const at = Number.isFinite(current) ? current : 0;
      if(at - lastAt < spec.cooldownMs) {
        report({kind,pattern,accepted:false,reason:'cooldown'});
        return false;
      }
      try {
        const accepted = vibrate(pattern);
        if(accepted === false) {
          report({kind,pattern,accepted:false,reason:'rejected'});
          return false;
        }
        lastAt = at;
        report({kind,pattern,accepted:true});
        return true;
      } catch(error) {
        report({kind,pattern,accepted:false,reason:'error',error});
        return false;
      }
    },
    reset() { lastAt = -Infinity; }
  };
}
