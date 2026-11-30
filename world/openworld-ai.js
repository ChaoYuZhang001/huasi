// Systemic GTA-Style Open-World AI:
// 1. Dynamic Traffic Avoidance: Road carriages & wagons sense player/horse ahead,
//    decelerate smoothly to a stop, call out via non-blocking subtitles, and resume once clear.
// 2. Reputation & Chivalry ("江湖侠名" / "官府治安"):
//    - Breaking town marketplace property raises heat & summons a local constable warning
//    - Winning highway bandit encounters raises chivalry rank & earns silver
// 3. Dynamic Roadside Encounters along the 1758m ancient highways (bandit roadblocks,
//    wandering guqin musicians, stranded caravan guards).

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function checkTrafficYield({
  vehiclePos,
  vehicleYaw,
  obstaclePos,
  stopDist = 9.5,
  slowDist = 17.0,
  laneHalfWidth = 3.8
} = {}) {
  if (!vehiclePos || !obstaclePos) return { factor: 1, yielding: false, dist: Infinity };
  const dx = obstaclePos.x - vehiclePos.x;
  const dz = obstaclePos.z - vehiclePos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > slowDist || dist < 0.01) return { factor: 1, yielding: false, dist };

  const fx = Math.sin(vehicleYaw || 0);
  const fz = Math.cos(vehicleYaw || 0);
  const forwardProj = dx * fx + dz * fz;
  if (forwardProj < -0.5) return { factor: 1, yielding: false, dist }; // obstacle is behind carriage

  const lateral = Math.abs(dx * fz - dz * fx);
  if (lateral > laneHalfWidth) return { factor: 1, yielding: false, dist };

  if (forwardProj <= stopDist) return { factor: 0, yielding: true, dist: forwardProj };
  const factor = clamp((forwardProj - stopDist) / (slowDist - stopDist), 0, 1);
  return { factor, yielding: factor < 0.35, dist: forwardProj };
}

export function createReputationSystem({ onEvent = null } = {}) {
  let chivalry = 0;   // 江湖侠名 (-100..+100)
  let heat = 0;       // 治安警戒 (0..3 stars)
  let heatCooldown = 0;
  let deeds = 0;

  function rankTitle() {
    if (heat >= 2) return '官府留察';
    if (heat === 1) return '市井微澜';
    if (chivalry >= 30) return '名动江湖';
    if (chivalry >= 12) return '义气少侠';
    if (chivalry <= -10) return '浪迹狂客';
    return '初入江湖';
  }

  function recordPropertyDamage(regionName = '镇集') {
    chivalry = clamp(chivalry - 3, -100, 100);
    heat = Math.min(3, heat + 1);
    heatCooldown = 38;
    const text = heat >= 2
      ? `官差巡捕正在赶来！撞毁${regionName}货箱已引起市井骚动。`
      : `掌柜高喊：「客官留神脚下！莫再撞翻摊前茶箱酒坛！」`;
    onEvent?.({ kind: 'heat', heat, chivalry, speaker: heat >= 2 ? '巡捕示警' : '街市惊呼', text });
    return snapshot();
  }

  function recordHeroicDeed(label = '路见不平') {
    deeds++;
    chivalry = clamp(chivalry + 12, -100, 100);
    heat = Math.max(0, heat - 1);
    onEvent?.({
      kind: 'chivalry',
      heat,
      chivalry,
      speaker: `江湖侠名 · ${rankTitle()}`,
      text: `${label}，声望大增（当前：${rankTitle()} · 侠义 ${chivalry}）`
    });
    return snapshot();
  }

  function recordCrime(regionName = '三四镇', orgName = '门派执法司') {
    chivalry = clamp(chivalry - 8, -100, 100);
    heat = Math.min(3, Math.max(1, heat + 1));
    heatCooldown = 48;
    const text = `${orgName}通报全境：你在${regionName}拔刃惊扰百姓！巡查执法弟子已出动缉拿（可走近执法弟子按 E 认罚消案，或撤离避风）。`;
    onEvent?.({ kind: 'crime', heat, chivalry, speaker: `${orgName} · 戒律通缉`, text });
    return snapshot();
  }

  function clearHeat(reason = '已向门派执法司认罚消案，恢复清白。') {
    if (heat <= 0) return snapshot();
    heat = 0;
    heatCooldown = 0;
    onEvent?.({ kind: 'order', heat, chivalry, speaker: '门派执法司', text: reason });
    return snapshot();
  }

  function tick(dt) {
    if (heat > 0) {
      heatCooldown -= Math.max(0, Number(dt) || 0);
      if (heatCooldown <= 0) {
        heat = Math.max(0, heat - 1);
        heatCooldown = heat > 0 ? 28 : 0;
      }
    }
  }

  function snapshot() {
    return { chivalry, heat, deeds, rank: rankTitle() };
  }

  return { recordPropertyDamage, recordCrime, clearHeat, recordHeroicDeed, tick, snapshot };
}

export const ROADSIDE_ENCOUNTERS = Object.freeze([
  {
    id: 'bandit-bridge',
    title: '拦路山匪 · 截道抢茶',
    role: '黑风寨刀客',
    name: '独眼彪',
    x: 42, z: 146,
    robe: 5, hat: true,
    line: '此山是我开！过桥留下买路茶钱，否则休怪刀棒无眼！',
    stance: ['overhead', 'feint', 'sweep'],
    reward: 18
  },
  {
    id: 'bandit-pass',
    title: '古道伏兵 · 劫掠镖车',
    role: '山口响马',
    name: '马三爷',
    x: -165, z: 158,
    robe: 6, hat: true,
    line: '商队留下丝绸，少侠若要多管闲事，先接我三招再说！',
    stance: ['sweep', 'overhead', 'feint'],
    reward: 24
  },
  {
    id: 'bandit-songshan',
    title: '嵩山岔口 · 挑衅恶霸',
    role: '江湖悍客',
    name: '铁掌豹',
    x: 86, z: -260,
    robe: 9, bun: true,
    line: '少林山脚下也能遇着硬茬？来来来，领教领教你的步法！',
    stance: ['feint', 'sweep', 'overhead'],
    reward: 22
  }
]);
