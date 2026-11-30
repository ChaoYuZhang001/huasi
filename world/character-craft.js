// High-Craft Chinese Character & Costume Sculpting System:
// 1. Protagonist Wuxia/Jianghu Ensemble (upgradeHeroCharacter):
//    - Brocade silk sheen & embroidered gold-cloud hem shader
//    - Sculpted layered silk cloud-collar mantle (云肩披帛) + contoured crimson-gold waist sash
//    - Carved emerald jade waist pendant & dual real-time wind-fluttering ribbon tails
//    - Sculpted Ming heirloom Jian sword & lacquered brass scabbard (models/nextgen/hero-jian.glb)
//      slung cleanly across the back and drawn during free-roam F sword-qi slashes!
//    - Carved white-jade hairpin (白玉步摇发簪)
// 2. Living Open-World NPCs (upgradeNpcCharacter):
//    - Replaces flat single-color cylinder clothes with painted historical woven brocade,
//      Shaolin saffron kasaya patchwork + prayer beads, Wudang indigo Taiji robes + horsetail whisk,
//      Kunlun snow-fur collar cloaks, wide conical bamboo rain hats (江湖斗笠), waist sashes,
//      and warm glowing dusk handheld lanterns!

const garmentTexCache = new Map();
let jianModelPromise = null;

async function loadHeroJian(THREE) {
  if (typeof document === 'undefined') return null;
  if (!jianModelPromise) {
    globalThis.__SHANSI_THREE = THREE;
    jianModelPromise = import('../vendor/GLTFLoader.js')
      .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(new URL('../models/nextgen/hero-jian.glb', import.meta.url).href))
      .then(gltf => {
        gltf.scene.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
        return gltf.scene;
      })
      .catch(() => {
        jianModelPromise = null;
        return null;
      });
  }
  const tpl = await jianModelPromise;
  return tpl ? tpl.clone(true) : null;
}

// Procedural high-craft historical Chinese woven garment textures (256x256)
export function makeHistoricalGarmentTexture(THREE, theme = 'civilian', baseHex = 0x4b5868) {
  const key = `${theme}:${baseHex}`;
  if (garmentTexCache.has(key)) return garmentTexCache.get(key);
  if (typeof document === 'undefined') return null;

  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = (baseHex >> 16) & 255, gr = (baseHex >> 8) & 255, b = baseHex & 255;

  // Base woven silk/linen gradient (slightly darker toward lower hem for natural depth!)
  const bg = g.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, `rgb(${Math.min(255, r + 18)},${Math.min(255, gr + 16)},${Math.min(255, b + 14)})`);
  bg.addColorStop(0.65, `rgb(${r},${gr},${b})`);
  bg.addColorStop(1, `rgb(${Math.max(0, r - 28)},${Math.max(0, gr - 26)},${Math.max(0, b - 24)})`);
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);

  // Subtle woven horizontal & vertical silk slub texture
  for (let y = 0; y < 256; y += 3) {
    g.fillStyle = (y % 6 === 0) ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    g.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 4) {
    g.fillStyle = 'rgba(0,0,0,0.03)';
    g.fillRect(x, 0, 1, 256);
  }

  if (theme === 'monk') {
    // Authentic Shaolin patchwork kasaya robe grid (百衲袈裟) in saffron/ochre/terracotta
    g.fillStyle = 'rgba(188, 102, 30, 0.55)';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(92, 42, 14, 0.55)';
    g.lineWidth = 3;
    for (let y = 0; y < 256; y += 42) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke();
    }
    for (let x = 0; x < 256; x += 52) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke();
    }
    // Gold woven hem trim
    g.fillStyle = 'rgba(222, 174, 76, 0.72)';
    g.fillRect(0, 232, 256, 8);
  } else if (theme === 'daoist') {
    // Indigo-slate Taiji Daoist robe with crisp cloud-scroll embroidery & ivory collar trim
    g.strokeStyle = 'rgba(218, 226, 232, 0.22)';
    g.lineWidth = 2;
    for (let y = 30; y < 220; y += 48) {
      for (let x = 24; x < 240; x += 64) {
        g.beginPath();
        g.arc(x, y, 14, Math.PI, Math.PI * 2);
        g.arc(x + 14, y, 10, 0, Math.PI);
        g.stroke();
      }
    }
    g.fillStyle = 'rgba(232, 224, 206, 0.85)';
    g.fillRect(0, 228, 256, 12);
    g.fillStyle = 'rgba(22, 34, 48, 0.9)';
    g.fillRect(0, 240, 256, 16);
  } else if (theme === 'alpine') {
    // Kunlun snow-guard quilted winter tunic with silver-blue frost trim & fur border
    g.strokeStyle = 'rgba(220, 234, 246, 0.22)';
    g.lineWidth = 1.5;
    for (let k = -256; k < 512; k += 24) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 256, 256); g.stroke();
      g.beginPath(); g.moveTo(k, 256); g.lineTo(k + 256, 0); g.stroke();
    }
    g.fillStyle = 'rgba(238, 242, 246, 0.92)';
    g.fillRect(0, 226, 256, 30);
  } else {
    // Classical Jiangnan / Martial brocade with embroidered gold-thread cloud motif & contrast hem!
    g.strokeStyle = 'rgba(236, 202, 128, 0.18)';
    g.lineWidth = 1.8;
    for (let y = 24; y < 210; y += 44) {
      for (let x = 20; x < 245; x += 56) {
        g.beginPath();
        g.arc(x, y, 11, 0, Math.PI * 1.4);
        g.stroke();
      }
    }
    // Crossed lapel diagonal trim (交领右衽) + rich dark embroidered lower border
    g.fillStyle = 'rgba(32, 22, 16, 0.72)';
    g.fillRect(0, 224, 256, 32);
    g.fillStyle = 'rgba(224, 184, 96, 0.76)';
    g.fillRect(0, 222, 256, 4);
    g.fillRect(0, 236, 256, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  garmentTexCache.set(key, tex);
  return tex;
}

export function classifyNpcTheme(spec = {}) {
  if (spec.enforcer || /执法|巡山|巡街|首座|监院|执事|掌事|护法/.test((spec.role || '') + (spec.name || ''))) {
    if (spec.bald || /少林|武僧|戒律/.test((spec.role || '') + (spec.region || ''))) return 'monk';
    if (spec.dao || /武当|道/.test((spec.role || '') + (spec.region || ''))) return 'daoist';
    if (/昆仑|雪/.test((spec.role || '') + (spec.region || ''))) return 'alpine';
    return 'martial';
  }
  if (spec.bald || /僧|沙弥|慧觉|少林/.test((spec.role || '') + (spec.name || ''))) return 'monk';
  if (spec.dao || /道|清微|武当/.test((spec.role || '') + (spec.name || ''))) return 'daoist';
  if (/昆仑|雪|苍岚/.test((spec.role || '') + (spec.name || '') + (spec.region || ''))) return 'alpine';
  if (spec.spar || spec.bandit || /镖|剑|侠|武|山匪|贼|教头|拳|强盗/.test((spec.role || '') + (spec.name || ''))) return 'martial';
  return 'civilian';
}

// Elevate the player protagonist into an iconic AAA Jianghu hero silhouette:
// brocade waist sash, jade pendant, sculpted draped silk cloud-collar & fluttering dual ribbons,
// carved jade hairpin, and real sculpted Ming heirloom Jian sword (models/nextgen/hero-jian.glb)!
export function upgradeHeroCharacter(THREE, figure) {
  if (!figure || !figure.upper || figure.g.userData.__heroCrafted) return figure;
  figure.g.userData.__heroCrafted = true;

  const ensemble = new THREE.Group();
  ensemble.name = 'hero-jianghu-ensemble';

  const sashMat = new THREE.MeshStandardMaterial({ color: 0x7c1c16, roughness: 0.62, metalness: 0.08 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xdcb458, roughness: 0.32, metalness: 0.72 });
  const silkScarfMat = new THREE.MeshStandardMaterial({
    color: 0xe8d9b8,
    emissive: 0x241d10,
    roughness: 0.56,
    metalness: 0.04,
    side: THREE.DoubleSide
  });
  const jadeMat = new THREE.MeshStandardMaterial({ color: 0x2e8a6b, roughness: 0.24, metalness: 0.14 });

  // 1. Contoured crimson-and-gold brocade waist sash (锦绣束腰)
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.11, 18), sashMat);
  belt.position.set(0, 0.03, 0.0);
  belt.scale.set(1.06, 1.0, 0.86);
  belt.castShadow = true;
  ensemble.add(belt);

  const beltGoldTop = new THREE.Mesh(new THREE.TorusGeometry(0.164, 0.011, 6, 20), goldTrimMat);
  beltGoldTop.rotation.x = Math.PI / 2;
  beltGoldTop.scale.set(1.06, 0.86, 1.0);
  beltGoldTop.position.y = 0.082;
  ensemble.add(beltGoldTop);

  // Carved emerald jade waist pendant + brass buckle on left hip
  const jadeDisc = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.012, 8, 16), jadeMat);
  jadeDisc.position.set(-0.15, -0.05, 0.06);
  jadeDisc.rotation.y = 0.65;
  ensemble.add(jadeDisc);

  // 2. Slim tailored embroidered silk collarbone stole (hugs shoulders cleanly without protruding!)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.019, 8, 20), silkScarfMat);
  collar.rotation.x = Math.PI / 2 + 0.10;
  collar.scale.set(1.04, 0.78, 0.52);
  collar.position.set(0, 0.455, -0.008);
  collar.castShadow = true;
  ensemble.add(collar);

  // 3. Dual flowing multi-segment silk waist/shoulder ribbon tails (real-time animated!)
  const makeRibbonGeo = (w, len) => {
    const g = new THREE.PlaneGeometry(w, len, 2, 10);
    g.translate(0, -len * 0.5, 0);
    return g;
  };
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0x98241c,
    emissive: 0x1a0604,
    roughness: 0.60,
    side: THREE.DoubleSide
  });
  const ribbons = [];
  const ribbonSpecs = [
    { x: -0.09, y: 0.03, z: -0.145, w: 0.072, len: 0.66, mat: ribbonMat, phase: 0.0 },
    { x:  0.09, y: 0.03, z: -0.145, w: 0.064, len: 0.58, mat: silkScarfMat, phase: 1.4 },
    { x: -0.15, y: 0.42, z: -0.115, w: 0.060, len: 0.52, mat: silkScarfMat, phase: 2.3 },
    { x:  0.15, y: 0.42, z: -0.115, w: 0.060, len: 0.52, mat: silkScarfMat, phase: 3.1 }
  ];
  for (const rs of ribbonSpecs) {
    const geo = makeRibbonGeo(rs.w, rs.len);
    const mesh = new THREE.Mesh(geo, rs.mat);
    mesh.position.set(rs.x, rs.y, rs.z);
    mesh.castShadow = true;
    ensemble.add(mesh);
    ribbons.push({ mesh, geo, basePos: new Float32Array(geo.attributes.position.array), len: rs.len, phase: rs.phase });
  }

  // 4. Sculpted heirloom Ming Jian sword slung heroically across the back (models/nextgen/hero-jian.glb)
  // Hilt peeks over right shoulder (+X, +Y, -Z); scabbard descends cleanly past left hip (-X, -Y, -Z)
  const swordHolder = new THREE.Group();
  swordHolder.name = 'hero-back-jian';
  swordHolder.position.set(0.10, 0.43, -0.172);
  swordHolder.rotation.set(0.06, 0.0, -0.52);
  ensemble.add(swordHolder);
  loadHeroJian(THREE).then(jian => {
    if (!jian || !swordHolder.parent) return;
    jian.rotation.y = Math.PI;
    jian.scale.setScalar(0.95);
    swordHolder.add(jian);
  });

  // 5. Carved white-jade & gold hairpin nestled into the back of the head (head origin is neck base; crown is y~0.27)
  if (figure.head) {
    const pinGroup = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.22, 6), goldTrimMat);
    shaft.rotation.z = Math.PI * 0.44;
    pinGroup.add(shaft);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), jadeMat);
    bead.position.set(0.10, 0.02, 0);
    pinGroup.add(bead);
    pinGroup.position.set(0, 0.225, -0.112);
    figure.head.add(pinGroup);
  }

  figure.upper.add(ensemble);
  figure.heroEnsemble = { ensemble, ribbons, swordHolder };
  return figure;
}

// Smoothly flutter the protagonist's silk sash & shoulder ribbons every frame based on speed, wind & flight!
export function animateHeroCraft(figure, { time = 0, speed = 0, windSpeed = 1.0, gliding = false, slashing = false } = {}) {
  const he = figure?.heroEnsemble;
  if (!he) return;
  const flow = Math.min(1.6, 0.25 + speed * 0.055 + (gliding ? 0.95 : 0) + windSpeed * 0.16);
  for (const r of he.ribbons) {
    const pos = r.geo.attributes.position;
    const base = r.basePos;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
      const t = Math.min(1, Math.max(0, -by / r.len));
      const t2 = t * t;
      const waveX = Math.sin(time * (4.2 + flow * 2.5) - t * 4.5 + r.phase) * 0.075 * flow * t2;
      const liftZ = -(0.04 + flow * 0.22) * t2 + Math.cos(time * 5.1 - t * 3.8 + r.phase) * 0.045 * flow * t2;
      const liftY = (gliding ? 0.22 : Math.min(0.14, speed * 0.008)) * t2;
      pos.setXYZ(i, bx + waveX, by + liftY, bz + liftZ);
    }
    pos.needsUpdate = true;
  }
  if (he.swordHolder) {
    // Subtle rhythmic hilt swing while running/gliding, bold draw flourish during F slash!
    const wantZ = slashing ? -1.28 : -0.52 + Math.sin(time * 3.2) * 0.025 * Math.min(1, speed * 0.15);
    he.swordHolder.rotation.z += (wantZ - he.swordHolder.rotation.z) * 0.22;
  }
}

// Upgrade every open-world resident & strolling pedestrian from flat monochrome robes
// into historically tailored, textured, accessorized Chinese Jianghu characters!
export function upgradeNpcCharacter(THREE, figure, spec = {}) {
  if (!figure || !figure.g || figure.g.userData.__npcCrafted) return figure;
  figure.g.userData.__npcCrafted = true;

  const theme = classifyNpcTheme(spec);
  const paletteByTheme = {
    monk:     [0xb86824, 0xc4782c, 0x9c521c],
    daoist:   [0x2c425c, 0x365068, 0x485866],
    alpine:   [0x2e3b4e, 0x3b4858, 0x4b4a52],
    martial:  [0x4c2824, 0x323b44, 0x5c3622, 0x2a4238],
    civilian: [0x3d525c, 0x6b4c3a, 0x4b5c44, 0x725652, 0x56485e, 0x485a6a]
  };
  const choices = paletteByTheme[theme] || paletteByTheme.civilian;
  const seed = ((spec.name || spec.role || '').charCodeAt(0) || 1) + (spec.robe || 0);
  const baseHex = choices[seed % choices.length];
  const tex = makeHistoricalGarmentTexture(THREE, theme, baseHex);

  const craftedMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xffffff,
    roughness: theme === 'martial' || theme === 'daoist' ? 0.72 : 0.84,
    metalness: 0.04,
    side: THREE.DoubleSide
  });

  // ELIMINATE the rigid ceramic toilet-bell skirt on open-world NPCs!
  // Expose the real 2-bone IK skinned trouser legs (figure:legs) so every NPC visibly strides
  // with articulated thighs, knees, shins & boots, dressed with a tailored split Chinese martial tunic!
  const hasRealLegs = Boolean(figure.motion?.mesh);
  if (figure.skirt && figure.skirt.isMesh) {
    if (hasRealLegs) {
      figure.skirt.visible = false;
      // Style the skinned IK trousers with rich dark brocade / woven cloth matching the sect palette
      const trouserHex = theme === 'monk' ? 0x6b3e1a : theme === 'daoist' ? 0x1e2c3e : theme === 'alpine' ? 0x26303d : 0x272a30;
      const legMat = new THREE.MeshStandardMaterial({
        color: trouserHex,
        roughness: 0.84,
        metalness: 0.03
      });
      figure.motion.mesh.material = legMat;
    } else {
      figure.skirt.material = craftedMat;
    }
  }

  if (figure.upper) {
    // 1. Contoured cloth/leather waist sash + tailored split front & rear martial tunic flaps (开叉侠客下摆)
    //    Replaces the rigid cylinder bell with crisp knee-length split panels that expose striding IK legs!
    const sashColor = spec.bandit ? 0x2a1414 : spec.enforcer ? 0x8e1e18 : theme === 'monk' ? 0x7c3416 : theme === 'daoist' ? 0xe4dec8 : theme === 'alpine' ? 0x242c38 : 0x7c261c;
    const sashMat = new THREE.MeshStandardMaterial({ color: sashColor, roughness: 0.72 });
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.178, 0.092, 14), sashMat);
    sash.position.set(0, 0.035, 0);
    sash.scale.set(1.05, 1.0, 0.86);
    figure.upper.add(sash);

    if (hasRealLegs) {
      // Split knee-length tailored front & rear coat panels (leaves left/right leg stride completely free!)
      const flapLen = (theme === 'civilian' && spec.long) ? 0.56 : 0.44;
      const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(0.24, flapLen, 0.022), craftedMat);
      frontFlap.position.set(0, -flapLen * 0.5 + 0.02, 0.135);
      frontFlap.rotation.x = -0.07;
      frontFlap.castShadow = true;
      figure.upper.add(frontFlap);

      const backFlap = new THREE.Mesh(new THREE.BoxGeometry(0.26, flapLen + 0.04, 0.024), craftedMat);
      backFlap.position.set(0, -(flapLen + 0.04) * 0.5 + 0.02, -0.132);
      backFlap.rotation.x = 0.08;
      backFlap.castShadow = true;
      figure.upper.add(backFlap);
    }

    // Sleek close-fitting embroidered shoulder collar & hanging waist sash ribbon
    const trimColor = spec.enforcer ? 0xe0b44c : theme === 'monk' ? 0xd07824 : theme === 'daoist' ? 0xe4dec8 : theme === 'alpine' ? 0xdbe4ec : 0xc8a45c;
    const collarRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.142, 0.018, 6, 16),
      new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.70 })
    );
    collarRim.rotation.x = Math.PI / 2 + 0.12;
    collarRim.scale.set(1.04, 0.80, 0.58);
    collarRim.position.set(0, 0.45, 0.0);
    figure.upper.add(collarRim);

    const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.30, 0.014), sashMat);
    tabard.position.set(0, -0.14, 0.155);
    figure.upper.add(tabard);

    // 2. Role-authentic 3D sculpted accessories & handheld martial weapons!
    const handHost = figure.elbR || figure.armR;
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.28, metalness: 0.82 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4aa4a, roughness: 0.32, metalness: 0.74 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.72 });

    if (theme === 'monk') {
      // Carved sandalwood prayer-bead mala + Shaolin waxed oak bo staff for martial monks/enforcers!
      const mala = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 6, 18), new THREE.MeshStandardMaterial({ color: 0x4e2b14, roughness: 0.52 }));
      mala.position.set(0, 0.30, 0.085);
      mala.rotation.set(0.32, 0.1, 0.22);
      figure.upper.add(mala);
      if ((spec.spar || spec.enforcer) && handHost) {
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 1.78, 8), woodMat);
        staff.position.set(0.03, -0.05, 0.09);
        staff.rotation.x = 0.22;
        staff.castShadow = true;
        handHost.add(staff);
        figure.heldWeapon = staff;
      }
    } else if (theme === 'daoist') {
      const stole = new THREE.Mesh(
        new THREE.TorusGeometry(0.152, 0.024, 6, 18),
        new THREE.MeshStandardMaterial({ color: 0xebe4d2, roughness: 0.72 })
      );
      stole.rotation.x = Math.PI / 2;
      stole.scale.set(1.12, 0.86, 0.70);
      stole.position.set(0, 0.44, 0);
      figure.upper.add(stole);
      if ((spec.spar || spec.enforcer) && handHost) {
        // Wudang forged Jian sword held cleanly at side
        const sw = new THREE.Group();
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.88, 0.008), metalMat);
        blade.position.y = 0.46;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.025), brassMat);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6), woodMat);
        grip.position.y = -0.09;
        sw.add(blade, guard, grip);
        sw.position.set(0.02, -0.24, 0.08);
        sw.rotation.set(1.22, 0, 0.08);
        handHost.add(sw);
        figure.heldWeapon = sw;
      }
    } else if (theme === 'alpine') {
      // Thick sculpted white snow-fox fur shoulder cloak collar (雪裘披领)
      const furMat = new THREE.MeshStandardMaterial({ color: 0xebeef2, roughness: 0.94 });
      const fur = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.048, 8, 16), furMat);
      fur.rotation.x = Math.PI / 2;
      fur.scale.set(1.14, 0.88, 0.74);
      fur.position.set(0, 0.45, 0);
      figure.upper.add(fur);
      if ((spec.spar || spec.enforcer) && handHost) {
        const sabre = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.84, 0.010), metalMat);
        sabre.position.set(0.02, -0.24, 0.36);
        sabre.rotation.x = 1.25;
        handHost.add(sabre);
        figure.heldWeapon = sabre;
      }
    } else if (theme === 'martial') {
      // Martial / Enforcer / Bandit weapon in hand + hip scabbard!
      if ((spec.spar || spec.enforcer || spec.bandit) && handHost) {
        const wp = new THREE.Group();
        const bladeW = spec.bandit ? 0.068 : 0.036;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(bladeW, 0.86, 0.010), metalMat);
        blade.position.y = 0.45;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.028), brassMat);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 6), woodMat);
        grip.position.y = -0.09;
        wp.add(blade, guard, grip);
        wp.position.set(0.02, -0.24, 0.08);
        wp.rotation.set(1.24, 0, 0.08);
        handHost.add(wp);
        figure.heldWeapon = wp;
      } else {
        const scb = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.84, 6), new THREE.MeshStandardMaterial({ color: 0x2c1b12, roughness: 0.65 }));
        scb.position.set(-0.20, -0.06, -0.05);
        scb.rotation.set(0.68, 0.15, 0.18);
        figure.upper.add(scb);
      }
    }

    // Sect Enforcer crimson-gold waist authority medallion (门派执法令牌)
    if (spec.enforcer) {
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.016), brassMat);
      badge.position.set(0.14, -0.06, 0.09);
      figure.upper.add(badge);
    }

    // 3. Wide lacquered Jianghu rain-hat crown trim cleanly seated ABOVE existing crown (y = 0.285, never over eyes!)
    if (spec.hat && figure.head && (theme === 'martial' || theme === 'alpine')) {
      const brimMat = new THREE.MeshStandardMaterial({
        color: spec.bandit ? 0x2b2420 : theme === 'alpine' ? 0x3b4450 : 0x6e5430,
        roughness: 0.82,
        side: THREE.DoubleSide
      });
      const douli = new THREE.Mesh(new THREE.ConeGeometry(0.37, 0.13, 18, 1, true), brimMat);
      douli.position.set(0, 0.285, -0.012);
      douli.rotation.x = -0.10;
      douli.castShadow = true;
      figure.head.add(douli);
    }

    // 4. Warm glowing handheld bamboo lantern dangling naturally from right hand on ~35% of unarmed townsfolk!
    if (!figure.heldWeapon && (seed % 3 === 0) && handHost) {
      const lanHold = new THREE.Group();
      lanHold.position.set(0.02, figure.elbR ? -0.24 : -0.50, 0.11);
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.16, 5),
        new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.8 })
      );
      rod.position.y = -0.06;
      lanHold.add(rod);
      const lanGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.082, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xff882e, emissiveIntensity: 1.9, roughness: 0.35 })
      );
      lanGlow.scale.set(1, 1.25, 1);
      lanGlow.position.y = -0.18;
      lanHold.add(lanGlow);
      handHost.add(lanHold);
    }
  }

  return figure;
}
