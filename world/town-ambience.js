// Jiangnan water-town folk architecture & living streetscape for 三四镇:
// - Four distinct timber-and-cloth merchant stalls with dyed valances, swaying
//   calligraphy shop banners (幌子), warm stall lanterns, stove steam & wares
// - Weeping willows arching over the canal, moored black-awning sampans (乌篷小舟),
//   floating lotus leaves & warm river lanterns, and bridge corner lanterns
// - Whitewashed Jiangnan garden screen walls (粉墙黛瓦花窗), Taihu rockeries,
//   blossoming red-plum & autumn maple trees, village stone well & tea-drying racks
// All ground props are strictly positioned outside walkable streets, bridges & NPC lanes.

function makeBannerTexture(THREE, text, bgHex, borderHex, fgHex) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = bgHex;
  g.fillRect(0, 0, 128, 256);
  // Subtle hand-woven linen grain
  g.fillStyle = 'rgba(255,250,235,0.06)';
  for (let y = 0; y < 256; y += 6) g.fillRect(0, y, 128, 2);
  // Decorative traditional border
  g.strokeStyle = borderHex;
  g.lineWidth = 6;
  g.strokeRect(10, 12, 108, 212);
  g.lineWidth = 2;
  g.strokeRect(18, 20, 92, 196);
  // Swallowtail notch accent at bottom
  g.fillStyle = borderHex;
  g.fillRect(10, 224, 108, 12);
  // Vertical calligraphy characters
  g.fillStyle = fgHex;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  const fontSize = chars.length <= 2 ? 54 : 38;
  g.font = `600 ${fontSize}px "Kaiti SC","STKaiti","Songti SC",serif`;
  const step = 165 / Math.max(1, chars.length);
  const startY = 118 - step * (chars.length - 1) * 0.5;
  chars.forEach((ch, idx) => g.fillText(ch, 64, startY + idx * step));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildMarketStalls(b, a, { streetM, timberM }) {
  const { THREE, M, at, B, C, G, S, plaque } = b;
  const root = a.root;
  const banners = [];
  const steamPuffs = [];

  const lanternGlowM = new THREE.MeshStandardMaterial({
    color: 0xffdf9a, emissive: 0xffa63d, emissiveIntensity: 0.72, roughness: 0.45
  });
  const steamM = new THREE.MeshBasicMaterial({
    color: 0xf4f1e8, transparent: true, opacity: 0.28, depthWrite: false
  });

  const themes = {
    '行旅杂货': { cloth: 0x385069, trim: 0xd9cfa8, bannerBg: '#2b4259', bannerFg: '#f2e6c4', bannerText: '杂货', lantern: 0xeb8d44, heightBoost: 0.08 },
    '热汤面':   { cloth: 0x9b6432, trim: 0xecd9b2, bannerBg: '#8c3728', bannerFg: '#f8e6bd', bannerText: '热面', lantern: 0xf07a3c, heightBoost: 0.0 },
    '旧书摊':   { cloth: 0x46584f, trim: 0xe3d8bd, bannerBg: '#374840', bannerFg: '#efe4c6', bannerText: '旧书', lantern: 0xe8a54a, heightBoost: 0.14 },
    '山中茶':   { cloth: 0x4d6b52, trim: 0xe9deb8, bannerBg: '#3b5c43', bannerFg: '#f4e8c1', bannerText: '茗茶', lantern: 0xeab050, heightBoost: 0.05 }
  };

  function stall(x, z, r, text, wares) {
    const theme = themes[text] || themes['行旅杂货'];
    const clothM = new THREE.MeshStandardMaterial({
      color: theme.cloth, roughness: 0.90, metalness: 0.0, side: THREE.DoubleSide
    });
    const trimM = new THREE.MeshStandardMaterial({
      color: theme.trim, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide
    });
    const ceramicBlueM = new THREE.MeshStandardMaterial({ color: 0x435d73, roughness: 0.34, metalness: 0.08 });
    const bambooM = new THREE.MeshStandardMaterial({ color: 0x9a8955, roughness: 0.82 });
    const redSealM = new THREE.MeshStandardMaterial({ color: 0xa8362a, roughness: 0.75 });
    const hTop = 2.85 + theme.heightBoost;

    at(x, 0, z, r);
    // Stone plinth & timber sill
    B(4.55, 0.09, 4.45, 0, 0, 0, streetM);
    // Four chamfered timber corner posts with stone bases
    for (const sx of [-2.02, 2.02]) for (const sz of [-1.62, 1.62]) {
      B(0.28, 0.16, 0.28, sx, 0.08, sz, M.ashlar, false);
      C(0.075, 0.095, hTop, sx, 0.12, sz, M.woodDark, true, 10);
    }
    // Perimeter eave beams & diagonal timber corner braces (雀替)
    for (const sz of [-1.62, 1.62]) B(4.36, 0.14, 0.13, 0, hTop - 0.12, sz, M.woodDark, false);
    for (const sx of [-2.02, 2.02]) B(0.13, 0.14, 3.44, sx, hTop - 0.12, 0, M.woodDark, false);
    for (const sx of [-1.72, 1.72]) B(0.42, 0.14, 0.09, sx, hTop - 0.28, 1.62, timberM, false);

    // Gracefully curved Song-style pitched cloth canopy with ridge pole & bamboo rafters
    const clothGeo = new THREE.PlaneGeometry(5.1, 4.5, 10, 8);
    const cp = clothGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const px = cp.getX(i), pz = cp.getY(i);
      const u = Math.abs(pz) / 2.25;
      // Concave swooping Chinese eave curve + slight upturned corners
      const cornerLift = Math.pow(Math.abs(px) / 2.55, 2) * u * 0.16;
      const arch = 0.56 * Math.pow(1 - u, 1.35) + cornerLift;
      const sag = -0.025 * Math.sin(px * 3.1);
      cp.setXYZ(i, px, hTop + 0.02 + arch + sag, pz);
    }
    clothGeo.setIndex([...clothGeo.index.array].reverse());
    clothGeo.computeVertexNormals();
    G(clothGeo, clothM, 0, 0, 0);
    // Bamboo ridge pole & rafters
    B(5.2, 0.08, 0.08, 0, hTop + 0.58, 0, bambooM, false);
    for (let i = -2; i <= 2; i++) B(0.06, 0.06, 4.2, i * 1.0, hTop + 0.18, 0, timberM, false);

    // Scalloped decorative front & side cloth valances (檐幔)
    for (let i = -4; i <= 4; i++) {
      B(0.50, 0.24 + (i % 2 === 0 ? 0.06 : 0.0), 0.035, i * 0.52, hTop - 0.16, 2.18, i % 2 === 0 ? clothM : trimM, false);
    }

    // Two warm glowing paper lanterns hanging under the front eave
    for (const lx of [-1.52, 1.52]) {
      C(0.015, 0.015, 0.28, lx, hTop - 0.36, 1.72, M.iron, false, 6);
      S(0.17, lx, hTop - 0.52, 1.72, lanternGlowM, 1, 1.24, 1, 12, 10);
      C(0.10, 0.10, 0.04, lx, hTop - 0.33, 1.72, M.woodDark, false, 10);
      C(0.10, 0.10, 0.04, lx, hTop - 0.71, 1.72, M.woodDark, false, 10);
      C(0.02, 0.03, 0.16, lx, hTop - 0.84, 1.72, redSealM, false, 6);
    }

    // Carved timber counter with lattice front skirt (木格裙板)
    for (const sx of [-1.72, 1.72]) B(0.11, 0.92, 0.11, sx, 0.08, 0.8, M.woodDark);
    B(3.9, 0.10, 1.12, 0, 0.98, 0.8, timberM);
    B(3.86, 0.78, 0.08, 0, 0.14, 1.28, M.woodDark, false);
    for (let i = -3; i <= 3; i++) B(0.06, 0.70, 0.11, i * 0.54, 0.18, 1.30, timberM, false);
    B(3.78, 0.07, 0.11, 0, 0.52, 1.30, timberM, false);

    // Partial woven bamboo side-back lattice screen (keeps rear access completely open!)
    B(1.6, 1.45, 0.05, -1.15, 0.12, -1.58, bambooM, false);
    for (let j = 0; j < 4; j++) B(1.64, 0.04, 0.07, -1.15, 0.28 + j * 0.36, -1.58, M.woodDark, false);

    // Wooden shop plaque
    plaque(text, 0, hTop - 0.42, 1.68, { h: 0.38, bg: '#32291e', fg: '#eedbb0' });

    // Rich themed wares per shop
    if (wares === 'books') {
      // Tiered wooden bookstand, blue-bound volumes & scroll jar
      B(2.8, 0.16, 0.52, -0.3, 1.08, 0.65, timberM, false);
      for (let i = 0; i < 5; i++) {
        const bx = -1.42 + i * 0.58;
        B(0.42, 0.06, 0.32, bx, 1.12 + (i % 2) * 0.08, 0.82, i % 2 ? ceramicBlueM : M.paper, false);
        B(0.38, 0.06, 0.28, bx + 0.02, 1.18 + (i % 2) * 0.08, 0.80, M.sack, false);
        B(0.36, 0.05, 0.27, bx - 0.02, 1.24 + (i % 2) * 0.08, 0.78, ceramicBlueM, false);
      }
      // Porcelain scroll cylinder with rolled calligraphy scrolls
      C(0.18, 0.16, 0.42, 1.45, 1.08, 0.78, ceramicBlueM, false, 14);
      for (let s = 0; s < 3; s++) {
        C(0.032, 0.032, 0.48, 1.40 + s * 0.05, 1.24, 0.75 + (s % 2) * 0.06, M.paper, false, 8);
      }
    } else if (wares === 'food') {
      // Noodle shop: clay soup stove, dark iron cauldron, porcelain bowls & warm rising steam
      B(0.95, 0.86, 0.92, -1.45, 0.08, -0.35, M.brick, false);
      C(0.34, 0.28, 0.26, -1.45, 0.92, -0.35, M.iron, false, 16);
      C(0.30, 0.30, 0.03, -1.45, 1.16, -0.35, new THREE.MeshStandardMaterial({ color: 0xc98b3e, roughness: 0.3 }), false, 14);
      for (let i = 0; i < 5; i++) {
        const bx = -1.25 + i * 0.62;
        C(0.16, 0.11, 0.11, bx, 1.08, 0.82, M.marble, false, 14);
        if (i % 2 === 0) C(0.14, 0.10, 0.10, bx, 1.19, 0.82, ceramicBlueM, false, 14);
        else for (let j = 0; j < 3; j++) S(0.06, bx + (j - 1) * 0.07, 1.20, 0.82, M.sack, 1, 0.8, 1, 8, 6);
      }
      // Rising steam puffs above the noodle cauldron (matching index.html Wp(lx, lz) convention)
      const wp = (lx, lz) => r === 0 ? [x + lx, z + lz] : r === 1 ? [x + lz, z - lx] : r === 2 ? [x - lx, z - lz] : [x - lz, z + lx];
      const [sx, sz] = wp(-1.45, -0.35);
      for (let k = 0; k < 4; k++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14 + k * 0.04, 8, 6), steamM);
        puff.position.set(sx, 1.35 + k * 0.32, sz);
        root.add(puff);
        steamPuffs.push({ mesh: puff, bx: sx, bz: sz, phase: k * 1.55 });
      }
    } else if (text === '山中茶') {
      // Tea merchant: wide woven bamboo drying trays + red-sealed tea caddies
      for (let i = 0; i < 4; i++) {
        const bx = -1.35 + i * 0.88;
        if (i % 2 === 0) {
          C(0.32, 0.28, 0.07, bx, 1.08, 0.80, bambooM, false, 16);
          C(0.27, 0.27, 0.03, bx, 1.15, 0.80, M.leaf, false, 14);
        } else {
          C(0.17, 0.14, 0.34, bx, 1.08, 0.80, ceramicBlueM, false, 16);
          C(0.15, 0.15, 0.05, bx, 1.42, 0.80, redSealM, false, 12);
          B(0.11, 0.13, 0.02, bx, 1.22, 0.96, redSealM, false);
        }
      }
    } else {
      // General travel goods: glazed jars, wicker baskets, rope coils & hanging straw hats
      for (let i = 0; i < 4; i++) {
        const bx = -1.38 + i * 0.88;
        if (i < 2) {
          C(0.18, 0.13, 0.34, bx, 1.08, 0.80, M.bronze, false, 16);
          C(0.14, 0.14, 0.04, bx, 1.42, 0.80, redSealM, false, 12);
        } else {
          C(0.24, 0.18, 0.26, bx, 1.08, 0.80, bambooM, false, 14);
          S(0.14, bx, 1.34, 0.80, M.sack, 1.2, 0.65, 1.2, 10, 8);
        }
      }
      // Hanging goods under the rear beam
      for (let h = 0; h < 3; h++) {
        C(0.22, 0.04, 0.10, -1.2 + h * 0.55, hTop - 0.62, -1.45, bambooM, false, 12);
      }
    }

    // Swaying vertical calligraphy cloth shop banner (幌子) mounted high on angled bamboo pole
    // (Above y = 2.6m so it floats cleanly above pedestrians with zero collision!)
    const bannerTex = makeBannerTexture(THREE, theme.bannerText, theme.bannerBg, theme.bannerFg, theme.bannerFg);
    if (bannerTex) {
      const poleGroup = new THREE.Group();
      const localX = 2.02, localZ = 1.64;
      const [bx, bz] = r === 0 ? [x + localX, z + localZ]
        : r === 1 ? [x + localZ, z - localX]
        : r === 2 ? [x - localX, z - localZ]
        : [x - localZ, z + localX];
      poleGroup.position.set(bx, hTop + 0.06, bz);
      poleGroup.rotation.y = r * Math.PI / 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 1.95, 8), bambooM);
      pole.rotation.x = 0.58;
      pole.position.set(0, 0.68, 0.44);
      poleGroup.add(pole);

      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 6), bambooM);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0, 1.38, 0.92);
      poleGroup.add(crossbar);

      const clothPivot = new THREE.Group();
      clothPivot.position.set(0, 1.36, 0.92);
      const flagGeo = new THREE.PlaneGeometry(0.50, 1.08, 2, 6);
      flagGeo.translate(0, -0.54, 0);
      const flagMat = new THREE.MeshStandardMaterial({
        map: bannerTex, roughness: 0.86, side: THREE.DoubleSide
      });
      const flagMesh = new THREE.Mesh(flagGeo, flagMat);
      flagMesh.castShadow = true;
      clothPivot.add(flagMesh);
      poleGroup.add(clothPivot);
      root.add(poleGroup);
      banners.push({ pivot: clothPivot, phase: x * 0.37 + z * 0.21 });
    }
  }

  stall(-6.9, 34, 1, '行旅杂货', 'jars');
  stall(6.9, 34, 3, '热汤面', 'food');
  stall(-7.5, 27, 1, '旧书摊', 'books');
  stall(7.5, 27, 3, '山中茶', 'jars');

  return {
    update(time) {
      for (const bn of banners) {
        bn.pivot.rotation.x = 0.08 + Math.sin(time * 2.1 + bn.phase) * 0.11;
        bn.pivot.rotation.z = Math.cos(time * 1.55 + bn.phase) * 0.07;
      }
      for (const st of steamPuffs) {
        const u = ((time * 0.42 + st.phase) % 1);
        st.mesh.position.y = 1.28 + u * 1.15;
        st.mesh.position.x = st.bx + Math.sin(time * 1.4 + st.phase * 4) * 0.14 * u;
        st.mesh.position.z = st.bz + Math.cos(time * 1.1 + st.phase * 3) * 0.12 * u;
        const sc = 0.65 + u * 1.15;
        st.mesh.scale.setScalar(sc);
      }
    }
  };
}

function makeWillowCurtainTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  // Paint 7 delicate curving willow shoots covered in slender tapered emerald-gold leaflets
  const strands = [30, 62, 95, 128, 162, 195, 226];
  strands.forEach((sx, sIdx) => {
    const len = 185 + (sIdx % 3) * 26;
    const sway = ((sIdx % 2) ? 1 : -1) * (10 + (sIdx % 3) * 5);
    g.strokeStyle = 'rgba(84,104,54,0.85)';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(sx, 0);
    g.quadraticCurveTo(sx + sway * 0.5, len * 0.55, sx + sway, len);
    g.stroke();
    // Tiny paired willow leaves along each slender vine
    for (let y = 8; y < len - 4; y += 8) {
      const t = y / len;
      const cx = sx + sway * (t * t * 0.6 + t * 0.4);
      const colors = ['#4e763c', '#648f48', '#80a854', '#98b65c'];
      for (const side of [-1, 1]) {
        const leafLen = 9 + ((y + sIdx * 5) % 6);
        g.save();
        g.translate(cx, y);
        g.rotate(side * (0.42 + (y % 5) * 0.05));
        g.fillStyle = colors[(y + sIdx + (side > 0 ? 1 : 0)) % colors.length];
        g.beginPath();
        g.ellipse(side * leafLen * 0.45, leafLen * 0.28, leafLen * 0.55, 2.3, side * 0.35, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeBotanicalBoughTexture(THREE, kind) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  const palettes = {
    willow: ['#3b6331', '#4f7d3e', '#6d9b4d', '#93b65f'],
    plum:   ['#8a2e3e', '#b54558', '#d96e7f', '#f4b3bd'],
    maple:  ['#7e2418', '#a83820', '#cf5628', '#e6883c']
  };
  const pal = palettes[kind] || palettes.willow;
  let seed = kind === 'plum' ? 409 : kind === 'maple' ? 827 : 193;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };

  // Fine dark inner twigs for authentic Song botanical brushwork
  g.strokeStyle = 'rgba(66,48,36,0.72)';
  g.lineWidth = 3;
  for (let b = 0; b < 5; b++) {
    const ang = -Math.PI * 0.5 + (b - 2) * 0.42;
    g.beginPath();
    g.moveTo(128, 225);
    g.quadraticCurveTo(128 + Math.cos(ang) * 55, 160, 128 + Math.cos(ang) * 95, 120 + Math.sin(ang) * 65);
    g.stroke();
  }
  const count = kind === 'plum' ? 115 : 145;
  for (let i = 0; i < count; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 94;
    const x = 128 + Math.cos(ang) * rad;
    const y = 124 + Math.sin(ang) * rad * 0.86;
    const tone = pal[Math.floor(rand() * pal.length)];
    g.fillStyle = tone;
    if (kind === 'plum') {
      // Five-petal plum blossom clusters
      const r = 4.2 + rand() * 4.5;
      for (let p = 0; p < 5; p++) {
        const pa = p * Math.PI * 0.4 + rand();
        g.beginPath();
        g.arc(x + Math.cos(pa) * r * 0.52, y + Math.sin(pa) * r * 0.52, r * 0.46, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#fae5a2';
      g.beginPath();
      g.arc(x, y, 1.5, 0, Math.PI * 2);
      g.fill();
    } else if (kind === 'maple') {
      const sz = 7 + rand() * 8;
      g.save();
      g.translate(x, y);
      g.rotate(rand() * Math.PI * 2);
      g.beginPath();
      for (let p = 0; p < 5; p++) {
        const pa = -Math.PI * 0.8 + p * 0.4;
        g.lineTo(Math.cos(pa) * sz, Math.sin(pa) * sz);
        g.lineTo(Math.cos(pa + 0.2) * sz * 0.4, Math.sin(pa + 0.2) * sz * 0.4);
      }
      g.closePath();
      g.fill();
      g.restore();
    } else {
      g.save();
      g.translate(x, y);
      g.rotate(rand() * Math.PI);
      g.beginPath();
      g.ellipse(0, 0, 9 + rand() * 7, 2.8 + rand() * 1.4, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeBotanicalMaterial(THREE, map, tint = 0xffffff, key = 'bough') {
  const mat = new THREE.MeshStandardMaterial({
    map, color: tint, alphaTest: 0.30, roughness: 0.84, metalness: 0.0, side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.20;');
  };
  mat.customProgramCacheKey = () => `sansi-town-botanical-${key}-v1`;
  return mat;
}

export function buildTownAmbience(b, a) {
  const { THREE, M, at, B, C, S } = b;
  const root = a.root;
  const boats = [];
  const willows = [];
  const riverLanterns = [];

  const plasterM = new THREE.MeshStandardMaterial({ color: 0xe9e1cf, roughness: 0.90 });
  const tileM = new THREE.MeshStandardMaterial({ color: 0x323b3e, roughness: 0.72, metalness: 0.08 });
  const willowBarkM = new THREE.MeshStandardMaterial({ color: 0x564637, roughness: 0.94 });
  const willowBoughM = makeBotanicalMaterial(THREE, makeBotanicalBoughTexture(THREE, 'willow'), 0xeef5df, 'willow-bough');
  const willowCurtainM = makeBotanicalMaterial(THREE, makeWillowCurtainTexture(THREE), 0xf0f6e2, 'willow-curtain');
  const plumBlossomM = makeBotanicalMaterial(THREE, makeBotanicalBoughTexture(THREE, 'plum'), 0xfff2f4, 'plum');
  const mapleLeafM = makeBotanicalMaterial(THREE, makeBotanicalBoughTexture(THREE, 'maple'), 0xffede0, 'maple');
  const taihuRockM = new THREE.MeshStandardMaterial({ color: 0x777974, roughness: 0.92 });
  const bambooM = new THREE.MeshStandardMaterial({ color: 0x8f824e, roughness: 0.84 });
  const lotusLeafM = new THREE.MeshStandardMaterial({ color: 0x3f6b3e, roughness: 0.72, side: THREE.DoubleSide });
  const lotusFlowerM = new THREE.MeshStandardMaterial({ color: 0xf0a6b3, roughness: 0.65 });
  const boatHullM = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.84 });
  const boatCanopyM = new THREE.MeshStandardMaterial({ color: 0x26292b, roughness: 0.76, side: THREE.DoubleSide });
  const warmGlowM = new THREE.MeshStandardMaterial({
    color: 0xffe29e, emissive: 0xffa838, emissiveIntensity: 0.82, roughness: 0.40
  });
  const leafCarpetM = new THREE.MeshStandardMaterial({ color: 0xc8a33a, roughness: 0.95 });

  function addBotanicalCluster(parent, mat, x, y, z, size) {
    const geo = new THREE.PlaneGeometry(size, size);
    for (let k = 0; k < 3; k++) {
      const card = new THREE.Mesh(geo, mat);
      card.position.set(x, y, z);
      card.rotation.set(k === 2 ? Math.PI * 0.36 : 0.14 * (k - 0.5), k * Math.PI / 3, 0);
      parent.add(card);
    }
  }

  // 1. Painterly weeping willows (垂柳) rooted on mossy stone ledges at the canal's water edge,
  // arching gracefully over the water with delicate feathery alpha-cutout curtains.
  function weepingWillow(x, z, leanDir, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, -0.95, z);
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 * scale, 1), taihuRockM);
    stone.scale.set(1.3, 0.6, 0.95);
    stone.position.y = 0.15;
    g.add(stone);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, 0),
      new THREE.Vector3(0.12 * scale, 1.5 * scale, leanDir * 0.48 * scale),
      new THREE.Vector3(-0.08 * scale, 3.1 * scale, leanDir * 1.15 * scale),
      new THREE.Vector3(0.05 * scale, 4.15 * scale, leanDir * 1.60 * scale)
    ]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.18 * scale, 7, false), willowBarkM);
    trunk.castShadow = true;
    g.add(trunk);

    const canopyPivot = new THREE.Group();
    canopyPivot.position.set(0.05 * scale, 4.0 * scale, leanDir * 1.50 * scale);
    g.add(canopyPivot);
    // Secondary arching wooden boughs
    for (let i = 0; i < 4; i++) {
      const ang = i * Math.PI * 0.5 + x * 0.15;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * scale, 0.09 * scale, 1.35 * scale, 6), willowBarkM);
      limb.position.set(Math.cos(ang) * 0.45 * scale, 0.22 * scale, Math.sin(ang) * 0.45 * scale);
      limb.rotation.z = -Math.cos(ang) * 0.72;
      limb.rotation.x = Math.sin(ang) * 0.72;
      canopyPivot.add(limb);
    }
    // Airy feathery alpha-cutout willow crown clusters
    for (let i = 0; i < 6; i++) {
      const ang = i * Math.PI / 3 + x * 0.13;
      const rad = (i === 0 ? 0.15 : 0.95 + (i % 2) * 0.42) * scale;
      addBotanicalCluster(canopyPivot, willowBoughM, Math.cos(ang) * rad, (0.35 + (i % 2) * 0.42) * scale, Math.sin(ang) * rad, (1.85 + (i % 2) * 0.45) * scale);
    }
    // Graceful translucent cascading willow vine curtains dipping over the water
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + x * 0.2;
      const rad = (0.75 + (i % 3) * 0.46) * scale;
      const w = (1.15 + (i % 2) * 0.35) * scale;
      const len = (2.2 + (i % 3) * 0.48) * scale;
      const frondGeo = new THREE.PlaneGeometry(w, len);
      frondGeo.translate(0, -len * 0.48, 0);
      const frond = new THREE.Mesh(frondGeo, willowCurtainM);
      frond.position.set(Math.cos(ang) * rad, 0.18 * scale, Math.sin(ang) * rad);
      frond.rotation.y = ang + 0.5;
      canopyPivot.add(frond);
    }
    root.add(g);
    willows.push({ pivot: canopyPivot, phase: x * 0.23 + z * 0.31 });
  }

  for (const [wx, wz, lean, sc] of [
    [-34, -4.35, -1, 1.05], [-19, -9.65, 1, 1.12], [-10.5, -4.35, -1, 0.96],
    [12.5, -9.65, 1, 1.08], [24.5, -4.35, -1, 1.02], [48, -9.65, 1, 1.10]
  ]) {
    weepingWillow(wx, wz, lean, sc);
  }

  // 2. Two moored black-awning Jiangnan wooden sampans (乌篷小舟) bobbing on the canal
  function mooredSampan(x, z, yaw) {
    const g = new THREE.Group();
    g.position.set(x, -0.86, z);
    g.rotation.y = yaw;
    // Tapered wooden hull built from curved profile
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.52, 4.6, 10, 1, false), boatHullM);
    hull.rotation.z = Math.PI / 2;
    hull.scale.set(0.52, 1.0, 1.08);
    hull.position.y = 0.08;
    hull.castShadow = true;
    g.add(hull);
    // Deck planks
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 1.16), M.wood);
    deck.position.y = 0.28;
    g.add(deck);
    // Iconic arched black-woven bamboo awning (乌篷)
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 2.05, 12, 1, true, 0, Math.PI),
      boatCanopyM
    );
    canopy.rotation.z = Math.PI / 2;
    canopy.position.set(-0.1, 0.30, 0);
    canopy.castShadow = true;
    g.add(canopy);
    // Curved bamboo awning ribs
    for (const rx of [-0.95, 0, 0.95]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.025, 6, 14, Math.PI), bambooM);
      rib.rotation.y = Math.PI / 2;
      rib.position.set(rx, 0.30, 0);
      g.add(rib);
    }
    // Warm bow lantern & stern sculling oar
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.78, 6), M.woodDark);
    pole.position.set(1.85, 0.64, 0);
    g.add(pole);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), warmGlowM);
    lantern.scale.set(1, 1.25, 1);
    lantern.position.set(1.85, 0.96, 0);
    g.add(lantern);
    const oar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.14), M.wood);
    oar.position.set(-1.7, 0.42, 0.42);
    oar.rotation.y = 0.32;
    oar.rotation.z = -0.14;
    g.add(oar);
    root.add(g);
    boats.push({ mesh: g, baseY: -0.86, baseYaw: yaw, phase: x * 0.31 });
  }
  mooredSampan(-22, -7.1, 0.14);
  mooredSampan(17.5, -6.9, -0.18 + Math.PI);

  // Floating lotus pads, blossoms & warm river lanterns (睡莲 + 河灯)
  const lotusGeo = new THREE.CircleGeometry(0.28, 12);
  lotusGeo.rotateX(-Math.PI / 2);
  for (const [lx, lz, hasFlower] of [
    [-29, -6.2, true], [-27.8, -7.8, false], [-14.5, -5.8, true], [-13.2, -6.6, false],
    [9.8, -7.9, true], [11.2, -6.2, false], [26.8, -7.6, true], [28.1, -6.3, false], [47.2, -6.8, true]
  ]) {
    const pad = new THREE.Mesh(lotusGeo, lotusLeafM);
    pad.position.set(lx, -0.86, lz);
    pad.scale.setScalar(0.85 + Math.abs(Math.sin(lx)) * 0.55);
    root.add(pad);
    if (hasFlower) {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 6), lotusFlowerM);
      fl.position.set(lx, -0.78, lz);
      fl.rotation.x = Math.PI;
      root.add(fl);
    }
  }
  for (const [fx, fz] of [[-16.5, -7.2], [-7.8, -6.5], [10.4, -6.8], [22.5, -7.5], [32.2, -6.9]]) {
    const rl = new THREE.Group();
    rl.position.set(fx, -0.84, fz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.05, 8), M.wood);
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 8), warmGlowM);
    bulb.position.y = 0.10;
    rl.add(base, bulb);
    root.add(rl);
    riverLanterns.push({ mesh: rl, bx: fx, bz: fz, phase: fx * 0.43 });
  }

  // 3. Compact carved lantern finials seated cleanly atop both stone bridge corner piers
  for (const bx of [0, 40]) {
    for (const sx of [-3.9, 3.9]) for (const sz of [-12.6, -1.4]) {
      at(bx + sx, 1.48, sz);
      B(0.32, 0.10, 0.32, 0, 0, 0, M.ashlar, false);
      for (const px of [-0.11, 0.11]) for (const pz of [-0.11, 0.11]) B(0.035, 0.42, 0.035, px, 0.10, pz, M.woodDark, false);
      B(0.20, 0.34, 0.20, 0, 0.14, 0, warmGlowM, false);
      B(0.46, 0.08, 0.46, 0, 0.52, 0, tileM, false);
      C(0.05, 0.18, 0.16, 0, 0.60, 0, tileM, false, 4);
    }
  }

  // 4. Whitewashed Jiangnan courtyard screen walls (粉墙黛瓦花窗照壁) breaking up empty grass lawns
  function gardenScreenWall(x, z, rotY, len = 8.5) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const base = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.36, 0.44), M.ashlar);
    base.position.y = 0.18;
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 2.35, 0.32), plasterM);
    body.position.y = 1.50;
    body.castShadow = true;
    body.receiveShadow = true;
    // Curved dark-tile roof coping (黛瓦压顶)
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.45, 0.16, 0.66), tileM);
    cap.position.y = 2.74;
    cap.castShadow = true;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(len + 0.52, 0.14, 0.22), tileM);
    ridge.position.y = 2.88;
    g.add(base, body, cap, ridge);
    // Decorative round flower window frame (花窗)
    const winRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 8, 18), M.woodDark);
    winRing.position.set(0, 1.58, 0);
    g.add(winRing);
    for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.36), M.woodDark);
      bar.position.set(0, 1.58, 0);
      bar.rotation.z = a;
      g.add(bar);
    }
    root.add(g);
  }
  // Placed strictly inside empty lawn voids away from every street & yard doorway
  gardenScreenWall(-24, 43.5, 0.12, 9.5);
  gardenScreenWall(25.5, 43.8, -0.15, 9.0);
  gardenScreenWall(40.5, -24, Math.PI * 0.48, 8.5);
  gardenScreenWall(-41.5, 10, Math.PI * 0.52, 8.0);

  // 5. Ornamental flowering red-plum (红梅) & autumn maple (红枫) trees with gnarled boughs
  // and airy alpha-cutout botanical foliage cards + Taihu rockeries
  function ornamentalTree(x, z, mat, h = 4.6) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.14 * Math.sin(x), h * 0.28, 0.1 * Math.cos(z)),
      new THREE.Vector3(-0.08 * Math.cos(x), h * 0.54, 0.12 * Math.sin(x))
    ]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.16, 7, false), willowBarkM);
    trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 4; i++) {
      const ang = i * Math.PI * 0.5 + z * 0.15;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, 1.4, 6), willowBarkM);
      limb.position.set(Math.cos(ang) * 0.45, h * 0.56, Math.sin(ang) * 0.45);
      limb.rotation.z = -Math.cos(ang) * 0.65;
      limb.rotation.x = Math.sin(ang) * 0.65;
      g.add(limb);
    }
    for (let i = 0; i < 6; i++) {
      const ang = i * 1.05 + z * 0.1;
      const rad = i === 0 ? 0.12 : 0.85 + (i % 2) * 0.45;
      addBotanicalCluster(g, mat, Math.cos(ang) * rad, h * 0.58 + (i % 3) * 0.42, Math.sin(ang) * rad, 1.95 + (i % 2) * 0.48);
    }
    root.add(g);
  }
  function taihuRockery(x, z, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    for (const [rx, ry, rz, sx, sy, sz] of [
      [0, 0.75, 0, 0.9, 1.45, 0.75], [-0.85, 0.45, 0.32, 0.72, 0.85, 0.65], [0.82, 0.52, -0.25, 0.68, 1.02, 0.62]
    ]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 * scale, 1), taihuRockM);
      rock.scale.set(sx, sy, sz);
      rock.position.set(rx * scale, ry * scale, rz * scale);
      rock.rotation.set(rx * 0.5, rz * 0.8, 0.2);
      rock.castShadow = true;
      rock.receiveShadow = true;
      g.add(rock);
    }
    root.add(g);
  }

  ornamentalTree(-21.5, 40.2, plumBlossomM, 4.8);
  ornamentalTree(22.5, 41.2, mapleLeafM, 5.2);
  ornamentalTree(38.5, 11.5, plumBlossomM, 4.9);
  ornamentalTree(37.5, -21.5, mapleLeafM, 5.1);
  ornamentalTree(-38.5, -45.5, mapleLeafM, 5.4);
  ornamentalTree(-37.5, 15.5, plumBlossomM, 4.6);

  taihuRockery(-26.5, 39.5, 1.15);
  taihuRockery(28.5, 39.8, 1.05);
  taihuRockery(37.8, -28.5, 1.1);
  taihuRockery(-39.5, 6.2, 1.0);

  // 6. Ancient mossy village stone well (青石古井) + timber tea-drying trestles (晒茶竹匾)
  at(17.5, 0, 38.5);
  C(0.76, 0.84, 0.72, 0, 0, 0, M.ashlar, false, 12);
  C(0.56, 0.56, 0.08, 0, 0.65, 0, M.water, false, 12);
  for (const sx of [-0.72, 0.72]) C(0.06, 0.075, 2.05, sx, 0.1, 0, M.woodDark, false, 8);
  B(1.85, 0.10, 0.10, 0, 2.08, 0, M.woodDark, false);
  B(2.2, 0.12, 1.3, 0, 2.25, 0, tileM, false);

  for (const [tx, tz, yaw] of [[24.5, 34.5, 0.32], [-19.5, 36.2, -0.28]]) {
    const rack = new THREE.Group();
    rack.position.set(tx, 0, tz);
    rack.rotation.y = yaw;
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.35, 0.35]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), M.woodDark);
      leg.position.set(sx, 0.39, sz);
      leg.castShadow = true;
      rack.add(leg);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.95), bambooM);
    top.position.y = 0.81;
    top.castShadow = true;
    rack.add(top);
    for (const cx of [-0.55, 0.55]) {
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.06, 16), bambooM);
      tray.position.set(cx, 0.87, 0);
      const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.025, 14), M.leaf);
      tea.position.set(cx, 0.91, 0);
      rack.add(tray, tea);
    }
    root.add(rack);
  }

  // 7. Dappled golden fallen ginkgo leaf carpets beneath town ginkgo trees
  const carpetGeo = new THREE.CircleGeometry(1, 14);
  carpetGeo.rotateX(-Math.PI / 2);
  for (const [gx, gz, rad] of [[-9, 10, 2.6], [8.8, 20, 2.4], [31, 30, 3.6], [-38, 39, 3.8], [28, -48, 3.8], [-25, -48, 3.4]]) {
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3 + gx * 0.2;
      const d = rad * (0.25 + (k % 3) * 0.24);
      const patch = new THREE.Mesh(carpetGeo, leafCarpetM);
      patch.position.set(gx + Math.cos(a) * d, 0.014, gz + Math.sin(a) * d);
      patch.scale.set(0.7 + (k % 3) * 0.45, 1, 0.6 + ((k + 1) % 3) * 0.4);
      patch.rotation.y = a;
      root.add(patch);
    }
  }

  let elapsed = 0;
  return {
    update(dt) {
      elapsed += Math.min(0.05, Math.max(0, dt || 0));
      for (const w of willows) {
        w.pivot.rotation.z = Math.sin(elapsed * 1.15 + w.phase) * 0.045;
        w.pivot.rotation.x = Math.cos(elapsed * 0.9 + w.phase) * 0.032;
      }
      for (const bItem of boats) {
        bItem.mesh.position.y = bItem.baseY + Math.sin(elapsed * 1.45 + bItem.phase) * 0.035;
        bItem.mesh.rotation.z = Math.sin(elapsed * 1.1 + bItem.phase) * 0.024;
        bItem.mesh.rotation.x = Math.cos(elapsed * 0.85 + bItem.phase) * 0.015;
      }
      for (const rl of riverLanterns) {
        rl.mesh.position.y = -0.84 + Math.sin(elapsed * 1.9 + rl.phase) * 0.022;
        rl.mesh.position.x = rl.bx + Math.sin(elapsed * 0.5 + rl.phase) * 0.14;
      }
    }
  };
}
