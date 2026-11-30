// Full-body Locomotion & Action State Machine (GTA-style smooth state cross-fading):
// Drives continuous articulated upper-body, spine, shoulders, elbows, head, ponytail,
// landing compression springs, and full swimming breaststroke kinematics across 12 states.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const LOCOMOTION_STATES = Object.freeze([
  'idle', 'walk', 'run', 'sprint',
  'jump_rise', 'fall', 'land_recover',
  'swim_idle', 'swim_stroke',
  'mount_idle', 'mount_trot', 'mount_gallop',
  'glide_soar', 'combat'
]);

export function resolveLocomotionState({
  inCombat = false,
  gliding = false,
  swimming = false,
  mounted = false,
  onGround = true,
  speed = 0,
  velY = 0,
  landImpulse = 0
} = {}) {
  if (inCombat) return 'combat';
  if (gliding) return 'glide_soar';
  if (swimming) return speed > 0.65 ? 'swim_stroke' : 'swim_idle';
  if (mounted) {
    if (speed > 13.5) return 'mount_gallop';
    if (speed > 0.8) return 'mount_trot';
    return 'mount_idle';
  }
  if (!onGround) return velY > 0.4 ? 'jump_rise' : 'fall';
  if (landImpulse > 0.12 && speed < 3.5) return 'land_recover';
  if (speed > 10.5) return 'sprint';
  if (speed > 4.2) return 'run';
  if (speed > 0.35) return 'walk';
  return 'idle';
}

export function createLocomotionMachine() {
  let state = 'idle';
  let prevState = 'idle';
  let blend = 1;
  let stateTime = 0;
  let landImpulse = 0;
  let wasOnGround = true;
  let smoothSpeed = 0;
  let smoothTurn = 0;
  let swimPhase = 0;

  function step({
    dt = 0.016,
    inCombat = false,
    gliding = false,
    swimming = false,
    mounted = false,
    onGround = true,
    speed = 0,
    velY = 0,
    turnRate = 0
  } = {}) {
    const h = clamp(Number(dt) || 0.016, 0.001, 0.08);
    if (!wasOnGround && onGround && !swimming && !gliding) {
      // Trigger realistic knee/spine landing compression proportional to downward speed
      landImpulse = clamp(Math.abs(velY) / 10, 0.22, 1.0);
    }
    wasOnGround = onGround;
    landImpulse = Math.max(0, landImpulse - h * 3.4);

    smoothSpeed += (speed - smoothSpeed) * Math.min(1, h * 9);
    smoothTurn += (turnRate - smoothTurn) * Math.min(1, h * 8);

    const next = resolveLocomotionState({
      inCombat, gliding, swimming, mounted, onGround,
      speed: smoothSpeed, velY, landImpulse
    });
    if (next !== state) {
      prevState = state;
      state = next;
      blend = 0;
      stateTime = 0;
    } else {
      blend = Math.min(1, blend + h * 6.5);
      stateTime += h;
    }

    if (swimming) {
      swimPhase += h * (state === 'swim_stroke' ? 5.6 : 2.2);
    }

    return {
      state,
      prevState,
      blend,
      stateTime,
      landImpulse,
      smoothSpeed,
      smoothTurn,
      swimPhase
    };
  }

  // Apply articulated full-body posture modifiers on top of the figure's base leg/skirt IK.
  function applyToFigure(f, time = 0, windSpeed = 1.0) {
    if (!f || !f.upper || !f.head || !f.armR || !f.armL) return;
    if (state === 'combat') return;

    const k = blend * blend * (3 - 2 * blend);

    // 1. Landing compression spring (squash & recover)
    if (landImpulse > 0.01 && state !== 'glide_soar' && !state.startsWith('swim')) {
      const sq = Math.sin(landImpulse * Math.PI * 0.85) * landImpulse;
      f.upper.position.y -= sq * 0.14;
      f.upper.rotation.x += sq * 0.24;
      f.armR.rotation.z += sq * 0.22;
      f.armL.rotation.z -= sq * 0.22;
    }

    // 2. Airborne jump / fall anticipation & dynamic counter-balance
    if (state === 'jump_rise' || state === 'fall') {
      const airPitch = state === 'jump_rise' ? -0.10 : 0.18;
      const armSpread = state === 'jump_rise' ? 0.34 : 0.62;
      const flutter = Math.sin(time * 8.5) * 0.08;
      f.upper.rotation.x = lerp(f.upper.rotation.x, airPitch, k);
      f.armR.rotation.x = lerp(f.armR.rotation.x, -0.45 + flutter, k);
      f.armL.rotation.x = lerp(f.armL.rotation.x, -0.35 - flutter, k);
      f.armR.rotation.z = lerp(f.armR.rotation.z, armSpread, k);
      f.armL.rotation.z = lerp(f.armL.rotation.z, -armSpread, k);
      if (f.elbR) { f.elbR.rotation.x = -0.55; f.elbL.rotation.x = -0.55; }
      return;
    }

    // 3. Real Swimming & Treading-Water Breaststroke Kinematics
    if (state === 'swim_stroke' || state === 'swim_idle') {
      const moving = state === 'swim_stroke';
      const stroke = Math.sin(swimPhase);
      const recover = Math.cos(swimPhase);
      const bodyTilt = moving ? 0.88 : 0.24;
      f.upper.position.y = 0.88 + Math.sin(swimPhase * 2) * 0.03;
      f.upper.rotation.x = lerp(f.upper.rotation.x, bodyTilt, k);
      f.upper.rotation.z = Math.sin(swimPhase) * (moving ? 0.12 : 0.04);
      f.head.rotation.x = -bodyTilt * 0.78;
      if (moving) {
        // Coordinated breaststroke arm sweep
        f.armR.rotation.set(-1.15 + stroke * 0.65, 0, 0.35 + (recover * 0.5 + 0.5) * 0.78);
        f.armL.rotation.set(-1.15 + stroke * 0.65, 0, -0.35 - (recover * 0.5 + 0.5) * 0.78);
        if (f.elbR) {
          const bend = -0.42 - Math.max(0, -stroke) * 0.75;
          f.elbR.rotation.x = bend;
          f.elbL.rotation.x = bend;
        }
      } else {
        // Calm sculling tread-water motion
        f.armR.rotation.set(-0.35 + stroke * 0.22, 0, 0.45 + recover * 0.25);
        f.armL.rotation.set(-0.35 - stroke * 0.22, 0, -0.45 - recover * 0.25);
        if (f.elbR) { f.elbR.rotation.x = -0.65; f.elbL.rotation.x = -0.65; }
      }
      if (f.ponytail?.morphTargetInfluences) {
        f.ponytail.morphTargetInfluences[0] = 0.45 + Math.sin(swimPhase) * 0.2;
      }
      return;
    }

    // 4. High-speed Sprint / Run articulated arm pump & aerodynamic banking
    if (state === 'sprint' || state === 'run') {
      const sprintFrac = state === 'sprint' ? 1.0 : 0.45;
      const bank = clamp(-smoothTurn * 0.075 * sprintFrac, -0.22, 0.22);
      f.upper.rotation.x += 0.14 * sprintFrac * k;
      f.upper.rotation.z += bank * k;
      f.head.rotation.x -= 0.09 * sprintFrac * k;
      if (f.elbR && f.palms < 0.15) {
        f.elbR.rotation.x = Math.min(f.elbR.rotation.x, -0.58 * sprintFrac - 0.16);
        f.elbL.rotation.x = Math.min(f.elbL.rotation.x, -0.58 * sprintFrac - 0.16);
      }
      if (f.ponytail?.morphTargetInfluences) {
        f.ponytail.morphTargetInfluences[0] = clamp(0.45 + sprintFrac * 0.45 + Math.sin(time * 9) * 0.1, 0, 1);
      }
    }

    // 5. Wind gust subtle hair/clothing reaction even at idle
    if (state === 'idle' && windSpeed > 1.2 && f.ponytail?.morphTargetInfluences) {
      f.ponytail.morphTargetInfluences[0] = clamp((windSpeed - 1.0) * 0.35 + Math.sin(time * 4.5) * 0.12, 0, 0.8);
    }
  }

  return {
    step,
    applyToFigure,
    snapshot: () => ({
      state,
      prevState,
      blend: Number(blend.toFixed(2)),
      landImpulse: Number(landImpulse.toFixed(2)),
      speed: Number(smoothSpeed.toFixed(2))
    })
  };
}
