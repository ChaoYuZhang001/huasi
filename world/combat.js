// Real-time non-lethal martial bout slice:
//   识势 (telegraph) → 拆招 (counter window) → 收势 (resolution) → 承担后果 (consequence).
// Pure clock and exchange rules are exported separately so Node unit tests verify
// all stance/counter outcomes without WebGL or DOM dependencies.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const COMBAT_STANCES = Object.freeze({
  overhead: Object.freeze({
    id: 'overhead',
    name: '猛劈势',
    cue: '高举沉劈 · 闪步卸力',
    counter: 'dodge',
    color: 0xe27256,
    hint: 'Space 闪步'
  }),
  sweep: Object.freeze({
    id: 'sweep',
    name: '横扫势',
    cue: '腰马横拦 · 沉架格挡',
    counter: 'parry',
    color: 0xe2b857,
    hint: 'Q 格挡'
  }),
  feint: Object.freeze({
    id: 'feint',
    name: '虚晃势',
    cue: '前探露空 · 抢先拆招',
    counter: 'strike',
    color: 0x6bc4a6,
    hint: 'E 拆招'
  })
});

export const STANCE_ORDER = Object.freeze(['overhead', 'sweep', 'feint']);

export function resolveExchange(stanceId, action, { windowOpen = true } = {}) {
  const stance = COMBAT_STANCES[stanceId];
  if (!stance) return { quality: 'miss', foePosture: 0, playerLoss: 0, note: '双方错步收势。', sound: 'whoosh' };
  if (!['parry', 'dodge', 'strike'].includes(action)) {
    return { quality: 'hit', foePosture: 0, playerLoss: 1, note: '慢了半拍，被对方架住来路。', sound: 'hit' };
  }
  if (!windowOpen) {
    return { quality: 'early', foePosture: 0, playerLoss: 0, note: '出招略早，对方收势变招。', sound: 'whoosh' };
  }
  if (action === stance.counter) {
    const labels = {
      dodge: '侧身卸力闪开沉劈，顺势点破对方重心！',
      parry: '沉架格住横扫，木声清脆，震开对方守势！',
      strike: '看穿虚晃抢先欺身，一式扣住中门！'
    };
    return { quality: 'counter', foePosture: 1, playerLoss: 0, note: labels[action], sound: action === 'parry' ? 'parry' : 'clash' };
  }
  // Blocking an overhead cleave or dodging a sweep cushions impact into a glancing stall
  // instead of a full hit, rewarding defensive reading.
  const cushioned = (stanceId === 'overhead' && action === 'parry') || (stanceId === 'sweep' && action === 'dodge');
  if (cushioned) {
    return { quality: 'glancing', foePosture: 0, playerLoss: 0, note: '勉强化解来势，但没能破开对方架势。', sound: 'clash' };
  }
  return {
    quality: 'hit',
    foePosture: 0,
    playerLoss: 1,
    note: `错判${stance.name}，退了半步稳住身形。`,
    sound: 'hit'
  };
}

export function createCombatClock({
  goal = 3,
  composure = 3,
  sequence = ['overhead', 'sweep', 'feint'],
  bossDamageMultiplier = 1,
  bossHealthMultiplier = 1,
  readyDuration = 0.55,
  telegraphDuration = 1.45,
  exchangeDuration = 0.52,
  settleDuration = 0.95
} = {}) {
  const damageMultiplier = clamp(Number(bossDamageMultiplier) || 1, 0.25, 4);
  const healthMultiplier = clamp(Number(bossHealthMultiplier) || 1, 0.25, 4);
  const scaledGoal = Math.max(1, Math.round(goal * healthMultiplier));
  const order = Array.isArray(sequence) && sequence.length
    ? sequence.filter(id => Object.hasOwn(COMBAT_STANCES, id))
    : [...STANCE_ORDER];
  const stances = order.length ? order : [...STANCE_ORDER];

  let active = false;
  let phase = 'idle'; // idle | ready | telegraph | exchange | settle | done
  let round = 0;
  let time = 0;
  let stance = stances[0];
  let foeBreaks = 0;
  let playerComposure = composure;
  let lastAction = null;
  let lastExchange = null;
  let outcome = ''; // subdued | negotiated | yielded | withdrawn
  let actedThisRound = false;
  let hitstop = 0;

  function start() {
    if (active) return false;
    active = true;
    phase = 'ready';
    round = 0;
    time = 0;
    stance = stances[0];
    foeBreaks = 0;
    playerComposure = composure;
    lastAction = null;
    lastExchange = null;
    outcome = '';
    actedThisRound = false;
    hitstop = 0;
    return true;
  }

  function finish(nextOutcome, note) {
    outcome = nextOutcome;
    phase = 'settle';
    time = 0;
    lastExchange = { quality: nextOutcome, foePosture: 0, playerLoss: 0, note, sound: nextOutcome === 'subdued' || nextOutcome === 'negotiated' ? 'bowl' : 'greet' };
    return { phase, outcome, note };
  }

  function act(action) {
    if (!active || phase !== 'telegraph' || actedThisRound) {
      return { accepted: false, reason: phase !== 'telegraph' ? 'not-telegraph' : 'already-acted' };
    }
    const u = clamp(time / telegraphDuration, 0, 1);
    const windowOpen = u >= 0.24 && u <= 0.96;
    actedThisRound = true;
    lastAction = action;
    const result = resolveExchange(stance, action, { windowOpen });
    lastExchange = result;
    foeBreaks = Math.min(scaledGoal, foeBreaks + result.foePosture);
    playerComposure = Math.max(0, playerComposure - result.playerLoss * damageMultiplier);
    hitstop = result.quality === 'counter' ? 0.085 : result.quality === 'hit' ? 0.07 : 0.035;

    if (foeBreaks >= scaledGoal) {
      finish('subdued', '三破其势 · 对方收步拱手认服。');
      return { accepted: true, ...result, outcome, settled: true };
    }
    if (playerComposure <= 0) {
      finish('yielded', '气力微竭 · 稳步撤回，另寻应对之法。');
      return { accepted: true, ...result, outcome, settled: true };
    }
    phase = 'exchange';
    time = 0;
    return { accepted: true, ...result, outcome: '', settled: false };
  }

  function negotiate({ hasEvidence = false, paid = false } = {}) {
    if (!active || phase === 'settle' || phase === 'done') return { accepted: false };
    const persuasive = foeBreaks >= 1 || hasEvidence || paid;
    const nextOutcome = persuasive ? 'negotiated' : 'withdrawn';
    const note = persuasive
      ? (hasEvidence ? '亮出实证并收势讲理 · 对方放低兵杖让出通路。' : foeBreaks >= 1 ? '已显章法后主动收手 · 对方拱手罢战。' : '以茶钱和解收势 · 双方各退一步。')
      : '主动收势退开 · 冲突暂歇，随时可再交涉。';
    finish(nextOutcome, note);
    return { accepted: true, outcome: nextOutcome, note };
  }

  function tick(dt) {
    if (!active) return null;
    const step = clamp(Number(dt) || 0, 0, 0.1);
    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - step);
      return { event: 'hitstop' };
    }
    time += step;
    if (phase === 'ready' && time >= readyDuration) {
      phase = 'telegraph';
      time = 0;
      actedThisRound = false;
      stance = stances[round % stances.length];
      return { event: 'telegraph', stance };
    }
    if (phase === 'telegraph' && time >= telegraphDuration) {
      // Unanswered telegraph lands as a controlled guard break.
      lastAction = null;
      const result = resolveExchange(stance, null, { windowOpen: true });
      lastExchange = result;
      playerComposure = Math.max(0, playerComposure - result.playerLoss * damageMultiplier);
      hitstop = 0.065;
      if (playerComposure <= 0) {
        finish('yielded', '连失三势 · 稳步退回，不妨歇息后再议。');
        return { event: 'settle', outcome, result };
      }
      phase = 'exchange';
      time = 0;
      return { event: 'timeout', result };
    }
    if (phase === 'exchange' && time >= exchangeDuration) {
      round++;
      phase = 'ready';
      time = 0;
      return { event: 'ready', round };
    }
    if (phase === 'settle' && time >= settleDuration) {
      active = false;
      phase = 'done';
      return { event: 'done', outcome };
    }
    return null;
  }

  function snapshot() {
    const duration = phase === 'ready' ? readyDuration : phase === 'telegraph' ? telegraphDuration : phase === 'exchange' ? exchangeDuration : settleDuration;
    const u = duration > 0 ? clamp(time / duration, 0, 1) : 0;
    return {
      active,
      phase,
      round,
      stance,
      stanceInfo: COMBAT_STANCES[stance],
      u,
      windowOpen: phase === 'telegraph' && u >= 0.24 && u <= 0.96,
      foeBreaks,
      goal: scaledGoal,
      playerComposure,
      maxComposure: composure,
      lastAction,
      lastExchange,
      outcome,
      hitstop
    };
  }

  return { start, act, negotiate, tick, snapshot, get active() { return active; } };
}

export function recordCombatConsequence(journey, { arenaId = 'town', foe = '郑七', outcome = 'withdrawn', teaIntact = true } = {}) {
  if (!journey || typeof journey !== 'object') return null;
  const prev = journey.combat && typeof journey.combat === 'object' ? journey.combat : {};
  const impression = {
    subdued: '以巧破力 · 桥头众人佩服你的章法',
    negotiated: '收势讲理 · 街坊记下了你不动干戈的分寸',
    yielded: '稳步退让 · 虽暂吃暗亏却护住了大局',
    withdrawn: '审势而退 · 留出了再议的余地'
  }[outcome] || '审势而退';

  const next = journey.combat = {
    arenaId,
    foe,
    outcome,
    impression,
    teaIntact: outcome === 'yielded' ? false : teaIntact !== false,
    bruised: outcome === 'yielded',
    bouts: (Number.isSafeInteger(prev.bouts) ? prev.bouts : 0) + 1,
    rewarded: prev.rewarded === true || outcome === 'subdued',
    at: Date.now()
  };

  if (!journey.npcMemory || typeof journey.npcMemory !== 'object') journey.npcMemory = {};
  journey.npcMemory.combat = { foe, outcome, impression, teaIntact: next.teaIntact };
  return next;
}

// Drive real-time 3D martial posture on the existing shoulder/elbow/upper rig
// for both the player avatar and the opponent NPC.
export function poseCombatFigure(f, state, { isPlayer = false } = {}) {
  if (!f || !state?.active) return;
  const { phase, stance, u, lastAction, lastExchange } = state;
  const ease = t => t * t * (3 - 2 * t);
  let waist = 0, lean = 0.08, dip = 0.04;
  let armLx = -0.55, armLz = 0.22, elbLx = -0.95;
  let armRx = -0.65, armRz = -0.22, elbRx = -1.05;

  if (!isPlayer) {
    // Opponent telegraph & strike animations.
    if (phase === 'ready') {
      const sway = Math.sin(u * Math.PI * 2) * 0.14;
      waist = sway; dip = 0.05;
      armRx = -0.75 + sway * 0.4; elbRx = -1.05;
      armLx = -0.55 - sway * 0.4; elbLx = -0.85;
    } else if (phase === 'telegraph') {
      const k = ease(clamp(u * 1.25, 0, 1));
      if (stance === 'overhead') {
        lean = -0.1 * k; dip = -0.02 * k;
        armRx = -0.65 - 2.15 * k; armRz = -0.18 - 0.15 * k; elbRx = -0.7 - 0.4 * k;
        armLx = -0.5 - 1.55 * k; armLz = 0.25 * k; elbLx = -0.9;
      } else if (stance === 'sweep') {
        waist = -0.72 * k; lean = 0.06; dip = 0.08 * k;
        armRx = -0.9 * k; armRz = -0.85 * k; elbRx = -0.45 * k;
        armLx = -0.75 * k; armLz = 0.42 * k; elbLx = -1.1;
      } else {
        // Feint: crouched low probe, guard slightly open.
        waist = 0.35 * Math.sin(u * Math.PI * 2); lean = 0.18 * k; dip = 0.11 * k;
        armLx = -1.15 * k; armLz = 0.1; elbLx = -0.35;
        armRx = -0.25; armRz = -0.45 * k; elbRx = -0.75;
      }
    } else if (phase === 'exchange') {
      const k = Math.sin(Math.PI * clamp(u, 0, 1));
      if (lastExchange?.quality === 'counter') {
        // Staggered back after player's counter.
        lean = -0.32 * k; waist = 0.45 * k; dip = 0.02;
        armRx = -0.2 + 0.5 * k; armRz = -0.65 * k; elbRx = -0.3;
        armLx = -0.2 + 0.4 * k; armLz = 0.65 * k; elbLx = -0.3;
      } else {
        // Follow-through strike.
        lean = 0.24 * k; waist = stance === 'sweep' ? 0.65 * k : -0.25 * k;
        armRx = -1.65 * k - 0.3; elbRx = -0.25;
        armLx = -0.4; elbLx = -0.85;
      }
    } else if (phase === 'settle') {
      const k = ease(clamp(u * 1.4, 0, 1));
      lean = state.outcome === 'subdued' || state.outcome === 'negotiated' ? 0.28 * k : 0.05;
      armLx = -0.85 * k; armRx = -0.85 * k; armLz = -0.28 * k; armRz = 0.28 * k;
      elbLx = -1.45 * k; elbRx = -1.45 * k;
    }
  } else {
    // Player guard, dodge, parry, strike & closing salute animations.
    if (phase === 'ready' || phase === 'telegraph') {
      const breathe = Math.sin(u * Math.PI * 2) * 0.06;
      waist = -0.18 + breathe; dip = 0.06;
      armLx = -0.88; armLz = 0.22; elbLx = -1.1;
      armRx = -0.72; armRz = -0.16; elbRx = -1.25;
    } else if (phase === 'exchange') {
      const k = Math.sin(Math.PI * clamp(u, 0, 1));
      if (lastAction === 'parry') {
        waist = 0.24 * k; lean = -0.05 * k; dip = 0.09 * k;
        armLx = -1.35 * k - 0.4; armLz = -0.22 * k; elbLx = -1.35;
        armRx = -1.25 * k - 0.4; armRz = 0.22 * k; elbRx = -1.35;
      } else if (lastAction === 'dodge') {
        waist = -0.58 * k; lean = 0.16 * k; dip = 0.14 * k;
        armLx = -0.4; armLz = 0.52 * k; elbLx = -0.7;
        armRx = -1.1 * k - 0.3; armRz = -0.35 * k; elbRx = -0.5;
      } else if (lastAction === 'strike') {
        waist = 0.42 * k; lean = 0.22 * k; dip = 0.08 * k;
        armRx = -1.72 * k - 0.3; armRz = 0.05; elbRx = -0.18;
        armLx = -0.5; armLz = 0.38 * k; elbLx = -1.1;
      } else {
        lean = -0.26 * k; dip = 0.04;
        armLx = -0.2; armRx = -0.2; armLz = 0.45 * k; armRz = -0.45 * k;
      }
    } else if (phase === 'settle') {
      const k = ease(clamp(u * 1.4, 0, 1));
      lean = 0.22 * k;
      armLx = -0.85 * k; armRx = -0.85 * k; armLz = -0.28 * k; armRz = 0.28 * k;
      elbLx = -1.45 * k; elbRx = -1.45 * k;
    }
  }

  f.upper.rotation.set(lean, waist, 0);
  f.upper.position.y -= dip;
  f.armL.rotation.set(armLx, 0, armLz);
  f.armR.rotation.set(armRx, 0, armRz);
  if (f.elbL) f.elbL.rotation.set(elbLx, 0, 0);
  if (f.elbR) f.elbR.rotation.set(elbRx, 0, 0);
  if (f.head) f.head.rotation.y = -waist * 0.45;
}

export function createCombatController(h) {
  const { THREE } = h;
  let linkLoaded = false;
  function ensureCss() {
    if (linkLoaded || typeof document === 'undefined') return;
    linkLoaded = true;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./combat.css', import.meta.url).href;
    document.head.append(link);
  }

  const rootUi = typeof document !== 'undefined' ? document.createElement('section') : null;
  if (rootUi) {
    rootUi.className = 'sansi-combat';
    rootUi.id = 'combatHud';
    rootUi.hidden = true;
    rootUi.setAttribute('aria-label', '江湖拆招');
    rootUi.innerHTML = `
      <div class="sc-top">
        <div class="sc-meters">
          <div class="sc-side is-player">
            <span class="sc-name" data-player-name>我方气定</span>
            <div class="sc-pips" data-player-pips><i></i><i></i><i></i></div>
          </div>
          <div class="sc-phase" data-phase>识势</div>
          <div class="sc-side is-foe">
            <span class="sc-name" data-foe-name>对手破势</span>
            <div class="sc-pips" data-foe-pips><i></i><i></i><i></i></div>
          </div>
        </div>
        <div class="sc-telegraph">
          <span class="sc-badge" data-badge>起势</span>
          <span data-cue>观察对手肩肘与步法</span>
        </div>
        <div class="sc-bar"><span class="sc-bar-zone"></span><i class="sc-bar-fill" data-fill></i></div>
        <div class="sc-callout" data-callout></div>
      </div>
      <div class="sc-controls">
        <button type="button" class="sc-btn" data-act="parry"><kbd>Q</kbd><span>沉架格挡</span></button>
        <button type="button" class="sc-btn" data-act="dodge"><kbd>Space</kbd><span>卸力闪步</span></button>
        <button type="button" class="sc-btn" data-act="strike"><kbd>E</kbd><span>抢先拆招</span></button>
        <button type="button" class="sc-btn is-exit" data-act="negotiate"><kbd>R</kbd><span>收手讲理</span></button>
      </div>`;
    for (const pip of rootUi.querySelectorAll('.sc-pips i')) pip.className = 'sc-pip';
    document.body.append(rootUi);
  }

  let clock = null;
  let bout = null; // { foeNpc, foeName, arenaId, center, baseYaw, savedPose, savedFoePos, savedFoeYaw, prevPost, onDone, hasEvidence, paid }
  let arenaMesh = null;
  let stanceArc = null;
  let sparks = [];
  let shake = 0;

  function ensureArena(scene) {
    if (arenaMesh) return;
    arenaMesh = new THREE.Group();
    arenaMesh.name = 'sansi-combat-arena';
    arenaMesh.visible = false;
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(2.35, 2.52, 48),
      new THREE.MeshBasicMaterial({ color: 0xd9b86c, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.04;
    arenaMesh.add(outer);

    stanceArc = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.18, 28, 1, -Math.PI * 0.35, Math.PI * 0.7),
      new THREE.MeshBasicMaterial({ color: 0xe27256, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
    );
    stanceArc.rotation.x = -Math.PI / 2;
    stanceArc.position.y = 0.055;
    arenaMesh.add(stanceArc);
    scene.add(arenaMesh);
  }

  function burstSparks(scene, pos, color = 0xffdd88) {
    if (!scene) return;
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.036, 5, 4),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
      );
      m.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 2.4;
      scene.add(m);
      sparks.push({ m, vx: Math.cos(a) * spd, vy: 1.4 + Math.random() * 1.9, vz: Math.sin(a) * spd, life: 0.34 });
    }
  }

  function clearSparks() {
    for (const s of sparks) {
      s.m.removeFromParent();
      s.m.geometry.dispose();
      s.m.material.dispose();
    }
    sparks = [];
  }

  function syncHud(state) {
    if (!rootUi || !state) return;
    const phaseLabel = { ready: '对峙', telegraph: '识势', exchange: '拆招', settle: '收势' }[state.phase] || '识势';
    rootUi.querySelector('[data-phase]').textContent = phaseLabel;
    rootUi.querySelector('[data-foe-name]').textContent = `${bout?.foeName || '对手'} · 破势 ${state.foeBreaks}/${state.goal}`;
    rootUi.querySelector('[data-player-name]').textContent = `我方气定 ${state.playerComposure}/${state.maxComposure}`;

    const pPips = rootUi.querySelectorAll('[data-player-pips] .sc-pip');
    pPips.forEach((el, i) => el.classList.toggle('on', i < state.playerComposure));
    const fPips = rootUi.querySelectorAll('[data-foe-pips] .sc-pip');
    fPips.forEach((el, i) => el.classList.toggle('on', i < state.foeBreaks));

    const badge = rootUi.querySelector('[data-badge]');
    const cue = rootUi.querySelector('[data-cue]');
    const fill = rootUi.querySelector('[data-fill]');
    const callout = rootUi.querySelector('[data-callout]');

    if (state.phase === 'telegraph') {
      badge.textContent = state.stanceInfo.name;
      badge.dataset.stance = state.stance;
      cue.textContent = state.stanceInfo.cue;
      fill.style.width = `${Math.round(state.u * 100)}%`;
      fill.classList.toggle('is-window', state.windowOpen);
    } else if (state.phase === 'exchange') {
      badge.textContent = state.lastExchange?.quality === 'counter' ? '破势！' : state.lastExchange?.quality === 'hit' ? '受制' : '交锋';
      badge.dataset.stance = state.stance;
      cue.textContent = state.lastExchange?.note || '';
      fill.style.width = '100%';
      fill.classList.remove('is-window');
    } else if (state.phase === 'settle') {
      badge.textContent = '收势';
      badge.dataset.stance = '';
      cue.textContent = state.lastExchange?.note || '双方收势';
      fill.style.width = '100%';
      fill.classList.remove('is-window');
    } else {
      badge.textContent = '观势';
      badge.dataset.stance = '';
      cue.textContent = '留意对手起手方位';
      fill.style.width = `${Math.round(state.u * 30)}%`;
      fill.classList.remove('is-window');
    }

    callout.textContent = state.lastExchange?.note || '读懂来势再出手 · 按 R 可随时收手讲理';

    for (const btn of rootUi.querySelectorAll('.sc-btn[data-act]')) {
      const act = btn.dataset.act;
      btn.classList.toggle('is-recommended', state.phase === 'telegraph' && state.windowOpen && act === state.stanceInfo.counter);
    }
  }

  function finishBout(outcome, note) {
    if (!bout) return;
    const finished = bout;
    bout = null;
    clock = null;
    if (rootUi) rootUi.hidden = true;
    if (arenaMesh) arenaMesh.visible = false;
    clearSparks();
    if (finished.foeNpc) {
      finished.foeNpc.f.post = finished.prevPost || null;
      finished.foeNpc.p.copy(finished.savedFoePos);
      finished.foeNpc.f.g.position.copy(finished.savedFoePos);
      finished.foeNpc.yaw = finished.savedFoeYaw;
      finished.foeNpc.f.g.rotation.y = finished.savedFoeYaw;
      finished.foeNpc.fixed = finished.savedFoeFixed;
    }
    const avatar = h.avatar?.();
    if (avatar) {
      avatar.upper.rotation.set(0, 0, 0);
      avatar.head.rotation.y = 0;
    }
    h.end?.(finished.savedCamera);
    finished.onDone?.({ outcome, note, foeName: finished.foeName, arenaId: finished.arenaId });
  }

  function start(config = {}) {
    if (bout || !h.canStart?.()) return false;
    ensureCss();
    const { foeNpc, foeName = '郑七', arenaId = 'town', sequence, hasEvidence = false, paid = false, onDone } = config;
    if (!foeNpc?.f) return false;
    const configStore = globalThis.__SANSI_REMOTE_CONFIG__;
    clock = createCombatClock({
      sequence,
      bossDamageMultiplier: configStore?.value?.('bossDamageMultiplier', 1) ?? 1,
      bossHealthMultiplier: configStore?.value?.('bossHealthMultiplier', 1) ?? 1
    });
    if (!clock.start()) return false;

    const pPos = h.playerPos();
    const fPos = foeNpc.p.clone();
    const dx = fPos.x - pPos.x, dz = fPos.z - pPos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const ux = dx / dist, uz = dz / dist;
    const center = new THREE.Vector3((pPos.x + fPos.x) * 0.5, fPos.y, (pPos.z + fPos.z) * 0.5);
    const baseYaw = Math.atan2(ux, uz);
    const playerSpot = new THREE.Vector3(center.x - ux * 1.35, fPos.y, center.z - uz * 1.35);
    const foeSpot = new THREE.Vector3(center.x + ux * 1.35, fPos.y, center.z + uz * 1.35);

    const savedCamera = h.begin?.(playerSpot, Math.atan2(-ux, -uz));
    const prevPost = foeNpc.f.post;
    bout = {
      foeNpc, foeName, arenaId, center, ux, uz, baseYaw, playerSpot, foeSpot,
      savedCamera, savedFoePos: foeNpc.p.clone(), savedFoeYaw: foeNpc.yaw, savedFoeFixed: foeNpc.fixed,
      prevPost, hasEvidence, paid, onDone
    };
    foeNpc.fixed = true;
    foeNpc.p.copy(foeSpot);
    foeNpc.f.g.position.copy(foeSpot);
    foeNpc.yaw = baseYaw + Math.PI;
    foeNpc.f.g.rotation.y = foeNpc.yaw;
    foeNpc.f.post = f => {
      if (clock?.active) poseCombatFigure(f, clock.snapshot(), { isPlayer: false });
    };

    ensureArena(h.scene);
    arenaMesh.position.copy(center);
    arenaMesh.visible = true;
    if (rootUi) rootUi.hidden = false;
    shake = 0;
    h.sound?.('bell');
    h.stageLine?.({ speaker: foeName, text: '先接我三招，看你是真懂章法，还是只带了张嘴！' });
    syncHud(clock.snapshot());
    return true;
  }

  function perform(action) {
    if (!bout || !clock?.active) return null;
    if (action === 'negotiate') {
      const res = clock.negotiate({ hasEvidence: bout.hasEvidence, paid: bout.paid });
      if (res.accepted) {
        h.sound?.('greet');
        h.stageLine?.({ speaker: bout.foeName, text: res.note });
        syncHud(clock.snapshot());
      }
      return res;
    }
    const res = clock.act(action);
    if (!res.accepted) return res;
    const mid = bout.center.clone().add(new THREE.Vector3(0, 1.25, 0));
    if (res.quality === 'counter') {
      shake = 0.16;
      burstSparks(h.scene, mid, 0xffe08a);
      h.sound?.(res.sound || 'parry');
      h.haptic?.('action');
    } else if (res.quality === 'hit') {
      shake = 0.22;
      burstSparks(h.scene, mid, 0xe86c4f);
      h.sound?.('hit');
      h.haptic?.('action');
    } else {
      shake = 0.06;
      h.sound?.(res.sound || 'whoosh');
    }
    if (res.settled) {
      h.stageLine?.({ speaker: bout.foeName, text: clock.snapshot().lastExchange?.note || '' });
    }
    syncHud(clock.snapshot());
    return res;
  }

  function cancel() {
    if (!bout) return;
    finishBout('withdrawn', '你收势退开一步，暂且停手。');
  }

  if (rootUi) {
    for (const btn of rootUi.querySelectorAll('.sc-btn[data-act]')) {
      const handler = e => { e.preventDefault(); e.stopPropagation(); perform(btn.dataset.act); };
      btn.addEventListener('touchstart', handler, { passive: false });
      btn.addEventListener('click', handler);
    }
  }

  function tick(dt) {
    // Update impact sparks even during hitstop.
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        s.m.removeFromParent(); s.m.geometry.dispose(); s.m.material.dispose(); sparks.splice(i, 1); continue;
      }
      s.vy -= 7.5 * dt;
      s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
      s.m.material.opacity = clamp(s.life / 0.34, 0, 1);
    }
    if (!bout || !clock) return;
    const ev = clock.tick(dt);
    const state = clock.snapshot();
    if (ev?.event === 'telegraph') {
      h.sound?.('whoosh');
    } else if (ev?.event === 'timeout') {
      shake = 0.2;
      burstSparks(h.scene, bout.center.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xe86c4f);
      h.sound?.('hit');
    } else if (ev?.event === 'done') {
      finishBout(ev.outcome, state.lastExchange?.note || '');
      return;
    }

    // Dynamic 3D footwork displacement (dodge sidestep, strike lunge, stagger recoil).
    const pOffset = new THREE.Vector3();
    const fOffset = new THREE.Vector3();
    const sideX = -bout.uz, sideZ = bout.ux;
    if (state.phase === 'exchange') {
      const k = Math.sin(Math.PI * state.u);
      if (state.lastAction === 'dodge') pOffset.set(sideX * 0.72 * k, 0, sideZ * 0.72 * k);
      else if (state.lastAction === 'strike') pOffset.set(bout.ux * 0.52 * k, 0, bout.uz * 0.52 * k);
      if (state.lastExchange?.quality === 'counter') fOffset.set(bout.ux * 0.45 * k, 0, bout.uz * 0.45 * k);
      else fOffset.set(-bout.ux * 0.48 * k, 0, -bout.uz * 0.48 * k);
    } else if (state.phase === 'telegraph') {
      const k = state.u * 0.22;
      fOffset.set(-bout.ux * k, 0, -bout.uz * k);
    }
    h.setPlayerCombatPose?.(
      bout.playerSpot.x + pOffset.x, bout.playerSpot.y, bout.playerSpot.z + pOffset.z,
      bout.baseYaw
    );
    bout.foeNpc.p.set(bout.foeSpot.x + fOffset.x, bout.foeSpot.y, bout.foeSpot.z + fOffset.z);
    bout.foeNpc.f.g.position.copy(bout.foeNpc.p);
    bout.foeNpc.f.g.rotation.y = bout.baseYaw + Math.PI;

    // Update ground stance ring visual.
    if (stanceArc) {
      const showArc = state.phase === 'telegraph' || state.phase === 'exchange';
      stanceArc.visible = showArc;
      if (showArc) {
        stanceArc.material.color.setHex(state.stanceInfo.color);
        stanceArc.material.opacity = state.windowOpen ? 0.85 : 0.46;
        stanceArc.rotation.z = -(bout.baseYaw + Math.PI);
        const s = 1 + 0.14 * Math.sin(state.u * Math.PI);
        stanceArc.scale.set(s, s, 1);
      }
    }
    shake = Math.max(0, shake - dt * 1.1);
    syncHud(state);
  }

  function updateCamera(camera, dt) {
    if (!bout || !clock?.active) return false;
    // Frame both fighters from a dramatic side-shoulder martial angle.
    const sideX = -bout.uz, sideZ = bout.ux;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 0.65 : 0;
    const targetPos = new THREE.Vector3(
      bout.center.x + sideX * 4.2 - bout.ux * 1.85 + sx,
      bout.center.y + 2.05 + sy,
      bout.center.z + sideZ * 4.2 - bout.uz * 1.85
    );
    camera.position.lerp(targetPos, Math.min(1, dt * 7));
    camera.lookAt(bout.center.x, bout.center.y + 1.15, bout.center.z);
    camera.fov += (54 - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
    return true;
  }

  function posePlayer(f) {
    if (bout && clock?.active) poseCombatFigure(f, clock.snapshot(), { isPlayer: true });
  }

  function snapshot() {
    if (!bout || !clock) return { active: false, phase: 'idle' };
    return { ...clock.snapshot(), foeName: bout.foeName, arenaId: bout.arenaId };
  }

  return {
    start, perform, cancel, tick, updateCamera, posePlayer, snapshot,
    get active() { return !!(bout && clock?.active); }
  };
}
