// Living Open-World Ecosystem:
// - 22+ settlement residents & patrolling sect disciples with proximity ambient subtitles
// - Live continental traffic: animated horse-drawn carriages & river cargo boats/sampans
// - Soaring flocks of white cranes across mountain ranges & river valleys
// - Open-world sparring masters right on the 1:1 terrain (triggers WORLD.combat directly)
// - Summonable personal steed (H key) using real models/road/riding.glb with gallop physics

import {enhanceRoadPropModel} from './character-polish.js';
import {upgradeNpcCharacter} from './character-craft.js';
import {checkTrafficYield, ROADSIDE_ENCOUNTERS} from './openworld-ai.js';
import {SECT_GOVERNANCE} from './openworld-quests.js';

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

export const SECT_ENFORCERS = Object.freeze([
  { region: 'town',    role: '巡街义勇',     name: '赵巡检', robe: 3, hat: true,  enforcer: true, line: '三四镇市井由镇守司维稳，少侠切莫惊扰街坊。', stance: ['sweep', 'overhead', 'feint'] },
  { region: 'temple',  role: '戒律院武僧',   name: '慧严',   robe: 0, bald: true, enforcer: true, line: '阿弥陀佛，少林戒律院值守山门，违戒妄动者须受惩戒。', stance: ['overhead', 'sweep', 'feint'] },
  { region: 'wudang',  role: '巡山执法道长', name: '明玄',   robe: 2, dao: true,  enforcer: true, line: '武当紫霄宫监院值守仙山，凡行侠仗义者皆为上宾。', stance: ['feint', 'sweep', 'overhead'] },
  { region: 'huashan', role: '华山护崖剑客', name: '陆剑尘', robe: 5, bun: true,  enforcer: true, line: '华山剑阁执事堂巡崖值守，山道险峻请循规而行。', stance: ['feint', 'overhead', 'sweep'] },
  { region: 'emei',    role: '峨眉巡山女侠', name: '清韵',   robe: 7, long: true, enforcer: true, line: '峨眉戒律堂护山巡查，莫在云崖惊扰香客。', stance: ['sweep', 'feint', 'overhead'] },
  { region: 'kunlun',  role: '昆仑守雪护法', name: '寒岳',   robe: 4, hat: true,  enforcer: true, line: '昆仑雪顶护法坛值守界碑，来者请报明来意。', stance: ['overhead', 'feint', 'sweep'] }
]);

export function buildOpenWorldLife({
  THREE,
  root,
  a,
  settlementSpawns,
  floorAt,
  waterY = -3.5,
  reputation = null,
  quests = null
}) {
  const lifeRoot = new THREE.Group();
  lifeRoot.name = 'openworld-living-ecosystem';
  root.add(lifeRoot);

  // Registry of all live fighters (sparring masters, bandits, sect enforcers) for instant F-key real-time action combat!
  const fighters = [];
  const targetLookup = new Map();

  function attachFighterHud(actor) {
    if (actor.hpBar) return;
    const grp = new THREE.Group();
    grp.position.set(0, 2.25, 0);
    grp.visible = false;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.11),
      new THREE.MeshBasicMaterial({ color: 0x161210, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.068),
      new THREE.MeshBasicMaterial({ color: actor.isEnforcer ? 0xe8a838 : 0xe44434, side: THREE.DoubleSide })
    );
    fill.position.z = 0.008;
    grp.add(bg, fill);
    actor.f.g.add(grp);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: 0xff3c28, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    actor.f.g.add(ring);

    actor.hpBar = grp;
    actor.hpFill = fill;
    actor.telegraphRing = ring;
  }

  function stepRealtimeDuel(actor, dt, pp, pvel) {
    const dObj = actor.duel;
    if (!dObj || !dObj.active) return null;
    if (!pp) return [0, 0, false];

    const dx = pp.x - actor.p.x, dz = pp.z - actor.p.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    // Disengage if player flees far away (> 36m for masters, > 65m for enforcers)
    const maxChase = actor.isEnforcer ? 65 : 36;
    if (dist > maxChase) {
      dObj.active = false;
      dObj.telegraph = 0;
      if (actor.hpBar) actor.hpBar.visible = false;
      if (actor.telegraphRing) actor.telegraphRing.material.opacity = 0;
      if (actor.isEnforcer && reputation?.snapshot?.().heat > 0) {
        reputation.clearHeat('你已甩脱门派执法巡查，风声暂歇。');
      }
      return [0, 0, false];
    }

    // Face player continuously during live combat!
    const wantYaw = Math.atan2(dx, dz);
    let diff = wantYaw - actor.yaw;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    actor.yaw += diff * Math.min(1, dt * 8.5);

    // Sync floating HP bar facing player
    if (actor.hpBar) {
      actor.hpBar.visible = true;
      const pct = clamp(dObj.hp / dObj.maxHp, 0.01, 1);
      actor.hpFill.scale.x = pct;
      actor.hpFill.position.x = -(1 - pct) * 0.43;
      actor.hpBar.rotation.y = Math.atan2(pp.x - actor.p.x, pp.z - actor.p.z) - actor.yaw;
    }

    // Hitstun recovery knockback
    if (dObj.hitStun > 0) {
      dObj.hitStun = Math.max(0, dObj.hitStun - dt);
      const kx = actor.p.x + dObj.kbX * dt;
      const kz = actor.p.z + dObj.kbZ * dt;
      const ky = floorAt(kx, kz, actor.p.y + 3);
      if (Number.isFinite(ky) && ky > waterY + 0.5 && Math.abs(ky - actor.p.y) < 1.8) {
        actor.p.set(kx, actor.p.y + (ky - actor.p.y) * 0.4, kz);
      }
      dObj.kbX *= Math.max(0, 1 - dt * 8);
      dObj.kbZ *= Math.max(0, 1 - dt * 8);
      if (actor.telegraphRing) actor.telegraphRing.material.opacity = 0;
      return [0, -0.35, false];
    }

    // Telegraphing an active counter-attack lunge!
    if (dObj.telegraph > 0) {
      dObj.telegraph -= dt;
      const pulse = 0.55 + 0.4 * Math.sin(clock * 26);
      if (actor.telegraphRing) actor.telegraphRing.material.opacity = pulse;
      // Raise weapon arm visibly during crimson wind-up!
      if (actor.f.armR) actor.f.armR.rotation.x = -2.2;
      if (dObj.telegraph <= 0) {
        if (actor.telegraphRing) actor.telegraphRing.material.opacity = 0;
        dObj.cooldown = 1.65 + Math.random() * 0.7;
        dObj.lungeT = 0.24;
        // Lunge strike check!
        const pSpd = pvel ? Math.hypot(pvel.x, pvel.z) : 0;
        if (dist < 2.85 && pSpd < 11.5) {
          a.sound?.('hit');
          if (pvel) {
            pvel.x += (dx / dist) * 6.5;
            pvel.z += (dz / dist) * 6.5;
          }
          a.stageLine?.({
            speaker: actor.displayName,
            text: actor.isEnforcer ? '着招！还不束手听训！' : '看招！少侠下盘露了破绽（按 Q 瞬步闪避或趁红圈按 F 破招）！',
            duration: 2.6
          });
        } else {
          a.sound?.('whoosh');
          a.stageLine?.({ speaker: actor.displayName, text: '好俊的闪步！竟然避开了这一记重击！', duration: 2.2 });
        }
      }
      return [0, 0.14, false];
    }

    if (dObj.lungeT > 0) {
      dObj.lungeT = Math.max(0, dObj.lungeT - dt);
      if (actor.f.armR) actor.f.armR.rotation.x = -0.35;
      return [0, 0.25, false];
    }

    dObj.cooldown = Math.max(0, dObj.cooldown - dt);

    // Pursue if > 2.4m, circle & strafe at melee range, then telegraph strike!
    let moveX = 0, moveZ = 0, moving = false;
    if (dist > 2.45) {
      const spd = actor.isEnforcer ? 4.2 : 3.4;
      moveX = (dx / dist) * spd * dt;
      moveZ = (dz / dist) * spd * dt;
      moving = true;
    } else if (dObj.cooldown > 0) {
      // Tactical martial footwork circling around player
      const strafeDir = Math.sin(clock * 0.9 + actor.t) >= 0 ? 1 : -1;
      moveX = (-dz / dist) * strafeDir * 1.45 * dt;
      moveZ = (dx / dist) * strafeDir * 1.45 * dt;
      moving = true;
    } else {
      // Begin telegraphed melee strike!
      dObj.telegraph = 0.68;
      a.sound?.('whoosh');
    }

    if (moving) {
      const nx = actor.p.x + moveX, nz = actor.p.z + moveZ;
      const ny = floorAt(nx, nz, actor.p.y + 3.5);
      if (Number.isFinite(ny) && ny > waterY + 0.5 && Math.abs(ny - actor.p.y) < 2.2) {
        actor.p.set(nx, actor.p.y + (ny - actor.p.y) * Math.min(1, dt * 8), nz);
      }
    }
    return [0, 0.08, moving];
  }

  function settleFighterVictory(actor, viaRealtime = true) {
    if (actor.duel) {
      actor.duel.active = false;
      actor.duel.telegraph = 0;
    }
    if (actor.hpBar) actor.hpBar.visible = false;
    if (actor.telegraphRing) actor.telegraphRing.material.opacity = 0;
    // Combat resolution is not a social greeting.  The previous code reused
    // greetT here, which drove the generic NPC palms-together pose immediately
    // after the foe's HP reached zero.  Clear every greeting/ritual pose so a
    // defeated fighter visibly returns to a guarded recovery stance instead.
    actor.greetT = 0;
    actor.gy = actor.yaw;
    actor.combatResolution = viaRealtime ? 'subdued' : 'negotiated';
    if (actor.f) {
      actor.f.palms = 0;
      actor.f.bow = 0;
      actor.f.swing = 0;
    }

    if (actor.isBandit && !actor.defeated) {
      actor.defeated = true;
      a.ledger?.earn?.(`江湖行侠 · ${actor.spec.name}`, actor.spec.reward || 20, actor.spec.reward || 20);
      reputation?.recordHeroicDeed?.(`实战击退「${actor.spec.title || '拦路山匪'}」${actor.spec.name}，获赏四方钱 ${actor.spec.reward || 20}`);
    } else if (actor.isEnforcer) {
      // A law-enforcement defeat is a surrender/recovery state.  Keep the
      // patrol present, but prevent heat-driven re-engagement every frame.
      actor.surrendered = true;
      a.stageLine?.({ speaker: actor.displayName, text: '少侠武艺高强，但切记不可在门派辖境伤及无辜！', duration: 3.8 });
    } else {
      a.stageLine?.({
        speaker: actor.displayName,
        text: `${actor.spec.name}收招抱拳：「少侠好剑法！此番实战切磋痛快至极！」`,
        duration: 4.2
      });
      if (!actor.sparRewarded) {
        actor.sparRewarded = true;
        reputation?.recordHeroicDeed?.(`与${actor.displayName}切磋胜出`);
      }
    }

    // Advance & complete any matching playable Open-World Sect Commission!
    if (actor.targetKey && quests) {
      const done = quests.recordTargetDefeated(actor.targetKey);
      if (done) {
        a.ledger?.earn?.(`门派江湖令 · ${done.title}`, done.rewardCoins, done.rewardCoins);
        a.sound?.('bell');
        a.stageLine?.({
          speaker: `${done.org} · 委托完成`,
          text: `「${done.title}」已达成！获赏四方钱 ${done.rewardCoins} 并颁赐【${done.token}】！`,
          duration: 5.0
        });
      }
    }
  }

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

    const promptPos = new THREE.Vector3(rx, ry + 1.4, rz);
    const targetKey = spec.spar ? `spar:${spec.region}` : `talk:${spec.region}`;

    const npcRec = {
      f: fig,
      p: new THREE.Vector3(rx, ry, rz),
      home: new THREE.Vector3(rx, ry, rz),
      promptPos,
      spec,
      displayName: `${spec.role} · ${spec.name}`,
      targetKey,
      canDuel: Boolean(spec.spar),
      duel: { active: false, hp: 100, maxHp: 100, cooldown: 0.8, telegraph: 0, lungeT: 0, hitStun: 0, kbX: 0, kbZ: 0 },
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
        actor.promptPos.set(actor.p.x, actor.p.y + 1.4, actor.p.z);
        const visitor = a.visitor?.();
        const pp = visitor?.pos;
        const pvel = visitor?.vel;
        if (!pp) return [0, 0, false];

        // Live real-time sword duel AI overrides patrol whenever engaged!
        if (actor.duel?.active) {
          return stepRealtimeDuel(actor, dt, pp, pvel);
        }

        const dx = pp.x - actor.p.x, dz = pp.z - actor.p.z;
        const d = Math.hypot(dx, dz);
        actor.spokeCooldown = Math.max(0, actor.spokeCooldown - dt);
        if (d < 8.5) {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - actor.yaw;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          actor.yaw += diff * Math.min(1, dt * 4.2);
          if (d < 6.4 && actor.spokeCooldown <= 0 && (actor.t - lastWhisperAt > 7.5)) {
            actor.spokeCooldown = 28;
            lastWhisperAt = actor.t;
            a.stageLine?.({ speaker: actor.displayName, text: spec.line, duration: 4.0 });
          }
          return [d < 4.5 ? 0.45 : 0, 0, false];
        }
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
    targetLookup.set(targetKey, npcRec);
    if (spec.spar) {
      attachFighterHud(npcRec);
      fighters.push(npcRec);
    }

    if (spec.spar) {
      a.on(
        `openworld:spar:${spec.region}`,
        promptPos,
        5.2,
        () => `与${spec.name}切磋武艺（亦可直接按 F 实战交手）`,
        () => {
          const combat = a.combat;
          if (combat && !combat.active) {
            npcRec.duel.active = false;
            if (npcRec.hpBar) npcRec.hpBar.visible = false;
            combat.start({
              foeNpc: npcRec,
              foeName: npcRec.displayName,
              arenaId: spec.region,
              sequence: spec.stance || ['overhead', 'sweep', 'feint'],
              onDone(res) {
                if (res?.outcome === 'subdued' || res?.outcome === 'negotiated') {
                  settleFighterVictory(npcRec, false);
                } else {
                  a.stageLine?.({ speaker: npcRec.displayName, text: `${spec.name}拱手一笑：「山高水长，日后随时再来切磋。」`, duration: 4.2 });
                }
              }
            });
          } else {
            a.stageLine?.({ speaker: npcRec.displayName, text: spec.line, duration: 4.0 });
          }
        }
      );
    } else {
      a.on(
        `openworld:talk:${spec.region}`,
        promptPos,
        4.6,
        () => `与${spec.name}议事问讯`,
        () => {
          npcRec.greetT = 2.0;
          const pp = a.visitor?.()?.pos;
          if (pp) npcRec.gy = Math.atan2(pp.x - npcRec.p.x, pp.z - npcRec.p.z);
          const gov = SECT_GOVERNANCE[spec.region];
          const activeQ = quests?.currentCommission?.();
          const text = activeQ
            ? `${spec.line}（当前江湖令：${activeQ.title} — ${activeQ.hint}）`
            : (gov ? `${spec.line}（${gov.org}：${gov.motto}）` : spec.line);
          a.stageLine?.({ speaker: npcRec.displayName, text, duration: 5.0 });
        }
      );
    }
  }

  // --- 1a. Great Sect Law-Enforcement Patrols (各大门派巡街/巡山执法弟子 — Actively Maintain Order!) ---
  const enforcers = [];
  for (let ei = 0; ei < SECT_ENFORCERS.length; ei++) {
    const esp = SECT_ENFORCERS[ei];
    const sp = settlementSpawns?.[esp.region];
    if (!sp) continue;
    const [sx, sy, sz] = sp;
    const ex = sx + 8.5, ez = sz + 4.5;
    const ey = floorAt(ex, ez, sy + 5);
    const startY = Number.isFinite(ey) ? ey : sy;

    const fig = a.figure({
      robe: esp.robe,
      hat: !!esp.hat,
      bald: !!esp.bald,
      dao: !!esp.dao,
      bun: !!esp.bun,
      long: !!esp.long,
      role: esp.role
    });
    upgradeNpcCharacter(THREE, fig, esp);
    a.tag(fig, `${esp.role} · ${esp.name}`);
    fig.g.position.set(ex, startY, ez);
    lifeRoot.add(fig.g);

    const promptPos = new THREE.Vector3(ex, startY + 1.4, ez);
    const enfRec = {
      f: fig,
      p: new THREE.Vector3(ex, startY, ez),
      home: new THREE.Vector3(ex, startY, ez),
      promptPos,
      spec: esp,
      displayName: `${esp.role} · ${esp.name}`,
      isEnforcer: true,
      canDuel: true,
      duel: { active: false, hp: 120, maxHp: 120, cooldown: 0.7, telegraph: 0, lungeT: 0, hitStun: 0, kbX: 0, kbZ: 0 },
      ci: -1, tx: -1, fixed: true, t: ei * 2.3, dur: Infinity, yaw: 0, y0: 0,
      gd: 0, greetT: 0, gy: 0, warnCd: 0,
      surrendered: false,
      upd(actor, dt) {
        actor.promptPos.set(actor.p.x, actor.p.y + 1.4, actor.p.z);
        const visitor = a.visitor?.();
        const pp = visitor?.pos;
        const pvel = visitor?.vel;
        if (!pp) return [0, 0, false];

        const heat = reputation?.snapshot?.().heat || 0;
        const dist = Math.hypot(pp.x - actor.p.x, pp.z - actor.p.z);

        // Automatically pursue & engage wanted players who disturbed public order in this sect's jurisdiction!
        if (actor.surrendered) {
          actor.duel.active = false;
          if (actor.hpBar) actor.hpBar.visible = false;
          if (actor.telegraphRing) actor.telegraphRing.material.opacity = 0;
        } else if (heat > 0 && dist < 48 && !actor.duel.active) {
          actor.duel.active = true;
          actor.duel.hp = actor.duel.maxHp;
          actor.warnCd = 12;
          const gov = SECT_GOVERNANCE[esp.region] || SECT_GOVERNANCE.town;
          a.stageLine?.({
            speaker: `${gov.org} · ${esp.name}`,
            text: `站住！你已触犯「${gov.org}」戒律，速速止步受查（可走近按 E 认罚消案，或与执法弟子交锋）！`,
            duration: 4.5
          });
        } else if (heat === 0 && actor.duel.active && !actor.duel.provoked) {
          actor.duel.active = false;
          if (actor.hpBar) actor.hpBar.visible = false;
          if (actor.telegraphRing) actor.telegraphRing.material.opacity = 0;
        }

        if (actor.duel.active) {
          return stepRealtimeDuel(actor, dt, pp, pvel);
        }

        // Calm authoritative patrol loop around the settlement gate & main street
        const ang = actor.t * 0.34 + ei * 1.4;
        const px = actor.home.x + Math.cos(ang) * 7.5;
        const pz = actor.home.z + Math.sin(ang) * 5.5;
        const py = floorAt(px, pz, actor.home.y + 4);
        if (Number.isFinite(py) && Math.abs(py - actor.home.y) < 2.6) {
          const mx = px - actor.p.x, mz = pz - actor.p.z;
          const md = Math.hypot(mx, mz);
          if (md > 0.05) {
            const step = Math.min(md, 1.35 * dt);
            actor.p.x += (mx / md) * step;
            actor.p.z += (mz / md) * step;
            actor.p.y += (py - actor.p.y) * Math.min(1, dt * 7);
            const wy = Math.atan2(mx, mz);
            let dYaw = wy - actor.yaw;
            while (dYaw > Math.PI) dYaw -= TAU;
            while (dYaw < -Math.PI) dYaw += TAU;
            actor.yaw += dYaw * Math.min(1, dt * 4);
            return [0, 0, true];
          }
        }
        return [0, 0, false];
      }
    };
    attachFighterHud(enfRec);
    a.pushNpc?.(enfRec);
    enforcers.push(enfRec);
    fighters.push(enfRec);

    a.on(
      `openworld:enforcer:${esp.region}`,
      promptPos,
      5.0,
      () => (reputation?.snapshot?.().heat || 0) > 0
        ? `向${esp.name}认罚消案（恢复门派秩序）`
        : `向${esp.role} · ${esp.name}问询辖境秩序`,
      () => {
        const heat = reputation?.snapshot?.().heat || 0;
        if (heat > 0) {
          enfRec.duel.active = false;
          enfRec.duel.provoked = false;
          if (enfRec.hpBar) enfRec.hpBar.visible = false;
          reputation?.clearHeat?.(`你向「${esp.role} · ${esp.name}」拱手认错并赔付茶箱钱，门派戒律通缉已撤销。`);
        } else {
          const gov = SECT_GOVERNANCE[esp.region] || SECT_GOVERNANCE.town;
          a.stageLine?.({
            speaker: `${gov.org} · ${esp.name}`,
            text: `${esp.line}（当前秩序：${gov.motto}）`,
            duration: 4.5
          });
        }
      }
    );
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
    upgradeNpcCharacter(THREE, fig, { ...enc, bandit: true });
    a.tag(fig, `${enc.role} · ${enc.name}`);
    fig.g.position.set(enc.x, ey, enc.z);
    lifeRoot.add(fig.g);

    const promptPos = new THREE.Vector3(enc.x, ey + 1.4, enc.z);
    const targetKey = `encounter:${enc.id}`;
    const foeRec = {
      f: fig,
      p: new THREE.Vector3(enc.x, ey, enc.z),
      home: new THREE.Vector3(enc.x, ey, enc.z),
      promptPos,
      spec: enc,
      displayName: `${enc.role} · ${enc.name}`,
      targetKey,
      isBandit: true,
      canDuel: true,
      duel: { active: false, hp: 100, maxHp: 100, cooldown: 0.65, telegraph: 0, lungeT: 0, hitStun: 0, kbX: 0, kbZ: 0 },
      ci: -1, tx: -1, fixed: true, t: ei * 2.1, dur: Infinity, yaw: 0, y0: 0,
      gd: 0, greetT: 0, gy: 0, defeated: false, warned: false,
      upd(actor, dt) {
        actor.promptPos.set(actor.p.x, actor.p.y + 1.4, actor.p.z);
        const visitor = a.visitor?.();
        const pp = visitor?.pos;
        const pvel = visitor?.vel;
        if (!pp || actor.defeated) return [0, 0, false];
        if (actor.duel.active) return stepRealtimeDuel(actor, dt, pp, pvel);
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
    attachFighterHud(foeRec);
    a.pushNpc?.(foeRec);
    fighters.push(foeRec);
    targetLookup.set(targetKey, foeRec);
    encounters.push({ enc, foeRec });

    a.on(
      `openworld:encounter:${enc.id}`,
      promptPos,
      5.8,
      () => foeRec.defeated ? null : `拔刀相助 · 击退${enc.name}（或按 F 直接交锋）`,
      () => {
        const combat = a.combat;
        if (!combat || combat.active || foeRec.defeated) return;
        foeRec.duel.active = false;
        if (foeRec.hpBar) foeRec.hpBar.visible = false;
        combat.start({
          foeNpc: foeRec,
          foeName: foeRec.displayName,
          arenaId: 'openworld',
          sequence: enc.stance,
          onDone(res) {
            if (res?.outcome === 'subdued' || res?.outcome === 'negotiated') {
              settleFighterVictory(foeRec, false);
            } else {
              a.stageLine?.({ speaker: enc.name, text: '哈哈，下次路过还在这儿候着你！', duration: 3.6 });
            }
          }
        });
      }
    );
  }

  // Real-time F-key sword-qi slash hit detection against sparring masters, bandits, sect enforcers & civilians!
  function handlePlayerSlash(origin, forward, combo = 0) {
    if (!origin) return { hits: 0, defeated: 0, crime: false };
    let hits = 0, defeated = 0;
    const fx = forward ? forward.x : 0, fz = forward ? forward.z : 1;

    for (const actor of fighters) {
      if (actor.defeated || actor.surrendered) continue;
      const dx = actor.p.x - origin.x, dz = actor.p.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 5.4) continue;
      const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
      if (dot < -0.15 && dist > 2.2) continue;

      hits++;
      const dObj = actor.duel;
      if (!dObj.active) {
        dObj.active = true;
        dObj.hp = dObj.maxHp;
        dObj.cooldown = 0.75;
        if (actor.isEnforcer) dObj.provoked = true;
        a.stageLine?.({
          speaker: actor.displayName,
          text: actor.isEnforcer
            ? '大胆！敢向门派执法弟子挥剑，接招！'
            : actor.isBandit
              ? '找死！看爷爷的大刀！'
              : '好剑气！既已出剑，便与你实战过上几招（按 F 破招，Q 瞬步闪避）！',
          duration: 3.4
        });
      }

      // Bonus parry-clash damage when hitting an enemy mid-telegraph!
      const isCounter = dObj.telegraph > 0;
      const dmg = (isCounter ? 44 : 28) + (combo === 2 ? 10 : 0);
      dObj.hp = Math.max(0, dObj.hp - dmg);
      dObj.telegraph = 0;
      dObj.hitStun = isCounter ? 0.55 : 0.30;
      const invD = dist > 0.01 ? 1 / dist : 1;
      dObj.kbX = dx * invD * (isCounter ? 7.5 : 4.2);
      dObj.kbZ = dz * invD * (isCounter ? 7.5 : 4.2);
      a.sound?.(isCounter ? 'parry' : 'clash');

      if (isCounter && dObj.hp > 0) {
        a.stageLine?.({ speaker: '破招反击！', text: `趁红圈起手打断${actor.spec.name}攻势，造成重创！`, duration: 2.2 });
      }
      if (dObj.hp <= 0) {
        defeated++;
        settleFighterVictory(actor, true);
      }
    }

    // Check if player slashed peaceful unarmed townsfolk -> triggers Sect Law Enforcement!
    let crime = false;
    if (hits === 0) {
      for (const civ of crowdActors) {
        const d = Math.hypot(civ.p.x - origin.x, civ.p.z - origin.z);
        if (d < 3.6) {
          crime = true;
          const gov = SECT_GOVERNANCE.town;
          reputation?.recordCrime?.('街市', gov.org);
          break;
        }
      }
    }

    triggerCrowdReaction(origin, 'slash');
    return { hits, defeated, crime };
  }

  function getObjectiveTargetPos(targetKey) {
    const rec = targetLookup.get(targetKey);
    if (rec && !rec.defeated) return rec.p;
    return null;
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
  const ENTITY_CULL_DISTANCE = 155;
  const ENTITY_CULL_DISTANCE_SQ = ENTITY_CULL_DISTANCE * ENTITY_CULL_DISTANCE;

  function updateEntityVisibility(entity, playerPos) {
    if (!playerPos || !entity) return;
    const holder = entity.f?.g || entity.holder || entity.g;
    const position = entity.p || holder?.position;
    if (!holder || !position) return;
    const dx = position.x - playerPos.x;
    const dz = position.z - playerPos.z;
    holder.visible = dx * dx + dz * dz <= ENTITY_CULL_DISTANCE_SQ;
  }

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
      updateEntityVisibility(m, playerPos);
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
        updateEntityVisibility(b, playerPos);
      }
    }

    // Keep distant actors in the lightweight simulation so schedules,
    // combat state and route positions remain authoritative while skipping
    // their expensive articulated draw calls.
    if (playerPos) {
      for (const actor of residents) updateEntityVisibility(actor, playerPos);
      for (const actor of enforcers) updateEntityVisibility(actor, playerPos);
      for (const actor of crowdActors) updateEntityVisibility(actor, playerPos);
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
    handlePlayerSlash,
    getObjectiveTargetPos,
    encounters,
    fighters,
    snapshot() {
      return {
        residents: residents.length,
        enforcers: enforcers.length,
        crowdStrollers: crowdActors.length,
        sparringMasters: residents.filter(r => r.spec.spar).length,
        activeDuels: fighters.filter(f => f.duel?.active).length,
        fighterStates: fighters.map(f => ({
          name: f.displayName,
          defeated: Boolean(f.defeated),
          surrendered: Boolean(f.surrendered),
          resolution: f.combatResolution || '',
          active: Boolean(f.duel?.active),
          hp: Number(f.duel?.hp ?? 0),
          palms: Number(f.f?.palms ?? 0)
        })),
        encounters: encounters.length,
        boats: movers.filter(m => m.kind === 'boat').length,
        caravans: movers.filter(m => m.kind === 'caravan').length,
        craneFlocks: flocks.length,
        mountVisible: mountGroup.visible
      };
    }
  };
}
