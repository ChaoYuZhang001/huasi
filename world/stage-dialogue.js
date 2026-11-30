// Live in-world stage dialogue framing, speaking gestures and non-blocking subtitles.
// Keeps #card DOM semantics intact for existing flows while transforming NPC talks
// into an unobstructed lower-third stage bar with an over-the-shoulder two-shot.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function isDialogueCard(card) {
  if (!card || typeof card !== 'object') return false;
  if (card.stage === 'scroll') return false;
  if (card.stage === 'dialogue') return true;
  return Boolean(card.speaker || card.portrait || card.npc || card.focus);
}

// Compute an over-the-shoulder two-shot framing camera between the player and the
// speaking NPC, keeping the upper 70% of the viewport clear for live 3D staging.
export function computeDialogueCamera(playerPos, speakerPos, { back = 2.65, side = 0.92, height = 1.62 } = {}) {
  if (!playerPos || !speakerPos) return null;
  const px = Number(playerPos.x), py = Number(playerPos.y), pz = Number(playerPos.z);
  const sx = Number(speakerPos.x), sy = Number(speakerPos.y), sz = Number(speakerPos.z);
  if (![px, py, pz, sx, sy, sz].every(Number.isFinite)) return null;

  let dx = sx - px, dz = sz - pz;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) { dx = 0; dz = -1; }
  else { dx /= dist; dz /= dist; }
  // Right-hand side vector perpendicular to player->speaker line.
  const rx = -dz, rz = dx;

  const cam = {
    x: px - dx * back + rx * side,
    y: Math.max(py, sy) + height,
    z: pz - dz * back + rz * side
  };
  // Aim slightly above the midpoint biased toward the speaker's face so the lower-third
  // dialogue bar never covers either character's head or gesture.
  const look = {
    x: px * 0.28 + sx * 0.72,
    y: sy + 1.28,
    z: pz * 0.28 + sz * 0.72
  };
  return { cam, look, fov: 56 };
}

// Gentle live talking animation applied to the currently speaking NPC.
export function poseSpeakingNpc(f, time = 0) {
  if (!f?.upper || !f?.armR) return;
  const t = Number.isFinite(time) ? time : 0;
  const gesture = Math.sin(t * 2.8) * 0.18 + Math.sin(t * 1.3) * 0.08;
  const nod = Math.sin(t * 2.1) * 0.055;
  f.upper.rotation.x += 0.03 + nod * 0.4;
  f.upper.rotation.y = Math.sin(t * 1.1) * 0.06;
  f.armR.rotation.x = -0.42 + gesture;
  f.armR.rotation.z = -0.14 - Math.abs(gesture) * 0.25;
  if (f.elbR) f.elbR.rotation.x = -0.95 - gesture * 0.65;
  if (f.head) f.head.rotation.x = nod;
}

export function createStageDialogue() {
  let cssLoaded = false;
  function ensureCss() {
    if (cssLoaded || typeof document === 'undefined') return;
    cssLoaded = true;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./stage-dialogue.css', import.meta.url).href;
    document.head.append(link);
  }

  const lineEl = typeof document !== 'undefined' ? document.createElement('div') : null;
  if (lineEl) {
    lineEl.id = 'stageSubtitle';
    lineEl.className = 'sansi-stage-line';
    lineEl.setAttribute('aria-live', 'polite');
    document.body.append(lineEl);
  }

  let activeSpeaker = null; // { name, npc, focus }
  let speakTime = 0;
  let lineTimer = 0;
  let lastLine = null;

  function showLine({ speaker = '', text = '', duration = 3.2 } = {}) {
    ensureCss();
    const clean = String(text || '').trim();
    if (!clean) return;
    lastLine = { speaker: String(speaker || ''), text: clean, at: Date.now() };
    lineTimer = clamp(Number(duration) || 3.2, 1.2, 8);
    if (lineEl) {
      lineEl.innerHTML = (speaker ? `<strong>${speaker}</strong>` : '') + clean;
      lineEl.classList.add('is-visible');
    }
  }

  function open(card, npcs = []) {
    ensureCss();
    if (!isDialogueCard(card)) {
      activeSpeaker = null;
      return 'scroll';
    }
    const name = card.speaker || card.title || '';
    const npc = card.npc || npcs.find(q => q?.f?.g?.name === name) || null;
    const focus = card.focus || (npc?.p ? { x: npc.p.x, y: npc.p.y, z: npc.p.z } : null);
    activeSpeaker = { name, npc, focus };
    speakTime = 0;
    return 'dialogue';
  }

  function close() {
    const hadCamera = !!activeSpeaker?.focus;
    activeSpeaker = null;
    return hadCamera;
  }

  function tick(dt) {
    const step = clamp(Number(dt) || 0, 0, 0.1);
    if (activeSpeaker) speakTime += step;
    if (lineTimer > 0) {
      lineTimer = Math.max(0, lineTimer - step);
      if (lineTimer <= 0 && lineEl) lineEl.classList.remove('is-visible');
    }
  }

  function poseNpc(f) {
    if (activeSpeaker?.npc?.f === f) poseSpeakingNpc(f, speakTime);
  }

  function updateCamera(camera, playerPos, dt, rayCheck) {
    if (!activeSpeaker?.focus || !playerPos) return false;
    const frame = computeDialogueCamera(playerPos, activeSpeaker.focus);
    if (!frame) return false;
    let cx = frame.cam.x, cy = frame.cam.y, cz = frame.cam.z;
    if (typeof rayCheck === 'function') {
      const dx = cx - frame.look.x, dy = cy - frame.look.y, dz = cz - frame.look.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const hit = rayCheck(frame.look.x, frame.look.y, frame.look.z, dx / dist, dy / dist, dz / dist, dist + 0.25);
      if (hit && hit.ax >= 0 && hit.t < dist) {
        const pull = Math.max(1.1, hit.t - 0.35) / dist;
        cx = frame.look.x + dx * pull;
        cy = frame.look.y + dy * pull;
        cz = frame.look.z + dz * pull;
      }
    }
    const k = Math.min(1, (Number(dt) || 0.016) * 5.5);
    camera.position.x += (cx - camera.position.x) * k;
    camera.position.y += (cy - camera.position.y) * k;
    camera.position.z += (cz - camera.position.z) * k;
    camera.lookAt(frame.look.x, frame.look.y, frame.look.z);
    camera.fov += (frame.fov - camera.fov) * k;
    camera.updateProjectionMatrix();
    return true;
  }

  function snapshot() {
    return {
      mode: activeSpeaker ? 'dialogue' : 'idle',
      speaker: activeSpeaker?.name || '',
      hasCameraFocus: !!activeSpeaker?.focus,
      subtitleVisible: lineTimer > 0,
      lastLine
    };
  }

  return { open, close, showLine, tick, poseNpc, updateCamera, snapshot };
}
