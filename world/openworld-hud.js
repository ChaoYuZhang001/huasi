// Sleek GTA-style Circular Open-World Radar Minimap & Chivalry/Heat HUD:
// - Live rotating compass radar showing river channel, eastern sea coastline, golden post roads,
//   all 20 settlements (lit gold once discovered), moving caravans, bandit ambush beacons, and player FOV cone
// - Displays live Chivalry / Wanted Heat stars cleanly around the bezel rim
// - Zero-dependency 2D Canvas rendering, auto-hidden outside openworld or during HUD hide (H)

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Pure coordinate projection (world delta -> rotating radar canvas offset) exported for Node tests
export function projectRadarPoint(wx, wz, px, pz, yaw, range = 340, radius = 58) {
  const dx = wx - px;
  const dz = wz - pz;
  // Rotate so player's look direction (-sin(yaw), -cos(yaw)) always points UP (-y on canvas)
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const rx = dx * c - dz * s;
  const ry = dx * s + dz * c;
  const dist = Math.hypot(rx, ry);
  const clamped = dist > range;
  const scale = clamped ? (radius / dist) : (radius / range);
  return {
    x: rx * scale,
    y: ry * scale,
    clamped,
    dist
  };
}

const RIVER_POLY = [
  [-620, 225], [-420, 212], [-260, 210], [-140, 205], [-30, 212],
  [65, 224], [190, 232], [330, 240], [490, 250], [640, 265], [780, 295], [960, 380]
];

const ROAD_POLYS = [
  [[-680, 145], [-420, 148], [-180, 156], [-62, 174], [38, 140], [168, 128], [340, 136], [540, 148], [760, 260]],
  [[-62, 174], [-40, 90], [-10, 15], [15, -90], [28, -210]],
  [[-360, 148], [-440, 40], [-560, -140], [-690, -260]]
];

export function createOpenWorldRadar({ places = [], anchorOf = null } = {}) {
  if (typeof document === 'undefined') {
    return { setVisible() {}, update() {}, dispose() {} };
  }

  const wrap = document.createElement('aside');
  wrap.id = 'owRadarWrap';
  wrap.setAttribute('aria-label', '山河罗盘小地图');
  wrap.hidden = true;
  wrap.style.cssText = [
    'position:fixed', 'left:18px', 'bottom:20px', 'z-index:12',
    'display:flex', 'flex-direction:column', 'align-items:flex-start',
    'gap:6px', 'pointer-events:none', 'user-select:none',
    'transition:opacity .35s ease'
  ].join(';');

  const dial = document.createElement('div');
  dial.style.cssText = [
    'position:relative', 'width:134px', 'height:134px', 'border-radius:50%',
    'border:1.5px solid rgba(232,196,90,.68)',
    'box-shadow:0 8px 26px rgba(0,0,0,.58), inset 0 0 18px rgba(0,0,0,.65)',
    'background:rgba(12,18,22,.82)', 'backdrop-filter:blur(6px)', 'overflow:hidden'
  ].join(';');

  const canvas = document.createElement('canvas');
  canvas.width = 268;
  canvas.height = 268;
  canvas.style.cssText = 'width:134px;height:134px;display:block;';
  dial.appendChild(canvas);

  const meta = document.createElement('div');
  meta.id = 'owRadarMeta';
  meta.style.cssText = [
    'font-size:11px', 'letter-spacing:1.4px', 'color:#f0dfae',
    'background:rgba(10,14,18,.74)', 'border:1px solid rgba(232,196,90,.36)',
    'border-radius:999px', 'padding:3px 10px', 'white-space:nowrap',
    'text-shadow:0 1px 4px #000'
  ].join(';');
  meta.textContent = '初入江湖 · F 剑气 · Q 瞬步';

  wrap.appendChild(dial);
  wrap.appendChild(meta);
  document.body.appendChild(wrap);

  const ctx = canvas.getContext('2d');
  const settlementDots = [];
  for (const p of places) {
    if (!p.region || typeof anchorOf !== 'function') continue;
    const anc = anchorOf(p.region);
    if (anc) settlementDots.push({ region: p.region, name: p.name, x: anc[0], z: anc[1] });
  }

  let visible = false;
  let frameSkip = 0;

  function setVisible(flag) {
    visible = Boolean(flag);
    wrap.hidden = !visible;
  }

  function update({
    pos,
    yaw = 0,
    discovered = null,
    reputation = null,
    encounters = null,
    questTarget = null,
    range = 340
  } = {}) {
    if (!visible || !pos || !ctx) return;
    if ((frameSkip++) % 2 !== 0) return;

    const W = canvas.width, H = canvas.height, cx = W * 0.5, cy = H * 0.5, R = 122;
    ctx.clearRect(0, 0, W, H);

    // 1. Dark jade-slate topographic radar disc
    const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, R);
    bg.addColorStop(0, 'rgba(26, 40, 36, 0.92)');
    bg.addColorStop(0.75, 'rgba(15, 25, 26, 0.94)');
    bg.addColorStop(1, 'rgba(9, 14, 18, 0.98)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    // Subtle concentric range rings
    ctx.strokeStyle = 'rgba(232, 196, 90, 0.14)';
    ctx.lineWidth = 1.5;
    for (const r of [R * 0.36, R * 0.70]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R - 2, 0, Math.PI * 2);
    ctx.clip();

    // 2. River waterway ribbon
    ctx.strokeStyle = 'rgba(54, 152, 172, 0.72)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    RIVER_POLY.forEach(([rx, rz], i) => {
      const pt = projectRadarPoint(rx, rz, pos.x, pos.z, yaw, range, R);
      const sx = cx + pt.x, sy = cy + pt.y;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    // 3. Imperial post roads
    ctx.strokeStyle = 'rgba(210, 178, 120, 0.44)';
    ctx.lineWidth = 3.5;
    for (const poly of ROAD_POLYS) {
      ctx.beginPath();
      poly.forEach(([rx, rz], i) => {
        const pt = projectRadarPoint(rx, rz, pos.x, pos.z, yaw, range, R);
        if (i === 0) ctx.moveTo(cx + pt.x, cy + pt.y);
        else ctx.lineTo(cx + pt.x, cy + pt.y);
      });
      ctx.stroke();
    }

    // 4. All 20 settlements (gold discovered, soft cyan-silver undiscovered)
    for (const s of settlementDots) {
      const pt = projectRadarPoint(s.x, s.z, pos.x, pos.z, yaw, range, R - 10);
      const isDisc = discovered?.has?.(s.region);
      ctx.fillStyle = isDisc ? '#f4cd68' : 'rgba(182, 206, 212, 0.68)';
      ctx.beginPath();
      ctx.arc(cx + pt.x, cy + pt.y, pt.clamped ? 4.2 : 5.6, 0, Math.PI * 2);
      ctx.fill();
      if (!pt.clamped && pt.dist < range * 0.72) {
        ctx.fillStyle = isDisc ? 'rgba(255, 238, 184, 0.92)' : 'rgba(216, 232, 238, 0.78)';
        ctx.font = '600 15px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.name.slice(0, 3), cx + pt.x, cy + pt.y - 9);
      }
    }

    // 5. Highway bandit encounters (pulsing crimson diamond)
    if (Array.isArray(encounters)) {
      for (const enc of encounters) {
        if (enc.cleared) continue;
        const pt = projectRadarPoint(enc.x, enc.z, pos.x, pos.z, yaw, range, R - 10);
        ctx.fillStyle = '#ff5442';
        ctx.beginPath();
        ctx.moveTo(cx + pt.x, cy + pt.y - 7);
        ctx.lineTo(cx + pt.x + 6, cy + pt.y);
        ctx.lineTo(cx + pt.x, cy + pt.y + 7);
        ctx.lineTo(cx + pt.x - 6, cy + pt.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 5b. Active Sect Commission golden star waypoint (✦)
    if (questTarget && Number.isFinite(questTarget.x) && Number.isFinite(questTarget.z)) {
      const pt = projectRadarPoint(questTarget.x, questTarget.z, pos.x, pos.z, yaw, range, R - 11);
      const qx = cx + pt.x, qy = cy + pt.y;
      ctx.save();
      ctx.fillStyle = '#ffe169';
      ctx.strokeStyle = '#3a2204';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const rr = k % 2 === 0 ? 10 : 4.2;
        const a = (k / 8) * Math.PI * 2 - Math.PI * 0.5;
        const px = qx + Math.cos(a) * rr, py = qy + Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 6. Player forward camera FOV cone + crisp golden player chevron
    const cone = ctx.createRadialGradient(cx, cy, 4, cx, cy, 62);
    cone.addColorStop(0, 'rgba(248, 222, 134, 0.36)');
    cone.addColorStop(1, 'rgba(248, 222, 134, 0.0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 62, -Math.PI * 0.5 - 0.44, -Math.PI * 0.5 + 0.44);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff5d2';
    ctx.strokeStyle = '#1b1409';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 8, cy + 8);
    ctx.lineTo(cx, cy + 4);
    ctx.lineTo(cx - 8, cy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // 7. North compass indicator on outer rim
    const north = projectRadarPoint(pos.x, pos.z - 500, pos.x, pos.z, yaw, range, R - 10);
    ctx.fillStyle = '#f8d26c';
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('北', cx + north.x, cy + north.y);

    // 8. Live Chivalry / Wanted Heat stars badge (compact & cleanly aligned)
    const rep = reputation?.snapshot?.();
    if (rep) {
      const stars = rep.heat > 0
        ? `通缉 ${'★'.repeat(clamp(Math.ceil(rep.heat / 2), 1, 5))}`
        : `${rep.rank} · 侠名${rep.chivalry}`;
      meta.textContent = `${stars} · F剑 Q瞬`;
      meta.style.borderColor = rep.heat > 0 ? 'rgba(255, 92, 72, 0.72)' : 'rgba(232, 196, 90, 0.38)';
    }
  }

  return {
    setVisible,
    update,
    dispose() { wrap.remove(); }
  };
}
