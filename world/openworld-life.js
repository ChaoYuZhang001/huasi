// Living Open-World Ecosystem:
// - 22+ settlement residents & patrolling sect disciples with proximity ambient subtitles
// - Live continental traffic: animated horse-drawn carriages & river cargo boats/sampans
// - Soaring flocks of white cranes across mountain ranges & river valleys
// - Open-world sparring masters right on the 1:1 terrain (triggers WORLD.combat directly)
// - Summonable personal steed (H key) using real models/road/riding.glb with gallop physics

import {enhanceRoadPropModel} from './character-polish.js';
import {upgradeNpcCharacter} from './character-craft.js';
import {checkTrafficYield, ROADSIDE_ENCOUNTERS} from './openworld-ai.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;

// Settlement resident profiles & authentic ambient overheard lines (zero modal popups!)
export const OPENWORLD_RESIDENTS = Object.freeze([
  { region: 'town', role: '茶肆掌柜', name: '周掌柜', robe: 1, hat: false, line: '今日河风清润，北岸茶帮的头春茶刚过石桥。', spar: false },
  { region: 'town', role: '南来镖师', name: '铁虎', robe: 3, hat: true, line: '官道修通了，从三四镇快马半日便能望见嵩山山门。', spar: true, stance: ['overhead', 'sweep', 'feint'] },
  { region: 'temple', role: '少林武僧', name: '慧觉', robe: 0, hat: false, bald: true, line: '阿弥陀佛。远来施主不妨在山门前过上三招，活动筋骨。', spar: true, stance: ['overhead', 'sweep', 'feint'] },
  { region: 'wudang', role: '武当道长', name: '清微', robe: 2, dao: true, line: '云海翻涌处正是金顶，心平气和则步履生风。', spar: true, stance: ['sweep', 'feint', 'overhead'] },
  { region: 'emei', role: '峨眉女侠', name: '静仪', robe: 7, long: true, line: '山岚渐起，石阶湿滑，可先在此歇脚听一曲山泉。', spar: true, stance: ['feint', 'sweep', 'overhead'] },
  { region: 'huashan', role: '华山剑客', name: '岳青', robe: 5, bun: true, line: '剑气凌云，削壁之上正适合试一试身手。', spar: true, stance: ['feint', 'overhead', 'sweep'] },
  { region: 'kunlun', role: '昆仑守雪人', name: '苍岚', robe: 4, hat: true, line: '雪线之上寒风刺骨，唯有内息绵长者能登极顶。', spar: true, stance: ['overhead', 'feint', 'sweep'] },
  { region: 'kongtong', role: '崆峒拳师', name: '石勇', robe: 6, bun: true, line: '七伤拳意在稳扎下盘，莫要被山风晃了重心。', spar: false },
  { region: 'ming', role: '明教灯使', name: '昭明', robe: 8, hat: false, line: '圣火长明，山道夜行者见此石灯便不会迷路。', spar: false },
  { region: 'beggar', role: '丐帮舵主', name: '洪九', robe: 9, hat: true, line: '大江南北的消息都在酒碗里，兄弟要打听哪一处地界？', spar: false },
  { region: 'escort', role: '总镖头', name: '震川', robe: 3, hat: true, line: '平川镖车日夜穿梭，沿古道往西便通西域织市。', spar: false },
  { region: 'sanjiang', role: '渡口船家', name: '老艄公', robe: 4, hat: true, line: '双溪汇流处水急浪清，看江面货帆来往最是解忧。', spar: false },
  { region: 'whale', role: '海门舵手', name: '海生', robe: 2, hat: true, line: '潮水涨平了，望见东南海上那座孤岛了吗？御风便能飞抵。', spar: false },
  { region: 'persia', role: '西域织商', name: '阿米尔', robe: 7, hat: false, line: '驼铃刚过沙岭，丝绸与香料都摆在长街上了。', spar: false },
  { region: 'fist', role: '柳巷教头', name: '陈师傅', robe: 5, bun: true, line: '拳脚功夫在日常一吐一纳，切磋不在输赢，在见分晓。', spar: true, stance: ['sweep', 'overhead', 'feint'] },
  { region: 'islands', role: '孤岛钓叟', name: '沧浪翁', robe: 0, hat: true, line: '能渡海踏上此岛的人不多，听涛观云，自得逍遥。', spar: false }
]);

// River channel waypoints along the main continental waterway for continuous boat traffic
export const RIVER_TRAFFIC_ROUTES = Object.freeze([
  { key: 'barge', speed: 4.6, phase: 0.0, points: [[-260, 210], [-140, 205], [-30, 212], [65, 224], [190, 232], [330, 240], [490, 250], [640, 265], [760, 290]] },
  { key: 'skiff', speed: 3.4, phase: 0.42, points: [[520, 252], [380, 242], [220, 234], [90, 224], [-10, 215], [-110, 206], [-210, 208]] },
  { key: 'barge', speed: 4.1, phase: 0.75, points: [[780, 310], [840, 360], [885, 425], [895, 480], [855, 515], [790, 445], [750, 365]] }
]);

// Road caravan loops snapped to heightfield across the valley plains
export const ROAD_CARAVAN_ROUTES = Object.freeze([
  { key: 'coach', speed: 5.4, phase: 0.1, points: [[-118, 152], [-72, 146], [-26, 144], [38, 140], [105, 134], [168, 128], [218, 138], [148, 154], [48, 158], [-48, 156]] },
  { key: 'freight', speed: 4.2, phase: 0.55, points: [[-340, 145], [-255, 154], [-180, 158], [-124, 156], [-195, 148], [-285, 140]] },
  { key: 'coach', speed: 5.0, phase: 0.3, points: [[240, 132], [330, 122], [430, 118], [520, 135], [450, 158], [340, 152]] }
]);

const roadModelCache = new Map();

async function loadRoadAsset(THREE, key) {
  if (!roadModelCache.has(key)) {
    globalThis.__SHANSI_THREE = THREE;
    const promise = import('../vendor/GLTFLoader.js')
      .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(new URL(`../models/road/${key}.glb`, import.meta.url).href))
      .then(gltf => {
        gltf.scene.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
        enhanceRoadPropModel(THREE, gltf.scene, key);
        return gltf.scene;
      })
      .catch(() => {
        roadModelCache.delete(key);
        return null;
      });
    roadModelCache.set(key, promise);
  }
  const tpl = await roadModelCache.get(key);
  return tpl ? tpl.clone(true) : null;
}

function attachHorseAndWheelRig(THREE, model) {
  const wheels = [], legs = [];
  model.traverse(node => {
    const part = node.userData?.part;
    if (part === '左轮' || part === '右轮') wheels.push(node);
    if (!node.isMesh) return;
    let owner = node;
    while (owner && !owner.userData?.part) owner = owner.parent;
    if (!['马体与四肢', '鬃尾、眼与蹄'].includes(owner?.userData?.part)) return;
    const g = node.geometry, p = g.attributes?.position;
    if (!p) return;
    if (!g.morphAttributes.position) {
      const targets = Array.from({ length: 3 }, () => new Float32Array(p.count * 3));
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (z < -0.92 || Math.abs(x) < 0.115) continue;
        const bend = clamp((1.34 - y) / 1.12, 0, 1);
        const pair = (x > 0) === (z > 0);
        targets[0][i * 3 + 2] = (pair ? 1 : -1) * 0.34 * bend * bend;
        targets[pair ? 1 : 2][i * 3 + 1] = 0.145 * bend * bend;
      }
      g.morphTargetsRelative = true;
      g.morphAttributes.position = targets.map(v => new THREE.Float32BufferAttribute(v, 3));
    }
    node.updateMorphTargets();
    legs.push(node);
  });
  let stride = 0;
  return (distance) => {
    stride += distance * 3.8;
    for (const w of wheels) w.rotation.x += distance / Math.max(0.25, w.position.y || 0.6);
    const step = distance > 0.001 ? Math.sin(stride) : 0;
    const lift = distance > 0.001 ? Math.cos(stride) : 0;
    for (const leg of legs) {
      if (leg.morphTargetInfluences) {
        leg.morphTargetInfluences[0] = step;
        leg.morphTargetInfluences[1] = Math.max(lift, 0);
        leg.morphTargetInfluences[2] = Math.max(-lift, 0);
      }
    }
  };
}

export function sampleClosedLoop(points, u) {
  const n = points.length;
  const t = (((u % 1) + 1) % 1) * n;
  const i0 = Math.floor(t) % n;
  const i1 = (i0 + 1) % n;
  const f = t - Math.floor(t);
  const p0 = points[i0], p1 = points[i1];
  const x = p0[0] + (p1[0] - p0[0]) * f;
  const z = p0[1] + (p1[1] - p0[1]) * f;
  const yaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
  return { x, z, yaw };
}

export function computeLoopLength(points) {
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return Math.max(1, total);
}

export function buildOpenWorldLife({
  THREE,
  root,
  a,
  settlementSpawns,
  floorAt,
  waterY = -3.5,
  reputation = null
}) {
  const lifeRoot = new THREE.Group();
  lifeRoot.name = 'openworld-living-ecosystem';
  root.add(lifeRoot);

  // --- 1. Settlement Residents & Open-World Martial Masters ---
  const residents = [];
  let lastWhisperAt = -10;
  for (let idx = 0; idx < OPENWORLD_RESIDENTS.length; idx++) {
    const spec = OPENWORLD_RESIDENTS[idx];
    const spawn = settlementSpawns?.[spec.region];
    if (!spawn) continue;
    const [sx, sy, sz] = spawn;
    const offsetAngle = (idx * 2.15) % TAU;
    const dist = spec.spar ? 5.6 : 4.4;
    let rx = sx + Math.cos(offsetAngle) * dist;
    let rz = sz + Math.sin(offsetAngle) * dist;
    let ry = floorAt(rx, rz, sy + 4);
    if (!Number.isFinite(ry) || Math.abs(ry - sy) > 2.2) {
      rx = sx - 3.6; rz = sz + 3.2; ry = floorAt(rx, rz, sy + 4);
      if (!Number.isFinite(ry)) ry = sy;
    }

    const fig = a.figure({
      robe: spec.robe,
      hat: !!spec.hat,
      bald: !!spec.bald,
      dao: !!spec.dao,
      bun: !!spec.bun,
      long: !!spec.long,
      role: spec.role
    });
    upgradeNpcCharacter(THREE, fig, spec);
    a.tag(fig, `${spec.role} · ${spec.name}`);
    const baseYaw = Math.atan2(sx - rx, sz - rz);
    fig.g.position.set(rx, ry, rz);
    fig.g.rotation.y = baseYaw;
    lifeRoot.add(fig.g);

    const npcRec = {
      f: fig,
      p: new THREE.Vector3(rx, ry, rz),
      home: new THREE.Vector3(rx, ry, rz),
      spec,
      ci: -1,
      tx: -1,
      fixed: true,
      t: idx * 1.7,
      dur: Infinity,
      yaw: baseYaw,
      y0: baseYaw,
      gd: 0,
      greetT: 0,
      gy: 0,
      spokeCooldown: 0,
      upd(actor, dt) {
        const visitor = a.visitor?.();
        const pp = visitor?.pos;
        if (!pp) return [0, 0, false];
        const dx = pp.x - actor.p.x, dz = pp.z - actor.p.z;
        const d = Math.hypot(dx, dz);
        actor.spokeCooldown = Math.max(0, actor.spokeCooldown - dt);
        if (d < 8.5) {
          // Turn naturally toward the traveller and emit an overheard stage line (no popup!)
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - actor.yaw;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          actor.yaw += diff * Math.min(1, dt * 4.2);
          if (d < 6.4 && actor.spokeCooldown <= 0 && (actor.t - lastWhisperAt > 7.5)) {
            actor.spokeCooldown = 28;
            lastWhisperAt = actor.t;
            a.stageLine?.({ speaker: `${spec.role} · ${spec.name}`, text: spec.line, duration: 4.0 });
          }
          return [d < 4.5 ? 0.55 : 0, 0, false];
        }
        // Gentle patrol stroll around the courtyard radius
        const orbit = actor.t * 0.24 + idx;
        const patrolR = spec.spar ? 1.8 : 2.6;
        const tx = actor.home.x + Math.cos(orbit) * patrolR;
        const tz = actor.home.z + Math.sin(orbit) * patrolR;
        const ty = floorAt(tx, tz, actor.home.y + 3);
        if (Number.isFinite(ty) && Math.abs(ty - actor.home.y) < 1.8) {
          const mx = tx - actor.p.x, mz = tz - actor.p.z;
          const md = Math.hypot(mx, mz);
          if (md > 0.04) {
            const step = Math.min(md, 0.95 * dt);
            actor.p.x += (mx / md) * step;
            actor.p.z += (mz / md) * step;
            actor.p.y += (ty - actor.p.y) * Math.min(1, dt * 6);
            const walkYaw = Math.atan2(mx, mz);
            let diff = walkYaw - actor.yaw;
            while (diff > Math.PI) diff -= TAU;
            while (diff < -Math.PI) diff += TAU;
            actor.yaw += diff * Math.min(1, dt * 3.5);
            return [0, 0, true];
          }
        }
        return [0, 0, false];
      }
    };
    a.pushNpc?.(npcRec);
    residents.push(npcRec);

    if (spec.spar) {
      a.on(
        `openworld:spar:${spec.region}`,
        new THREE.Vector3(rx, ry + 1.4, rz),
        4.6,
        () => `与${spec.name}切磋武艺`,
        () => {
          const combat = a.combat;
          if (combat && !combat.active) {
            combat.start({
              foe: npcRec,
              foeName: `${spec.role} · ${spec.name}`,
              foeSub: '全境演武 · 点到为止',
              sequence: spec.stance || ['overhead', 'sweep', 'feint'],
              onFinish(res) {
                const msg = res?.outcome === 'subdued'
                  ? `${spec.name}收招抱拳：「少侠好身手！此去江湖前路宽阔。」`
                  : `${spec.name}拱手一笑：「山高水长，日后随时再来切磋。」`;
                a.stageLine?.({ speaker: `${spec.role} · ${spec.name}`, text: msg, duration: 4.5 });
              }
            });
          } else {
            a.stageLine?.({ speaker: `${spec.role} · ${spec.name}`, text: spec.line, duration: 4.0 });
          }
        }
      );
    } else {
      a.on(
        `openworld:talk:${spec.region}`,
        new THREE.Vector3(rx, ry + 1.4, rz),
        4.2,
        () => `与${spec.name}寒暄`,
        () => {
          npcRec.greetT = 2.0;
          const pp = a.visitor?.()?.pos;
          if (pp) npcRec.gy = Math.atan2(pp.x - npcRec.p.x, pp.z - npcRec.p.z);
          a.stageLine?.({ speaker: `${spec.role} · ${spec.name}`, text: spec.line, duration: 4.6 });
        }
      );
    }
  }

  // --- 1b. Bustling Reactive Crowd Strollers (town streets, stone bridge, Shaolin, Wudang, Kunlun!) ---
  const crowdDefs = [
    // 三四镇河滨长街与石桥行人
    { region: 'town', role: '赶集镇民', robe: 2, speed: 1.55, phase: 0.05, pts: [[-68, 178], [-44, 174], [-18, 174], [8, 174], [-22, 180], [-56, 182]] },
    { region: 'town', role: '茶帮伙计', robe: 4, hat: true, speed: 1.72, phase: 0.28, pts: [[-58, 166], [-32, 172], [-6, 173], [14, 176], [-14, 168], [-48, 162]] },
    { region: 'town', role: '游方书生', robe: 7, speed: 1.38, phase: 0.52, pts: [[-74, 172], [-50, 170], [-28, 176], [-4, 175], [-36, 184]] },
    { region: 'town', role: '采买妇人', robe: 6, long: true, speed: 1.30, phase: 0.76, pts: [[-66, 180], [-40, 176], [-16, 175], [-38, 166], [-62, 169]] },
    { region: 'town', role: '江北货郎', robe: 1, hat: true, speed: 1.62, phase: 0.14, pts: [[-45, 173], [-15, 173], [18, 174], [2, 180], [-30, 179]] },
    { region: 'town', role: '行脚僧', robe: 0, bald: true, speed: 1.44, phase: 0.64, pts: [[-52, 175], [-20, 174], [10, 175], [-18, 169]] },
    // 少林寺山门巡寺武僧与香客
    { region: 'temple', role: '巡寺武僧', robe: 0, bald: true, speed: 1.55, phase: 0.1, localLoop: [[-10, -4], [10, -4], [12, 8], [-12, 8]] },
    { region: 'temple', role: '挑水沙弥', robe: 4, bald: true, speed: 1.48, phase: 0.45, localLoop: [[-8, 6], [8, 6], [10, -8], [-8, -8]] },
    { region: 'temple', role: '上香居士', robe: 2, speed: 1.28, phase: 0.78, localLoop: [[-14, 2], [2, 10], [14, 2], [0, -6]] },
    // 武当与昆仑弟子
    { region: 'wudang', role: '巡山道童', robe: 2, dao: true, speed: 1.50, phase: 0.2, localLoop: [[-9, -5], [9, -5], [9, 7], [-9, 7]] },
    { region: 'wudang', role: '炼丹道士', robe: 7, dao: true, speed: 1.32, phase: 0.65, localLoop: [[-6, 8], [10, 4], [6, -7], [-10, -3]] },
    { region: 'kunlun', role: '雪顶守卫', robe: 4, hat: true, speed: 1.42, phase: 0.15, localLoop: [[-10, -4], [10, -4], [10, 6], [-10, 6]] },
    { region: 'kunlun', role: '采雪药童', robe: 9, speed: 1.35, phase: 0.60, localLoop: [[-6, 6], [8, 6], [8, -6], [-6, -6]] },
    // 峨眉、华山、双溪渡、西域
    { region: 'emei', role: '峨眉女弟子', robe: 7, long: true, speed: 1.45, phase: 0.25, localLoop: [[-8, -4], [8, -4], [8, 6], [-8, 6]] },
    { region: 'huashan', role: '华山剑童', robe: 5, bun: true, speed: 1.58, phase: 0.35, localLoop: [[-8, -5], [8, -5], [8, 5], [-8, 5]] },
    { region: 'sanjiang', role: '渡口脚夫', robe: 3, hat: true, speed: 1.60, phase: 0.40, localLoop: [[-9, -4], [9, -4], [9, 6], [-9, 6]] },
    { region: 'persia', role: '西域商旅', robe: 8, hat: true, speed: 1.48, phase: 0.50, localLoop: [[-10, -4], [10, -4], [10, 6], [-10, 6]] },
    { region: 'escort', role: '镖局趟子手', robe: 3, hat: true, speed: 1.64, phase: 0.30, localLoop: [[-9, -5], [9, -5], [9, 5], [-9, 5]] }
  ];

  const crowdActors = [];
  let lastCrowdReactAt = -20;

  for (let cIdx = 0; cIdx < crowdDefs.length; cIdx++) {
    const def = crowdDefs[cIdx];
    const sp = settlementSpawns?.[def.region];
    if (!sp) continue;
    const [sx, sy, sz] = sp;
    const pts = def.pts || def.localLoop.map(([dx, dz]) => [sx + dx, sz + dz]);
    const loopLen = computeLoopLength(pts);
    const startPt = sampleClosedLoop(pts, def.phase);
    const startY = floorAt(startPt.x, startPt.z, sy + 6);
    if (!Number.isFinite(startY) || startY < waterY + 0.6) continue;

    const fig = a.figure?.({
      robe: def.robe,
      hat: Boolean(def.hat),
      bald: Boolean(def.bald),
      dao: Boolean(def.dao),
      long: Boolean(def.long),
      bun: Boolean(def.bun),
      role: def.role
    });
    if (!fig) continue;
    upgradeNpcCharacter(THREE, fig, def);
    fig.g.position.set(startPt.x, startY, startPt.z);
    fig.g.rotation.y = startPt.yaw;
    lifeRoot.add(fig.g);

    const stroller = {
      f: fig,
      p: new THREE.Vector3(startPt.x, startY, startPt.z),
      ci: -1,
      tx: -1,
      fixed: true,
      t: cIdx * 0.9,
      dur: Infinity,
      yaw: startPt.yaw,
      y0: startPt.yaw,
      gd: 0,
      greetT: 0,
      gy: 0,
      u: def.phase,
      fleeT: 0,
      fleeVx: 0,
      fleeVz: 0,
      upd(actor, dt) {
        const visitor = a.visitor?.();
        const pp = visitor?.pos;
        const pvel = visitor?.vel;
        if (actor.fleeT > 0) {
          actor.fleeT = Math.max(0, actor.fleeT - dt);
          const nx = actor.p.x + actor.fleeVx * dt;
          const nz = actor.p.z + actor.fleeVz * dt;
          const ny = floorAt(nx, nz, actor.p.y + 3);
          if (Number.isFinite(ny) && ny > waterY + 0.6 && Math.abs(ny - actor.p.y) < 1.8) {
            actor.p.set(nx, actor.p.y + (ny - actor.p.y) * Math.min(1, dt * 8), nz);
            actor.yaw = Math.atan2(actor.fleeVx, actor.fleeVz);
            return [0, 0, true];
          }
          actor.fleeT = 0;
        }
        // Automatically sidestep fast galloping horses or sprinting players!
        if (pp && pvel) {
          const dx = actor.p.x - pp.x, dz = actor.p.z - pp.z;
          const dist = Math.hypot(dx, dz);
          const pSpeed = Math.hypot(pvel.x, pvel.z);
          if (dist < 4.2 && pSpeed > 9.5 && dist > 0.05) {
            actor.fleeT = 1.6;
            actor.fleeVx = (dx / dist) * 3.8;
            actor.fleeVz = (dz / dist) * 3.8;
            if (clock - lastCrowdReactAt > 8) {
              lastCrowdReactAt = clock;
              a.stageLine?.({ speaker: def.role, text: '哎呀！慢些跑马，险些撞上！', duration: 2.8 });
            }
            return [0, 0, true];
          }
        }
        // Advance smoothly along street / bridge / courtyard loop
        actor.u = (actor.u + (def.speed * dt) / loopLen) % 1;
        const sample = sampleClosedLoop(pts, actor.u);
        const ny = floorAt(sample.x, sample.z, actor.p.y + 4);
        if (Number.isFinite(ny) && ny > waterY + 0.6 && Math.abs(ny - actor.p.y) < 2.6) {
          const mx = sample.x - actor.p.x, mz = sample.z - actor.p.z;
          actor.p.x += mx * Math.min(1, dt * 4.5);
          actor.p.z += mz * Math.min(1, dt * 4.5);
          actor.p.y += (ny - actor.p.y) * Math.min(1, dt * 8);
          const walkYaw = Math.atan2(mx, mz);
          let diff = walkYaw - actor.yaw;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          actor.yaw += diff * Math.min(1, dt * 5.0);
          return [0, 0, true];
        }
        return [0, 0, false];
      }
    };
    a.pushNpc?.(stroller);
    crowdActors.push(stroller);
  }

  function triggerCrowdReaction(origin, kind = 'slash') {
    if (!origin) return 0;
    let reacted = 0;
    for (const actor of crowdActors) {
      const dx = actor.p.x - origin.x, dz = actor.p.z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d < 10.5 && d > 0.05) {
        actor.fleeT = 2.0;
        actor.fleeVx = (dx / d) * 3.6;
        actor.fleeVz = (dz / d) * 3.6;
        reacted++;
      }
    }
    if (reacted > 0 && clock - lastCrowdReactAt > 7) {
      lastCrowdReactAt = clock;
      a.stageLine?.({
        speaker: '街坊行人',
        text: kind === 'slash' ? '哇——好凌厉的剑气，快让开些！' : '大侠身法好快！',
        duration: 2.8
      });
    }
    return reacted;
  }

  // --- 2. Continental River Traffic & Road Caravans ---
  const movers = [];

  for (const route of RIVER_TRAFFIC_ROUTES) {
    const holder = new THREE.Group();
    holder.name = `openworld-river:${route.key}`;
    lifeRoot.add(holder);
    const len = computeLoopLength(route.points);
    const item = { holder, kind: 'boat', route, len, u: route.phase, rig: null, bobPhase: route.phase * 12 };
    movers.push(item);
    loadRoadAsset(THREE, route.key).then(model => {
      if (!model || !holder.parent) return;
      model.scale.setScalar(1.35);
      holder.add(model);
      item.rig = attachHorseAndWheelRig(THREE, model);
    });
  }

  for (const route of ROAD_CARAVAN_ROUTES) {
    const holder = new THREE.Group();
    holder.name = `openworld-caravan:${route.key}`;
    lifeRoot.add(holder);
    const len = computeLoopLength(route.points);
    const item = { holder, kind: 'caravan', route, len, u: route.phase, rig: null, y: 0, speedScale: 1, calloutCd: 0 };
    movers.push(item);
    loadRoadAsset(THREE, route.key).then(model => {
      if (!model || !holder.parent) return;
      holder.add(model);
      item.rig = attachHorseAndWheelRig(THREE, model);
    });
  }

  // --- 2b. Dynamic Roadside Bandit Encounters along the 1758m highways ---
  const encounters = [];
  for (let ei = 0; ei < ROADSIDE_ENCOUNTERS.length; ei++) {
    const enc = ROADSIDE_ENCOUNTERS[ei];
    const ey = floorAt(enc.x, enc.z, 180);
    if (!Number.isFinite(ey) || ey < -1.5) continue;
    const fig = a.figure({ robe: enc.robe, hat: !!enc.hat, bun: !!enc.bun, role: enc.role });
    upgradeNpcCharacter(THREE, fig, enc);
    a.tag(fig, `${enc.role} · ${enc.name}`);
    fig.g.position.set(enc.x, ey, enc.z);
    lifeRoot.add(fig.g);

    const foeRec = {
      f: fig,
      p: new THREE.Vector3(enc.x, ey, enc.z),
      ci: -1, tx: -1, fixed: true, t: ei * 2.1, dur: Infinity, yaw: 0, y0: 0,
      gd: 0, greetT: 0, gy: 0, defeated: false, warned: false,
      upd(actor, dt) {
        const pp = a.visitor?.()?.pos;
        if (!pp || actor.defeated) return [0, 0, false];
        const dx = pp.x - actor.p.x, dz = pp.z - actor.p.z, d = Math.hypot(dx, dz);
        if (d < 16) {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - actor.yaw;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          actor.yaw += diff * Math.min(1, dt * 5);
          if (d < 11 && !actor.warned) {
            actor.warned = true;
            a.stageLine?.({ speaker: `${enc.title} · ${enc.name}`, text: enc.line, duration: 4.5 });
          }
        }
        return [0, 0, false];
      }
    };
    a.pushNpc?.(foeRec);
    encounters.push({ enc, foeRec });

    a.on(
      `openworld:encounter:${enc.id}`,
      new THREE.Vector3(enc.x, ey + 1.4, enc.z),
      5.5,
      () => foeRec.defeated ? null : `拔刀相助 · 击退${enc.name}`,
      () => {
        const combat = a.combat;
        if (!combat || combat.active || foeRec.defeated) return;
        combat.start({
          foe: foeRec,
          foeName: `${enc.role} · ${enc.name}`,
          foeSub: enc.title,
          sequence: enc.stance,
          onFinish(res) {
            if (res?.outcome === 'subdued' || res?.outcome === 'negotiated') {
              foeRec.defeated = true;
              a.ledger?.earn?.(`江湖行侠 · ${enc.name}`, enc.reward, enc.reward);
              reputation?.recordHeroicDeed?.(`击退「${enc.title}」${enc.name}，获赏四方钱 ${enc.reward}`);
            } else {
              a.stageLine?.({ speaker: enc.name, text: '哈哈，下次路过还在这儿候着你！', duration: 3.6 });
            }
          }
        });
      }
    );
  }

  // --- 3. High-Altitude Flocks of White Mountain Cranes (3 flocks across the continent) ---
  const flocks = [];
  const wingGeo = new THREE.PlaneGeometry(1.75, 0.56).translate(0.85, 0, 0).rotateX(-Math.PI / 2);
  const bodyGeo = new THREE.SphereGeometry(0.22, 6, 5);
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ee, roughness: 0.75, side: THREE.DoubleSide });
  const flockCenters = [
    { cx: -20, cz: 150, r: 165, alt: 46, speed: 0.055, count: 6 },
    { cx: 140, cz: -380, r: 190, alt: 92, speed: 0.048, count: 6 },
    { cx: -390, cz: -180, r: 210, alt: 112, speed: 0.042, count: 5 }
  ];
  for (let f = 0; f < flockCenters.length; f++) {
    const fc = flockCenters[f];
    const birds = [];
    for (let i = 0; i < fc.count; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, craneMat);
      body.scale.set(0.7, 0.7, 3.2);
      g.add(body);
      const l = new THREE.Group(), r = new THREE.Group();
      l.add(new THREE.Mesh(wingGeo, craneMat));
      r.add(new THREE.Mesh(wingGeo, craneMat));
      r.scale.x = -1;
      g.add(l, r);
      g.scale.setScalar(1.9);
      lifeRoot.add(g);
      const rank = Math.ceil(i / 2);
      birds.push({ g, l, r, lat: (i % 2 ? 1 : -1) * rank * 5.2, back: rank * 4.5, phase: i * 0.85 + f * 2.1 });
    }
    flocks.push({ ...fc, birds });
  }

  // --- 4. Personal Summonable Steed (Horse Mount with Gallop & Slope Physics) ---
  const mountGroup = new THREE.Group();
  mountGroup.name = 'openworld-player-steed';
  mountGroup.visible = false;
  lifeRoot.add(mountGroup);
  let mountRig = null;
  let mountLoaded = false;

  function ensureMountModel() {
    if (mountLoaded) return;
    mountLoaded = true;
    loadRoadAsset(THREE, 'riding').then(model => {
      if (!model || !mountGroup.parent) return;
      mountGroup.add(model);
      mountRig = attachHorseAndWheelRig(THREE, model);
    });
  }

  let clock = 0;

  function tick(dt, playerState = null) {
    const step = clamp(Number(dt) || 0.016, 0.001, 0.06);
    clock += step;

    // Advance continental boats & road caravans (with live systemic obstacle avoidance!)
    const playerPos = a.visitor?.()?.pos || null;
    let yieldingCaravans = 0;
    for (const m of movers) {
      let speedMul = 1;
      if (m.kind === 'caravan' && playerPos) {
        m.calloutCd = Math.max(0, (m.calloutCd || 0) - step);
        const yld = checkTrafficYield({
          vehiclePos: m.holder.position,
          vehicleYaw: m.holder.rotation.y,
          obstaclePos: playerPos
        });
        m.speedScale += (yld.factor - m.speedScale) * Math.min(1, step * 6.5);
        speedMul = m.speedScale;
        if (yld.yielding) {
          yieldingCaravans++;
          if (m.calloutCd <= 0) {
            m.calloutCd = 16;
            a.stageLine?.({ speaker: '驿车车夫', text: '吁——前面客官留步，请借过一让！', duration: 3.2 });
          }
        }
      }
      const dist = m.route.speed * speedMul * step;
      m.u = (m.u + dist / m.len) % 1;
      const sample = sampleClosedLoop(m.route.points, m.u);
      if (m.kind === 'boat') {
        const bob = Math.sin(clock * 1.9 + m.bobPhase) * 0.09;
        const roll = Math.sin(clock * 1.4 + m.bobPhase) * 0.035;
        m.holder.position.set(sample.x, waterY + 0.14 + bob, sample.z);
        m.holder.rotation.set(0, sample.yaw, roll);
      } else {
        const fy = floorAt(sample.x, sample.z, 180);
        if (Number.isFinite(fy) && fy > waterY + 0.8) {
          m.y = m.y === 0 ? fy : m.y + (fy - m.y) * Math.min(1, step * 8);
        }
        m.holder.position.set(sample.x, m.y, sample.z);
        m.holder.rotation.set(0, sample.yaw, 0);
      }
      m.rig?.(dist);
    }

    // Advance soaring mountain crane flocks
    for (const fl of flocks) {
      const a0 = clock * fl.speed + fl.cx * 0.01;
      const cx = fl.cx + Math.sin(a0) * fl.r;
      const cz = fl.cz + Math.cos(a0) * fl.r;
      const yaw = Math.atan2(Math.cos(a0), -Math.sin(a0));
      const sy = Math.sin(yaw), cy = Math.cos(yaw);
      for (const b of fl.birds) {
        b.g.position.set(
          cx + cy * b.lat - sy * b.back,
          fl.alt + Math.sin(clock * 0.7 + b.phase) * 2.2,
          cz - sy * b.lat - cy * b.back
        );
        b.g.rotation.y = yaw;
        const flap = Math.sin(clock * 3.1 + b.phase) * 0.52;
        b.l.rotation.z = flap;
        b.r.rotation.z = -flap;
      }
    }

    // Sync personal summonable horse when mounted in openworld
    if (playerState?.mounted) {
      ensureMountModel();
      mountGroup.visible = true;
      mountGroup.position.set(playerState.x, playerState.y, playerState.z);
      mountGroup.rotation.set(playerState.slopePitch || 0, playerState.yaw, playerState.bankRoll || 0);
      mountRig?.(playerState.travelDist || 0);
    } else {
      mountGroup.visible = false;
    }
  }

  return {
    tick,
    ensureMountModel,
    triggerCrowdReaction,
    encounters,
    snapshot() {
      return {
        residents: residents.length,
        crowdStrollers: crowdActors.length,
        sparringMasters: residents.filter(r => r.spec.spar).length,
        encounters: encounters.length,
        boats: movers.filter(m => m.kind === 'boat').length,
        caravans: movers.filter(m => m.kind === 'caravan').length,
        craneFlocks: flocks.length,
        mountVisible: mountGroup.visible
      };
    }
  };
}
