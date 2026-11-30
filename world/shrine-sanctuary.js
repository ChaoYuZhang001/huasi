// Sacred temple altar artistry: layered gilded mandorla aureoles (背光),
// Five-Offerings bronze/celadon altar sets (五供), carved wooden fish & brass
// singing bowl (木鱼/铜磬), embroidered altar runner (桌围), and sanctuary light shafts.

let sharedHaloCanvas = null;
let sharedRunnerCanvas = null;
let sharedBeamCanvas = null;

export const MANDORLA_PROFILES = Object.freeze({
  shakyamuni: { y: 0.815, z: -0.155, r: 0.182, petals: 18, color: 0xdca949, glow: 0xffd27a },
  amitabha:   { y: 0.815, z: -0.155, r: 0.176, petals: 16, color: 0xd7a347, glow: 0xffca72 },
  medicine:   { y: 0.815, z: -0.155, r: 0.176, petals: 16, color: 0xd7a347, glow: 0xffca72 },
  vairocana:  { y: 0.810, z: -0.150, r: 0.176, petals: 16, color: 0xd9a648, glow: 0xffcf76 },
  guanyin:    { y: 0.825, z: -0.135, r: 0.168, petals: 16, color: 0xe2b964, glow: 0xffe09c },
  puxian:     { y: 0.805, z: -0.150, r: 0.178, petals: 16, color: 0xdfb152, glow: 0xffd888 },
  zhenwu:     { y: 0.815, z: -0.155, r: 0.165, petals: 14, color: 0xc99c4a, glow: 0xf4c97a },
  yuanshi:    { y: 0.815, z: -0.150, r: 0.168, petals: 14, color: 0xd8aa50, glow: 0xffd684 },
  lingbao:    { y: 0.815, z: -0.150, r: 0.160, petals: 14, color: 0xd4a44d, glow: 0xffd07c },
  daode:      { y: 0.815, z: -0.150, r: 0.160, petals: 14, color: 0xd4a44d, glow: 0xffd07c },
  jade:       { y: 0.825, z: -0.145, r: 0.165, petals: 14, color: 0xdfb254, glow: 0xffda86 },
  'zhao-gongming': { y: 0.805, z: -0.148, r: 0.156, petals: 12, color: 0xd8a142, glow: 0xffca6e }
});

export function mandorlaProfileFor(fileOrName = '') {
  const key = String(fileOrName).replace(/^.*\//, '').replace(/\.glb$/i, '');
  return MANDORLA_PROFILES[key] || null;
}

function getHaloTexture(THREE) {
  if (typeof document === 'undefined') return null;
  if (!sharedHaloCanvas) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const cx = 128, cy = 128;
    const gr = g.createRadialGradient(cx, cy, 8, cx, cy, 124);
    gr.addColorStop(0, 'rgba(255, 224, 152, 0.72)');
    gr.addColorStop(0.36, 'rgba(244, 188, 92, 0.34)');
    gr.addColorStop(0.68, 'rgba(218, 146, 56, 0.12)');
    gr.addColorStop(1, 'rgba(218, 146, 56, 0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);

    // Subtle carved radial radiance rays inside the halo disc
    g.save();
    g.translate(cx, cy);
    for (let i = 0; i < 24; i++) {
      g.rotate(Math.PI / 12);
      const rg = g.createLinearGradient(0, 24, 0, 108);
      rg.addColorStop(0, 'rgba(255, 238, 184, 0.24)');
      rg.addColorStop(0.7, 'rgba(255, 214, 128, 0.08)');
      rg.addColorStop(1, 'rgba(255, 214, 128, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.moveTo(-2.5, 24);
      g.lineTo(2.5, 24);
      g.lineTo(0.8, 108);
      g.lineTo(-0.8, 108);
      g.closePath();
      g.fill();
    }
    g.restore();
    sharedHaloCanvas = c;
  }
  const tex = new THREE.CanvasTexture(sharedHaloCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getBrocadeRunnerTexture(THREE) {
  if (typeof document === 'undefined') return null;
  if (!sharedRunnerCanvas) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#7c1f1a');
    bg.addColorStop(0.5, '#8d261f');
    bg.addColorStop(1, '#611612');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(255, 224, 150, 0.05)';
    for (let y = 0; y < 256; y += 3) g.fillRect(0, y, 512, 1);
    g.strokeStyle = '#dfb152';
    g.lineWidth = 6;
    g.strokeRect(14, 14, 484, 222);
    g.lineWidth = 2.5;
    g.strokeRect(24, 24, 464, 202);
    g.save();
    g.translate(256, 124);
    for (let i = 0; i < 12; i++) {
      g.rotate(Math.PI / 6);
      g.fillStyle = i % 2 ? 'rgba(232, 188, 92, 0.72)' : 'rgba(214, 158, 66, 0.56)';
      g.beginPath();
      g.ellipse(0, -44, 11, 24, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = '#f2cc72';
    g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e8bd62';
    g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(236, 192, 98, 0.65)';
    g.lineWidth = 3;
    for (const sx of [-1, 1]) {
      const cx = 256 + sx * 155;
      g.beginPath(); g.arc(cx, 124, 26, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(cx, 124, 14, 0, Math.PI * 2); g.stroke();
    }
    for (let x = 8; x < 508; x += 8) {
      g.fillStyle = (x / 8) % 2 ? '#e2b657' : '#c6933a';
      g.fillRect(x, 236, 4, 20);
    }
    sharedRunnerCanvas = c;
  }
  const tex = new THREE.CanvasTexture(sharedRunnerCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function getBeamTexture(THREE) {
  if (typeof document === 'undefined') return null;
  if (!sharedBeamCanvas) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    const vg = g.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, 'rgba(255, 226, 168, 0.0)');
    vg.addColorStop(0.18, 'rgba(255, 224, 160, 0.42)');
    vg.addColorStop(0.68, 'rgba(255, 212, 138, 0.16)');
    vg.addColorStop(1, 'rgba(255, 200, 120, 0.0)');
    g.fillStyle = vg;
    g.fillRect(0, 0, 128, 256);
    g.globalCompositeOperation = 'destination-in';
    const hg = g.createLinearGradient(0, 0, 128, 0);
    hg.addColorStop(0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.32, 'rgba(0,0,0,0.9)');
    hg.addColorStop(0.5, 'rgba(0,0,0,1)');
    hg.addColorStop(0.68, 'rgba(0,0,0,0.9)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg;
    g.fillRect(0, 0, 128, 256);
    sharedBeamCanvas = c;
  }
  const tex = new THREE.CanvasTexture(sharedBeamCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMandorlaAureole(THREE, profile = MANDORLA_PROFILES.shakyamuni) {
  const p = profile || MANDORLA_PROFILES.shakyamuni;
  const group = new THREE.Group();
  group.name = 'sanctuary-mandorla';
  group.position.set(0, p.y, p.z);

  const gilt = new THREE.MeshStandardMaterial({
    color: p.color,
    metalness: 0.76,
    roughness: 0.30,
    emissive: 0x3b2408,
    emissiveIntensity: 0.28
  });
  const warmGilt = new THREE.MeshStandardMaterial({
    color: 0xeac166,
    metalness: 0.82,
    roughness: 0.24,
    emissive: 0x4c300a,
    emissiveIntensity: 0.34
  });

  // Layered concentric open-work aureole rings
  const rings = [
    [p.r, 0.0082, gilt],
    [p.r * 0.87, 0.0046, warmGilt],
    [p.r * 0.68, 0.0038, gilt]
  ];
  for (const [rad, tube, mat] of rings) {
    group.add(new THREE.Mesh(new THREE.TorusGeometry(rad, tube, 8, 56), mat));
  }

  // Sculpted outer lotus-flame filigree crests around the outer rim
  const flameGeo = new THREE.ConeGeometry(p.r * 0.085, p.r * 0.22, 6);
  flameGeo.scale(1, 1, 0.28);
  for (let i = 0; i < p.petals; i++) {
    const a = (i / p.petals) * Math.PI * 2;
    const petal = new THREE.Mesh(flameGeo, i % 2 === 0 ? warmGilt : gilt);
    const rr = p.r * 1.075;
    petal.position.set(Math.sin(a) * rr, Math.cos(a) * rr, 0);
    petal.rotation.z = -a;
    group.add(petal);
  }

  // Fine inner radial lotus spokes bridging inner and outer ring
  const spokeGeo = new THREE.CylinderGeometry(0.0022, 0.0022, p.r * 0.30, 5);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, gilt);
    const rr = p.r * 0.83;
    spoke.position.set(Math.sin(a) * rr, Math.cos(a) * rr, -0.002);
    spoke.rotation.z = -a;
    group.add(spoke);
  }

  // Subtle warm backlit sanctuary aura behind the halo (non-blocking additive glow)
  const haloTex = getHaloTexture(THREE);
  if (haloTex) {
    const glowMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: p.glow,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(p.r * 3.1, p.r * 3.1), glowMat);
    disc.position.z = -0.012;
    group.add(disc);
  }

  return group;
}

// Museum-grade Five-Offerings (五供) + carved wooden fish + burnished brass singing bowl
// for Shaolin Daxiong Hall's main offering table (replacing legacy black cones & flat cushion).
export function buildDaxiongAltarEnsemble(THREE, { tableTopY = 1.85, tableZ = -1.6 } = {}) {
  const group = new THREE.Group();
  group.name = 'shaolin:daxiong-sanctuary-altar';

  const bronze = new THREE.MeshStandardMaterial({
    color: 0x8d6e3f,
    metalness: 0.78,
    roughness: 0.34,
    emissive: 0x1c1205,
    emissiveIntensity: 0.16
  });
  const darkBronze = new THREE.MeshStandardMaterial({
    color: 0x4b3b28,
    metalness: 0.72,
    roughness: 0.42
  });
  const celadon = new THREE.MeshStandardMaterial({
    color: 0x89a99d,
    metalness: 0.08,
    roughness: 0.24
  });
  const rosewood = new THREE.MeshStandardMaterial({
    color: 0x6c2317,
    metalness: 0.06,
    roughness: 0.38
  });
  const brocade = new THREE.MeshStandardMaterial({
    color: 0x9c281e,
    roughness: 0.72,
    metalness: 0.14
  });
  const giltTrim = new THREE.MeshStandardMaterial({
    color: 0xdfb152,
    metalness: 0.80,
    roughness: 0.28
  });
  const candleWax = new THREE.MeshStandardMaterial({
    color: 0xb6271d,
    roughness: 0.56
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd57c });
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xf4d8da, roughness: 0.68 });
  const ashMat = new THREE.MeshStandardMaterial({ color: 0xb7b0a2, roughness: 0.96 });

  const add = (mesh, x, y, z) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // 1. Centerpiece: Lathe-turned Twin-Ear Tripod Xuande Bronze Censer (双耳三足铜香炉)
  const censerProfile = [
    [0.0, 0.02], [0.16, 0.025], [0.22, 0.08], [0.275, 0.165],
    [0.265, 0.235], [0.22, 0.275], [0.255, 0.315], [0.27, 0.33],
    [0.235, 0.335], [0.205, 0.29], [0.18, 0.22], [0.0, 0.22]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.Mesh(new THREE.LatheGeometry(censerProfile, 32), darkBronze), 0, tableTopY + 0.055, tableZ);
  // Gilded neck ring & belly band
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.012, 8, 32), giltTrim);
  band.rotation.x = Math.PI / 2;
  add(band, 0, tableTopY + 0.37, tableZ);
  // Three sculpted tripod legs
  for (let i = 0; i < 3; i++) {
    const a = i * (Math.PI * 2 / 3) + Math.PI / 6;
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.09, 10), darkBronze),
      Math.cos(a) * 0.15, tableTopY + 0.045, tableZ + Math.sin(a) * 0.15);
  }
  // Paired upright curved dragon-ear handles
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.017, 8, 18, Math.PI * 1.45), bronze);
    ear.rotation.z = sx > 0 ? -Math.PI * 0.22 : Math.PI * 0.78;
    add(ear, sx * 0.255, tableTopY + 0.33, tableZ);
  }
  // Incense ash bed & three burning incense sticks with glowing embers
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.02, 24), ashMat), 0, tableTopY + 0.315, tableZ);
  for (const dx of [-0.048, 0, 0.048]) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.28, 6), rosewood), dx, tableTopY + 0.45, tableZ);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), flameMat);
    ember.position.set(dx, tableTopY + 0.595, tableZ);
    group.add(ember);
  }

  // 2. Pair of Lotus Brass Candlesticks (莲台铜烛台) flanking at x = ±1.18
  const stickProfile = [
    [0.0, 0], [0.135, 0], [0.115, 0.045], [0.055, 0.09], [0.032, 0.17],
    [0.046, 0.24], [0.028, 0.31], [0.125, 0.35], [0.13, 0.375], [0.055, 0.365], [0.0, 0.365]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const stickGeo = new THREE.LatheGeometry(stickProfile, 24);
  for (const sx of [-1, 1]) {
    const x = sx * 1.18;
    add(new THREE.Mesh(stickGeo, bronze), x, tableTopY, tableZ - 0.05);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.28, 14), candleWax), x, tableTopY + 0.50, tableZ - 0.05);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), flameMat);
    flame.scale.set(0.75, 1.8, 0.75);
    flame.position.set(x, tableTopY + 0.67, tableZ - 0.05);
    group.add(flame);
  }

  // 3. Pair of Celadon Porcelain Vases (青瓷花瓶) flanking at x = ±1.58 with plum branches
  const vaseProfile = [
    [0.0, 0], [0.075, 0], [0.095, 0.05], [0.125, 0.15], [0.11, 0.24],
    [0.048, 0.31], [0.044, 0.39], [0.068, 0.43], [0.055, 0.43], [0.036, 0.39]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const vaseGeo = new THREE.LatheGeometry(vaseProfile, 24);
  for (const sx of [-1, 1]) {
    const x = sx * 1.58;
    add(new THREE.Mesh(vaseGeo, celadon), x, tableTopY, tableZ - 0.08);
    // Sculpted plum branch & pale blossoms rising from vase neck
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.34, 6), darkBronze);
    stem.rotation.z = sx * -0.18;
    add(stem, x + sx * 0.03, tableTopY + 0.56, tableZ - 0.08);
    for (const [ox, oy, oz] of [[sx * 0.07, 0.66, 0.02], [sx * 0.01, 0.72, -0.02], [sx * -0.04, 0.62, 0.03], [sx * 0.09, 0.59, -0.03]]) {
      add(new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), blossomMat), x + ox, tableTopY + oy, tableZ - 0.08 + oz);
    }
  }

  // 4. Embroidered Vermilion-Gold Brocade Altar Runner draping down the front of the table
  const runnerTex = getBrocadeRunnerTexture(THREE);
  if (runnerTex) {
    const runnerMat = new THREE.MeshStandardMaterial({
      map: runnerTex,
      roughness: 0.72,
      metalness: 0.16,
      side: THREE.DoubleSide
    });
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(3.46, 0.80), runnerMat);
    runner.position.set(0, tableTopY - 0.42, tableZ + 0.57);
    runner.receiveShadow = true;
    group.add(runner);
  }

  // 5. Right Ritual Implement: Hand-Carved Rosewood Wooden Fish (红木木鱼) on Brocade Ring Cushion at (0.75, -1.3)
  const muyuCushion = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.042, 12, 24), brocade);
  muyuCushion.rotation.x = Math.PI / 2;
  add(muyuCushion, 0.75, tableTopY + 0.038, -1.3);
  const muyuTrim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.009, 8, 24), giltTrim);
  muyuTrim.rotation.x = Math.PI / 2;
  add(muyuTrim, 0.75, tableTopY + 0.04, -1.3);
  const muyuBody = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 16), rosewood);
  muyuBody.scale.set(1.24, 0.88, 1.04);
  add(muyuBody, 0.75, tableTopY + 0.165, -1.3);
  // Carved acoustic slit + gilded scale trim band
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.06), darkBronze);
  add(slit, 0.75, tableTopY + 0.155, -1.18);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.015, 8, 14, Math.PI), rosewood);
  add(handle, 0.75, tableTopY + 0.285, -1.3);
  // Wooden mallet resting neatly beside the wooden fish
  const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.30, 8), rosewood);
  mallet.rotation.set(Math.PI / 2, 0, -0.35);
  add(mallet, 0.52, tableTopY + 0.024, -1.24);
  add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), brocade), 0.57, tableTopY + 0.028, -1.11);

  // 6. Left Ritual Implement: Burnished Spun-Brass Singing Bowl (铜磬) on Brocade Cushion at (-0.75, -1.3)
  const qingCushion = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.036, 12, 24), brocade);
  qingCushion.rotation.x = Math.PI / 2;
  add(qingCushion, -0.75, tableTopY + 0.032, -1.3);
  const qingProfile = [
    [0.0, 0.0], [0.10, 0.0], [0.145, 0.045], [0.162, 0.115],
    [0.155, 0.162], [0.140, 0.165], [0.132, 0.11], [0.09, 0.03], [0.0, 0.025]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.Mesh(new THREE.LatheGeometry(qingProfile, 28), bronze), -0.75, tableTopY + 0.045, -1.3);
  const qingRim = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.008, 8, 28), giltTrim);
  qingRim.rotation.x = Math.PI / 2;
  add(qingRim, -0.75, tableTopY + 0.205, -1.3);
  // Qing striker
  const striker = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.28, 8), rosewood);
  striker.rotation.set(Math.PI / 2, 0, 0.32);
  add(striker, -0.52, tableTopY + 0.02, -1.24);

  return group;
}

// Soft translucent sunlit dust-beam shafts descending diagonally into major temple halls.
export function buildSanctuarySunbeams(THREE, placements = []) {
  const group = new THREE.Group();
  group.name = 'sanctuary-sunbeams';
  const tex = getBeamTexture(THREE);
  if (!tex) return group;
  for (const { x, y, z, width = 2.6, height = 6.2, tiltZ = 0.28, tiltX = 0.16, opacity = 0.11, color = 0xffe0a4 } of placements) {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    for (const rotY of [0, Math.PI * 0.45]) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
      shaft.position.set(x, y, z);
      shaft.rotation.set(tiltX, rotY, tiltZ);
      group.add(shaft);
    }
  }
  return group;
}
