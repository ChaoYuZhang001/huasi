// Layered procedural spatial WebAudio soundscape for the 1758m open world & detail interiors:
// - Continuous crossfaded environmental beds: flowing river water, high-altitude mountain wind,
//   rain patter, wind-glide Doppler rush, and distant monastery ambience.
// - Surface-aware footstep synthesis (stone, grass, snow crunch, shallow water) & horse hoof-beats.
// - Pure deterministic mix calculator exported separately for Node unit tests.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function computeSoundscapeMix({
  regionId = 'town',
  pos = { x: 0, y: 0, z: 0 },
  speed = 0,
  gliding = false,
  mounted = false,
  rainIntensity = 0,
  snowIntensity = 0,
  night = false
} = {}) {
  const y = Number.isFinite(pos?.y) ? pos.y : 0;
  const x = Number.isFinite(pos?.x) ? pos.x : 0;
  const z = Number.isFinite(pos?.z) ? pos.z : 0;
  const sp = Math.max(0, Number(speed) || 0);

  // Flowing river water near central river channel or waterfront towns
  let waterProximity = 0;
  if (['sanjiang', 'eagle', 'whale', 'islands', 'sand'].includes(regionId)) {
    waterProximity = 0.85;
  } else if (regionId === 'town') {
    waterProximity = clamp(1 - Math.abs(z + 7) / 28, 0, 1) * 0.65;
  } else if (regionId === 'openworld') {
    const lowElevation = clamp((4.5 - y) / 7.5, 0, 1);
    const coastal = x > 620 ? clamp((x - 620) / 260, 0, 1) : 0;
    waterProximity = Math.max(lowElevation * 0.88, coastal * 0.95);
  }

  // Mountain & flight wind scales with elevation + travel velocity
  const altitudeWind = clamp((y - 14) / 90, 0, 1) * 0.72;
  const speedRush = gliding
    ? clamp(0.32 + sp / 52, 0.25, 1.0)
    : mounted
      ? clamp(sp / 28, 0, 0.45)
      : clamp(sp / 24, 0, 0.22);
  const windLevel = clamp(0.14 + altitudeWind + speedRush * 0.75 + snowIntensity * 0.22, 0.1, 1.0);
  const windFreq = clamp(240 + altitudeWind * 420 + speedRush * 680, 220, 1280);

  // Rain patter bed
  const rainLevel = clamp(Number(rainIntensity) || 0, 0, 1);

  // Surface material acoustic profile for footsteps / hooves
  let surface = 'stone';
  if (snowIntensity > 0.45 || regionId === 'kunlun' || (regionId === 'openworld' && x < -420 && y > 44)) {
    surface = 'snow';
  } else if (regionId === 'openworld' && y < -2.2) {
    surface = 'water';
  } else if (regionId === 'openworld') {
    surface = 'grass';
  } else if (regionId === 'roads') {
    surface = 'earth';
  }

  return {
    waterLevel: Number(waterProximity.toFixed(3)),
    windLevel: Number(windLevel.toFixed(3)),
    windFreq: Math.round(windFreq),
    rainLevel: Number(rainLevel.toFixed(3)),
    glideRush: Number((gliding ? speedRush : 0).toFixed(3)),
    nightFactor: night ? 1 : 0,
    surface
  };
}

export function createWorldSoundscape() {
  let ctx = null;
  let noiseBuf = null;
  let ambBus = null;
  let fxBus = null;
  let waterGain = null;
  let rainGain = null;
  let rushGain = null;
  let rushFilter = null;
  let active = false;
  let lastMix = computeSoundscapeMix();

  function attach(ac, buffer, ambOut, fxOut) {
    if (active || !ac || !buffer || !ambOut) return false;
    ctx = ac;
    noiseBuf = buffer;
    ambBus = ambOut;
    fxBus = fxOut || ambOut;
    active = true;

    // 1. Flowing river / surf bed
    const wSrc = ac.createBufferSource();
    wSrc.buffer = buffer; wSrc.loop = true;
    const wBp = ac.createBiquadFilter();
    wBp.type = 'bandpass'; wBp.frequency.value = 620; wBp.Q.value = 0.55;
    const wLp = ac.createBiquadFilter();
    wLp.type = 'lowpass'; wLp.frequency.value = 1450;
    waterGain = ac.createGain();
    waterGain.gain.value = 0;
    wSrc.connect(wBp); wBp.connect(wLp); wLp.connect(waterGain); waterGain.connect(ambBus);
    wSrc.start(0, 0.2);

    // 2. Soft Jiangnan rain patter bed
    const rSrc = ac.createBufferSource();
    rSrc.buffer = buffer; rSrc.loop = true;
    const rHp = ac.createBiquadFilter();
    rHp.type = 'highpass'; rHp.frequency.value = 950;
    const rLp = ac.createBiquadFilter();
    rLp.type = 'lowpass'; rLp.frequency.value = 5200;
    rainGain = ac.createGain();
    rainGain.gain.value = 0;
    rSrc.connect(rHp); rHp.connect(rLp); rLp.connect(rainGain); rainGain.connect(ambBus);
    rSrc.start(0, 0.7);

    // 3. High-altitude / wind-glide Doppler air rush
    const gSrc = ac.createBufferSource();
    gSrc.buffer = buffer; gSrc.loop = true;
    rushFilter = ac.createBiquadFilter();
    rushFilter.type = 'bandpass'; rushFilter.frequency.value = 460; rushFilter.Q.value = 1.1;
    rushGain = ac.createGain();
    rushGain.gain.value = 0;
    gSrc.connect(rushFilter); rushFilter.connect(rushGain); rushGain.connect(ambBus);
    gSrc.start(0, 1.1);

    return true;
  }

  function update(params = {}) {
    lastMix = computeSoundscapeMix(params);
    if (!active || !ctx) return lastMix;
    const t = ctx.currentTime;
    waterGain.gain.setTargetAtTime(lastMix.waterLevel * 0.068, t, 0.45);
    rainGain.gain.setTargetAtTime(lastMix.rainLevel * 0.082, t, 0.55);
    rushGain.gain.setTargetAtTime((lastMix.glideRush * 0.11) + Math.max(0, lastMix.windLevel - 0.35) * 0.045, t, 0.25);
    rushFilter.frequency.setTargetAtTime(lastMix.windFreq, t, 0.25);
    return lastMix;
  }

  function playFootstep(surfaceOverride = null, fast = false) {
    if (!active || !ctx || !noiseBuf || !fxBus) return;
    const surface = surfaceOverride || lastMix.surface || 'stone';
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const vol = fast ? 0.095 : 0.068;

    if (surface === 'snow') {
      f.type = 'bandpass'; f.frequency.value = 2100 + Math.random() * 600; f.Q.value = 1.6;
      g.gain.setValueAtTime(vol * 0.85, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.11);
    } else if (surface === 'grass' || surface === 'earth') {
      f.type = 'bandpass'; f.frequency.value = 820 + Math.random() * 340; f.Q.value = 0.9;
      g.gain.setValueAtTime(vol * 0.78, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
    } else if (surface === 'water') {
      f.type = 'bandpass'; f.frequency.value = 1350 + Math.random() * 550; f.Q.value = 0.7;
      g.gain.setValueAtTime(vol * 1.15, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
    } else {
      // Crisp granite / flagstone tap
      f.type = 'lowpass'; f.frequency.value = 460 + Math.random() * 260;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.065);
    }
    s.connect(f); f.connect(g); g.connect(fxBus);
    s.start(t, Math.random(), 0.2);
  }

  function playHoof(gallop = false) {
    if (!active || !ctx || !noiseBuf || !fxBus) return;
    const t = ctx.currentTime;
    const beats = gallop ? [0, 0.075] : [0];
    for (const off of beats) {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (lastMix.surface === 'stone' ? 680 : 420) + Math.random() * 140;
      bp.Q.value = 1.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gallop ? 0.11 : 0.075, t + off);
      g.gain.exponentialRampToValueAtTime(0.0008, t + off + 0.075);
      s.connect(bp); bp.connect(g); g.connect(fxBus);
      s.start(t + off, Math.random(), 0.1);
    }
  }

  function playGlideWhoosh(takeoff = true) {
    if (!active || !ctx || !noiseBuf || !fxBus) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(takeoff ? 280 : 880, t);
    bp.frequency.exponentialRampToValueAtTime(takeoff ? 1280 : 240, t + 0.42);
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);
    s.connect(bp); bp.connect(g); g.connect(fxBus);
    s.start(t, Math.random(), 0.55);
  }

  function playWaterSplash(heavy = false) {
    if (!active || !ctx || !noiseBuf || !fxBus) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 1150 : 1450, t);
    bp.frequency.exponentialRampToValueAtTime(340, t + (heavy ? 0.52 : 0.24));
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.22 : 0.10, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + (heavy ? 0.58 : 0.28));
    s.connect(bp); bp.connect(g); g.connect(fxBus);
    s.start(t, Math.random(), 0.65);
  }

  function playPropImpact(kind = 'wood', broke = false) {
    if (!active || !ctx || !noiseBuf || !fxBus) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = kind === 'ceramic' ? (broke ? 2900 : 1850) : (broke ? 740 : 480);
    bp.Q.value = kind === 'ceramic' ? 2.4 : 1.3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(broke ? 0.20 : 0.11, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + (broke ? 0.24 : 0.11));
    s.connect(bp); bp.connect(g); g.connect(fxBus);
    s.start(t, Math.random(), 0.30);
    if (kind === 'ceramic' && broke) {
      // Bright ceramic shard ring
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2200 + Math.random() * 600, t);
      osc.frequency.exponentialRampToValueAtTime(980, t + 0.16);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.09, t);
      og.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
      osc.connect(og); og.connect(fxBus);
      osc.start(t); osc.stop(t + 0.2);
    }
  }

  return {
    attach,
    update,
    playFootstep,
    playHoof,
    playGlideWhoosh,
    playWaterSplash,
    playPropImpact,
    snapshot: () => ({ active, ...lastMix })
  };
}
