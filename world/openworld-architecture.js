// Next-gen open-world architectural, botanical & streetscape upgrader:
// 1. Replaces flat whitebox roofs on all true enclosed halls with authentic curved Chinese
//    swept-eave hip roofs (歇山/重檐庑殿飞檐翘角), gilded ridges & corner finials (吻兽),
//    perimeter timber colonnades (廊柱), polychrome cornice friezes, and iron-rod hanging lanterns.
// 2. Excludes open-air docks/piers/terraces/pools (埠头/栈桥/静池/崖台/栈道) from roof caps and
//    instead dresses them with stone balustrades, timber pilings & warm dockside lanterns!
// 3. Replaces sparse low-poly cone massing with 3,000+ GPU-instanced multi-tier Chinese trees
//    using high-res painted alpha-cutout botanical foliage sprites with GPU wind sway & sun SSS,
//    plus 900+ riverbank reeds/shrubs and 240+ craggy cliff boulders.
// 4. Adds bustling Chinese streetlife: timber market stalls with cloth awnings, GPU wind-fluttering
//    silk banners (酒旗/茶幌/镖旗), and stone lantern posts along the grand bridges.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Open-air structures in the world GLB that MUST NEVER receive an enclosed roof!
export const NON_ROOFED_STRUCT_RE = /埠头|栈桥|静池|崖台|栈道|演武坪|拳坪|圣火坛|露天会场|码头|水窖|密道口|牌坊|洞门|台基|石阶|审查台|选角台/i;

function hash2(a, b, seed = 31) {
  let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function isRoofedHall(spec) {
  if (!spec) return false;
  if (NON_ROOFED_STRUCT_RE.test(spec.path || '')) return false;
  const w = spec.x1 - spec.x0;
  const d = spec.z1 - spec.z0;
  const h = spec.y1 - spec.y0;
  if (w < 3.2 || d < 3.2 || h < 2.2) return false;
  // Never roof sunken underwater footings (riverside buildings sit above y = -2.2)
  if (spec.y1 < -2.2) return false;
  return true;
}

// Pure geometry builder for a curved concave Chinese swept-eave hip roof with upturned corners (飞檐翘角).
export function createSweptRoofGeometry(THREE, width, depth, rise, cornerLift = 0.72) {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const minHalf = Math.max(0.5, Math.min(hw, hd));
  const nx = Math.max(6, Math.min(16, Math.round(width / 3.2) * 2));
  const nz = Math.max(6, Math.min(16, Math.round(depth / 3.2) * 2));

  const evalY = (x, z) => {
    const edgeDist = Math.min(hw - Math.abs(x), hd - Math.abs(z));
    const t = clamp(edgeDist / minHalf, 0, 1);
    const corner = (Math.abs(x) / hw) * (Math.abs(z) / hd);
    return rise * Math.pow(t, 1.48) + cornerLift * Math.pow(corner, 3.6);
  };

  const pos = [], nrm = [], uv = [];
  const pushV = (x, z, hip) => {
    const y = evalY(x, z);
    const e = 0.08;
    const dx = (evalY(x + e, z) - evalY(x - e, z)) / (2 * e);
    const dz = (evalY(x, z + e) - evalY(x, z - e)) / (2 * e);
    const len = Math.hypot(dx, 1, dz) || 1;
    pos.push(x, y, z);
    nrm.push(-dx / len, 1 / len, -dz / len);
    if (hip) uv.push(z * 0.6, (hw - Math.abs(x)) * 0.75);
    else uv.push(x * 0.6, (hd - Math.abs(z)) * 0.75);
  };

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x0 = -hw + (i * width) / nx, x1 = x0 + width / nx;
      const z0 = -hd + (j * depth) / nz, z1 = z0 + depth / nz;
      const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
      const hip = (hw - Math.abs(cx)) < (hd - Math.abs(cz));
      pushV(x0, z0, hip); pushV(x0, z1, hip); pushV(x1, z0, hip);
      pushV(x1, z0, hip); pushV(x0, z1, hip); pushV(x1, z1, hip);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function mergeNonIndexed(THREE, geos) {
  let totalVerts = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    totalVerts += g.index ? g.index.count : pos.count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const nrmArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  let off = 0;
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    const p = ng.attributes.position;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    const n = ng.attributes.normal;
    const u = ng.attributes.uv;
    posArr.set(p.array, off * 3);
    nrmArr.set(n.array, off * 3);
    if (u) uvArr.set(u.array, off * 2);
    off += p.count;
    if (ng !== g) ng.dispose();
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return merged;
}

export function classifyHallStyle(path = '') {
  if (/武当|wudang-campus|峨眉|emei-campus/i.test(path)) return 'jade';
  if (/少林|temple-campus|石灯院|ming-campus|财神/i.test(path)) return 'temple';
  return 'slate';
}

// Build batched authentic swept-eave roofs, gilded ridges, verandah timber pillars,
// deep bedrock Sumero stone podiums, mountain terrace retaining walls & iron-rod hanging lanterns.
export function buildSweptChineseArchitecture(THREE, root, buildings, materials, openTerraces = [], terraceSlabs = []) {
  const roofBuckets = { temple: [], jade: [], slate: [] };
  const ridgeGeos = [];
  const timberGeos = [];
  const baseGeos = [];
  const riprapGeos = [];
  let siteRepairWalls = 0;
  let siteRepairSteps = 0;
  let siteRepairRiprap = 0;
  const lanternSpots = [];
  let upgradedCount = 0;

  for (const b of buildings) {
    if (!isRoofedHall(b)) continue;
    upgradedCount++;
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    const h = b.y1 - b.y0;

    const style = classifyHallStyle(b.path);
    const eaveOverhang = clamp(Math.min(w, d) * 0.22, 1.35, 3.0);
    const rw = w + eaveOverhang * 2;
    const rd = d + eaveOverhang * 2;
    const rise = clamp(Math.min(rw, rd) * 0.28, 1.55, 4.6);
    const lift = clamp(eaveOverhang * 0.36, 0.52, 1.15);
    const roofY = b.y1 - 0.12;
    const isGrand = h >= 5.6 && Math.min(w, d) >= 9.0;

    // Primary curved swept-eave hip roof (歇山/庑殿)
    const mainRoof = createSweptRoofGeometry(THREE, rw, rd, rise, lift);
    mainRoof.translate(cx, roofY, cz);
    roofBuckets[style].push(mainRoof);

    // Helper: sculpted 3-part curved dragon-tail Chiwen finial (鸱吻) instead of flat cube!
    const addChiwen = (fx, fy, fz, axisX, dirSign, sc = 1.0) => {
      const base = new THREE.BoxGeometry(0.36 * sc, 0.42 * sc, 0.32 * sc);
      base.translate(fx, fy + 0.20 * sc, fz);
      ridgeGeos.push(base);
      const neck = new THREE.BoxGeometry(0.28 * sc, 0.48 * sc, 0.24 * sc);
      neck.rotateZ(axisX ? -dirSign * 0.26 : 0);
      neck.rotateX(axisX ? 0 : dirSign * 0.26);
      neck.translate(
        fx + (axisX ? dirSign * 0.10 * sc : 0),
        fy + 0.56 * sc,
        fz + (axisX ? 0 : dirSign * 0.10 * sc)
      );
      ridgeGeos.push(neck);
      const crest = new THREE.BoxGeometry(0.34 * sc, 0.30 * sc, 0.20 * sc);
      crest.rotateZ(axisX ? dirSign * 0.48 : 0);
      crest.rotateX(axisX ? 0 : -dirSign * 0.48);
      crest.translate(
        fx + (axisX ? -dirSign * 0.06 * sc : 0),
        fy + 0.88 * sc,
        fz + (axisX ? 0 : -dirSign * 0.06 * sc)
      );
      ridgeGeos.push(crest);
    };

    if (isGrand) {
      const uw = w * 0.68, ud = d * 0.68, uy = roofY + rise * 0.58;
      const upperRise = rise * 0.72;
      const upperRoof = createSweptRoofGeometry(THREE, uw + 2.4, ud + 2.4, upperRise, lift * 0.85);
      upperRoof.translate(cx, uy + 0.9, cz);
      roofBuckets[style].push(upperRoof);

      const frieze = new THREE.BoxGeometry(uw, 1.05, ud);
      frieze.translate(cx, uy + 0.42, cz);
      timberGeos.push(frieze);

      const topY = uy + 0.9 + upperRise;
      const ridgeLen = Math.max(0.8, Math.abs(uw - ud) + 1.2);
      const axisX = uw >= ud;
      const ridge = axisX
        ? new THREE.BoxGeometry(ridgeLen, 0.42, 0.36)
        : new THREE.BoxGeometry(0.36, 0.42, ridgeLen);
      ridge.translate(cx, topY + 0.08, cz);
      ridgeGeos.push(ridge);

      for (const s of [-1, 1]) {
        addChiwen(
          cx + (axisX ? s * (ridgeLen * 0.5) : 0),
          topY + 0.14,
          cz + (axisX ? 0 : s * (ridgeLen * 0.5)),
          axisX, s, 1.15
        );
      }
    } else {
      const topY = roofY + rise;
      const ridgeLen = Math.max(0.8, Math.abs(rw - rd) + 0.6);
      const axisX = rw >= rd;
      const ridge = axisX
        ? new THREE.BoxGeometry(ridgeLen, 0.34, 0.30)
        : new THREE.BoxGeometry(0.30, 0.34, ridgeLen);
      ridge.translate(cx, topY + 0.06, cz);
      ridgeGeos.push(ridge);

      for (const s of [-1, 1]) {
        addChiwen(
          cx + (axisX ? s * (ridgeLen * 0.5) : 0),
          topY + 0.10,
          cz + (axisX ? 0 : s * (ridgeLen * 0.5)),
          axisX, s, 0.88
        );
      }
    }

    // Perimeter wooden eave fascia + 3D cantilevered Dougong corbel bracket rhythm (斗拱出挑)
    const beam = new THREE.BoxGeometry(w + 0.9, 0.46, d + 0.9);
    beam.translate(cx, roofY - 0.16, cz);
    timberGeos.push(beam);

    const addDougongCorbel = (dx, dz, outX, outZ) => {
      const block1 = new THREE.BoxGeometry(0.42, 0.24, 0.42);
      block1.translate(dx, roofY - 0.40, dz);
      timberGeos.push(block1);
      const arm = new THREE.BoxGeometry(outX ? 0.96 : 0.30, 0.20, outZ ? 0.96 : 0.30);
      arm.translate(dx + outX * 0.28, roofY - 0.16, dz + outZ * 0.28);
      timberGeos.push(arm);
    };
    const dgNx = clamp(Math.round(w / 3.4), 2, 7);
    const dgNz = clamp(Math.round(d / 3.4), 2, 6);
    for (let i = 0; i <= dgNx; i++) {
      const dx = cx - w * 0.46 + (i / dgNx) * (w * 0.92);
      addDougongCorbel(dx, cz + d * 0.5 + 0.34, 0, 1);
      addDougongCorbel(dx, cz - d * 0.5 - 0.34, 0, -1);
    }
    for (let j = 1; j < dgNz; j++) {
      const dz = cz - d * 0.46 + (j / dgNz) * (d * 0.92);
      addDougongCorbel(cx + w * 0.5 + 0.34, dz, 1, 0);
      addDougongCorbel(cx - w * 0.5 - 0.34, dz, -1, 0);
    }

    // 3D Carved Palace Portal Frame, Threshold Steps & Gilded Lintel Plaque (殿门浮雕与匾额)
    if (Math.min(w, d) >= 5.2 && h >= 3.2 && b.y1 >= 0.4) {
      const frontAlongZ = w >= d;
      const doorW = clamp((frontAlongZ ? w : d) * 0.26, 2.0, 4.2);
      const doorH = clamp(h * 0.56, 2.3, 3.8);
      for (const s of [-1, 1]) {
        const px = frontAlongZ ? cx : cx + s * (w * 0.5 + 0.14);
        const pz = frontAlongZ ? cz + s * (d * 0.5 + 0.14) : cz;
        // Carved timber lintel beam + twin door jamb posts
        const lintel = frontAlongZ
          ? new THREE.BoxGeometry(doorW + 0.65, 0.34, 0.36)
          : new THREE.BoxGeometry(0.36, 0.34, doorW + 0.65);
        lintel.translate(px, b.y0 + doorH + 0.24, pz);
        timberGeos.push(lintel);
        for (const ds of [-1, 1]) {
          const jamb = new THREE.BoxGeometry(0.28, doorH, 0.32);
          jamb.translate(
            px + (frontAlongZ ? ds * (doorW * 0.5) : 0),
            b.y0 + doorH * 0.5 + 0.15,
            pz + (frontAlongZ ? 0 : ds * (doorW * 0.5))
          );
          timberGeos.push(jamb);
        }
        // Gilded horizontal entrance plaque perched above the palace portal
        const plaqueBox = frontAlongZ
          ? new THREE.BoxGeometry(Math.min(doorW * 0.85, 2.8), 0.72, 0.16)
          : new THREE.BoxGeometry(0.16, 0.72, Math.min(doorW * 0.85, 2.8));
        plaqueBox.translate(
          px + (frontAlongZ ? 0 : s * 0.22),
          b.y0 + doorH + 0.82,
          pz + (frontAlongZ ? s * 0.22 : 0)
        );
        ridgeGeos.push(plaqueBox);
        // Stone threshold landing step protruding outside doorway
        const step = frontAlongZ
          ? new THREE.BoxGeometry(doorW + 1.1, 0.34, 1.05)
          : new THREE.BoxGeometry(1.05, 0.34, doorW + 1.1);
        step.translate(
          px + (frontAlongZ ? 0 : s * 0.45),
          b.y0 + 0.17,
          pz + (frontAlongZ ? s * 0.45 : 0)
        );
        baseGeos.push(step);
      }
    }

    // Deep carved stone Sumero retaining podium anchored 4.6m into bedrock/embankment (ZERO floating hall corners!)
    const repair = b.__siteRepair;
    const supportY = Number.isFinite(repair?.foundationY) ? Math.min(b.y0, repair.foundationY) : b.y0;
    const highAltitudeHall = b.y0 > 18;
    const repairDepth = Math.max(Number(repair?.bedrockDepth) || 0, b.y0 - supportY + 0.8);
    const footingDepth = highAltitudeHall
      ? clamp(Math.max(24, repairDepth), 24, 42)
      : clamp(Math.max(repairDepth, b.y0 < 1.0 ? 3.8 : 4.8), 3.8, 24.0);
    const footing = new THREE.BoxGeometry(w + 1.25, footingDepth, d + 1.25);
    footing.translate(cx, b.y0 - footingDepth * 0.5 + 0.16, cz);
    baseGeos.push(footing);

    // Site repair annotations come from the four-corner terrain audit.  Build
    // the requested retaining wall, riprap toe and a short stone stair flight
    // into the same merged masonry draw call so steep halls visibly meet the
    // rock bed instead of relying on metadata alone.
    if (repair?.retainingWall) {
      const wallHeight = clamp(repair.retainingWallHeight || 1.2, 1.2, 18.0);
      const wallRepairDepth = Math.max(Number(repair.bedrockDepth) || 0, b.y0 - supportY + 1.2);
      const wallDepth = highAltitudeHall
        ? clamp(Math.max(24, wallRepairDepth), 24, 42)
        : clamp(Math.max(wallRepairDepth, wallHeight + 1.2), 2.4, 24.0);
      const wallY = b.y0 - wallDepth * 0.5 + 0.08;
      const wallThickness = clamp(Math.min(w, d) * 0.075, 0.34, 0.82);
      const wallDefs = [
        [new THREE.BoxGeometry(w + 1.55, wallDepth, wallThickness), cx, wallY, cz - d * 0.5 - 0.48],
        [new THREE.BoxGeometry(w + 1.55, wallDepth, wallThickness), cx, wallY, cz + d * 0.5 + 0.48],
        [new THREE.BoxGeometry(wallThickness, wallDepth, d + 1.55), cx - w * 0.5 - 0.48, wallY, cz],
        [new THREE.BoxGeometry(wallThickness, wallDepth, d + 1.55), cx + w * 0.5 + 0.48, wallY, cz]
      ];
      for (const [wall, wx, wy, wz] of wallDefs) {
        wall.translate(wx, wy, wz);
        baseGeos.push(wall);
        siteRepairWalls++;
      }

      // A low irregular stone toe reads as loose riprap at the foot of each
      // wall.  The deterministic layout keeps the geometry stable across
      // rebuilds while avoiding a texture or particle-system dependency.
      const riprapRadius = clamp(wallThickness * 0.82, 0.28, 0.62);
      const riprapY = b.y0 - wallDepth + riprapRadius * 0.68;
      const riprapPoints = [
        [cx - w * 0.5, cz - d * 0.5], [cx + w * 0.5, cz - d * 0.5],
        [cx - w * 0.5, cz + d * 0.5], [cx + w * 0.5, cz + d * 0.5],
        [cx, cz - d * 0.5 - 0.52], [cx, cz + d * 0.5 + 0.52]
      ];
      for (const [rx, rz] of riprapPoints) {
        const stone = new THREE.DodecahedronGeometry(riprapRadius, 0);
        stone.scale(1.22, 0.72, 0.96);
        stone.rotateY((Math.abs(rx) + Math.abs(rz)) * 0.17);
        stone.translate(rx, riprapY, rz);
        riprapGeos.push(stone);
        siteRepairRiprap++;
      }

      const stairCount = clamp(Math.round(repair.stairSteps || 1), 3, 18);
      const stairRise = Math.min(wallHeight / stairCount, 0.34);
      const stairDepth = clamp(Math.min(w, d) * 0.07, 0.42, 0.78);
      const stairWidth = clamp(Math.min(w, d) * 0.34, 2.2, 5.8);
      const frontAlongZ = w >= d;
      const stairSide = repair.stairSide || (frontAlongZ ? 'south' : 'west');
      const stairSign = stairSide === 'north' || stairSide === 'east' ? 1 : -1;
      for (let stepIndex = 0; stepIndex < stairCount; stepIndex++) {
        const level = stepIndex + 1;
        const step = frontAlongZ
          ? new THREE.BoxGeometry(stairWidth, stairRise * level, stairDepth)
          : new THREE.BoxGeometry(stairDepth, stairRise * level, stairWidth);
        const offset = (stepIndex + 0.5) * stairDepth;
        step.translate(
          frontAlongZ ? cx : cx + stairSign * (w * 0.5 + offset),
          b.y0 - stairRise * level * 0.5,
          frontAlongZ ? cz + stairSign * (d * 0.5 + offset) : cz
        );
        baseGeos.push(step);
        siteRepairSteps++;
      }
    }
    // Upper carved marble terrace cornice rim framing the hall footprint
    const plinthPad = new THREE.BoxGeometry(w + 1.55, 0.36, d + 1.55);
    plinthPad.translate(cx, b.y0 + 0.18, cz);
    baseGeos.push(plinthPad);

    // Perimeter verandah colonnade pillars (廊柱) with carved stone bases
    const colH = Math.min(h, 6.2);
    const colY0 = b.y1 - colH;
    const pxOff = w * 0.5 + 0.32;
    const pzOff = d * 0.5 + 0.32;
    const nxP = clamp(Math.round(w / 4.8), 2, 6);
    const nzP = clamp(Math.round(d / 4.8), 2, 5);
    const addPillar = (px, pz) => {
      const col = new THREE.CylinderGeometry(0.18, 0.21, colH, 6);
      col.translate(px, colY0 + colH * 0.5, pz);
      timberGeos.push(col);
      const plinth = new THREE.CylinderGeometry(0.28, 0.32, 0.28, 6);
      plinth.translate(px, colY0 + 0.14, pz);
      baseGeos.push(plinth);
    };
    for (let i = 0; i <= nxP; i++) {
      const px = cx - pxOff + (i / nxP) * (pxOff * 2);
      addPillar(px, cz + pzOff);
      addPillar(px, cz - pzOff);
    }
    for (let j = 1; j < nzP; j++) {
      const pz = cz - pzOff + (j / nzP) * (pzOff * 2);
      addPillar(cx - pxOff, pz);
      addPillar(cx + pxOff, pz);
    }

    // Warm hanging palace lanterns suspended cleanly from the 4 upturned eave corners with iron rods
    if (Math.min(w, d) >= 5.0 && b.y1 >= 0.5) {
      const lx = w * 0.5 + eaveOverhang * 0.50;
      const lz = d * 0.5 + eaveOverhang * 0.50;
      const hwR = rw * 0.5, hdR = rd * 0.5;
      const minHR = Math.max(0.5, Math.min(hwR, hdR));
      const tCorner = clamp(Math.min(hwR - lx, hdR - lz) / minHR, 0, 1);
      const cFactor = (lx / hwR) * (lz / hdR);
      const eaveCornerY = roofY + rise * Math.pow(tCorner, 1.48) + lift * Math.pow(cFactor, 3.6);
      const lanY = eaveCornerY - 0.62;
      const rodH = 0.48;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = cx + sx * lx, pz = cz + sz * lz;
          const rod = new THREE.CylinderGeometry(0.032, 0.032, rodH, 5);
          rod.translate(px, eaveCornerY - rodH * 0.5 + 0.06, pz);
          timberGeos.push(rod);
          const cap = new THREE.CylinderGeometry(0.18, 0.24, 0.08, 6);
          cap.translate(px, lanY + 0.30, pz);
          timberGeos.push(cap);
          lanternSpots.push([px, lanY, pz]);
        }
      }
    }
  }

  // Dress every mountain terrace slab (少林台地/峨眉台地/昆仑雪谷台地) & town canal plaza (三四镇中心广场)
  // with deep carved masonry retaining cliff walls + perimeter carved stone balustrade posts!
  for (const s of terraceSlabs) {
    const w = s.x1 - s.x0, d = s.z1 - s.z0;
    if (w < 6 || d < 6) continue;
    const cx = (s.x0 + s.x1) * 0.5, cz = (s.z0 + s.z1) * 0.5;
    const isCanalPlaza = /三四镇/.test(s.name || '');
    const topY = Number(s.y1) || 0;
    const highAltitudeTerrace = topY > 18;
    const slabBaseY = Number.isFinite(Number(s.y0)) ? Number(s.y0) : topY - (isCanalPlaza ? 4.2 : 9.5);
    const repairDepth = Math.max(0, topY - slabBaseY + 1.2);
    const wallH = isCanalPlaza ? 4.2 : 9.5;
    const wallDepth = highAltitudeTerrace ? clamp(Math.max(24, repairDepth), 24, 42) : wallH;
    // Solid carved granite embankment / mountain retaining wall plunging deep into terrain/riverbed
    const retWall = new THREE.BoxGeometry(w + 0.8, wallDepth, d + 0.8);
    retWall.translate(cx, topY - wallDepth * 0.5 - 0.08, cz);
    baseGeos.push(retWall);
    // Stepped stone cornice coping lip along top edge of retaining wall
    const coping = new THREE.BoxGeometry(w + 1.35, 0.36, d + 1.35);
    coping.translate(cx, s.y1 - 0.14, cz);
    baseGeos.push(coping);
    // Corner carved stone balustrade posts (望柱) on canal embankments & mountain terraces
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.BoxGeometry(0.46, 1.25, 0.46);
        post.translate(cx + sx * (w * 0.5 - 0.15), s.y1 + 0.55, cz + sz * (d * 0.5 - 0.15));
        baseGeos.push(post);
      }
    }
  }

  // Dress open-air docks, cliff terraces & piers with corner posts, railings & warm dockside lanterns!
  for (const t of openTerraces) {
    const w = t.x1 - t.x0, d = t.z1 - t.z0;
    if (w < 3 || d < 3 || w > 60 || d > 60) continue;
    const cx = (t.x0 + t.x1) * 0.5, cz = (t.z0 + t.z1) * 0.5;
    const topY = t.y1;
    const isWaterDock = topY < -1.0;
    if (topY > 18) {
      const baseY = Number.isFinite(Number(t.y0)) ? Number(t.y0) : topY - 9.5;
      const repairDepth = Math.max(0, topY - baseY + 1.2);
      const wallDepth = clamp(Math.max(24, repairDepth), 24, 42);
      const retaining = new THREE.BoxGeometry(w + 0.8, wallDepth, d + 0.8);
      retaining.translate(cx, topY - wallDepth * 0.5 - 0.08, cz);
      baseGeos.push(retaining);
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * (w * 0.46), pz = cz + sz * (d * 0.46);
        const postH = isWaterDock ? 2.6 : 1.35;
        const post = new THREE.CylinderGeometry(0.15, 0.17, postH, 6);
        post.translate(px, topY + postH * 0.5 - (isWaterDock ? 0.8 : 0), pz);
        (isWaterDock ? timberGeos : baseGeos).push(post);
        if (isWaterDock) {
          const arm = new THREE.BoxGeometry(0.55, 0.08, 0.08);
          arm.translate(px - sx * 0.2, topY + 1.65, pz);
          timberGeos.push(arm);
          lanternSpots.push([px - sx * 0.42, topY + 1.34, pz]);
        }
      }
    }
  }

  const archGroup = new THREE.Group();
  archGroup.name = 'openworld-swept-architecture';

  for (const [style, geos] of Object.entries(roofBuckets)) {
    if (!geos.length) continue;
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, geos), materials[style]);
    mesh.name = `openworld-roofs:${style}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    archGroup.add(mesh);
  }
  if (ridgeGeos.length) {
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, ridgeGeos), materials.ridge);
    mesh.name = 'openworld-ridges';
    mesh.castShadow = true;
    archGroup.add(mesh);
  }
  if (timberGeos.length) {
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, timberGeos), materials.timber);
    mesh.name = 'openworld-colonnades';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    archGroup.add(mesh);
  }
  if (baseGeos.length) {
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, baseGeos), materials.stone);
    mesh.name = 'openworld-pillar-bases';
    mesh.receiveShadow = true;
    archGroup.add(mesh);
  }
  if (riprapGeos.length) {
    const mesh = new THREE.Mesh(mergeNonIndexed(THREE, riprapGeos), materials.stone);
    mesh.name = 'openworld-site-repair-riprap';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    archGroup.add(mesh);
  }
  if (lanternSpots.length) {
    const lanGeo = new THREE.SphereGeometry(0.26, 8, 6);
    lanGeo.scale(1, 1.24, 1);
    const lanMat = new THREE.MeshStandardMaterial({
      color: 0xe63b22,
      emissive: 0xff7d28,
      emissiveIntensity: 1.85,
      roughness: 0.42
    });
    const inst = new THREE.InstancedMesh(lanGeo, lanMat, lanternSpots.length);
    inst.name = 'openworld-eave-lanterns';
    const dummy = new THREE.Object3D();
    lanternSpots.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    archGroup.add(inst);
  }

  root.add(archGroup);
  return {
    group: archGroup,
    buildingsUpgraded: upgradedCount,
    siteRepairWalls,
    siteRepairSteps,
    siteRepairRiprap,
    lanterns: lanternSpots.length
  };
}

// High-resolution procedural alpha-cutout botanical foliage cluster sprites (512x512).
// Gives trees & shrubs feathery backlit silhouettes with real sky light filtering through leaves!
const botanicalTexCache = new Map();

export function makeBotanicalLeafTexture(THREE, kind = 'pine') {
  if (botanicalTexCache.has(kind)) return botanicalTexCache.get(kind);
  if (typeof document === 'undefined') return null;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size);

  let seed = kind === 'pine' ? 101 : kind === 'autumn' ? 202 : kind === 'shrub' ? 303 : 404;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Woody central twigs radiating out
  g.strokeStyle = 'rgba(64, 46, 30, 0.92)';
  g.lineCap = 'round';
  for (let b = 0; b < 7; b++) {
    const ang = (b / 7) * Math.PI * 2 + rnd() * 0.4;
    const len = size * (0.24 + rnd() * 0.16);
    g.lineWidth = 2.6 + rnd() * 1.8;
    g.beginPath();
    g.moveTo(size * 0.5, size * 0.54);
    g.quadraticCurveTo(
      size * 0.5 + Math.cos(ang + 0.25) * len * 0.5,
      size * 0.52 + Math.sin(ang + 0.25) * len * 0.5,
      size * 0.5 + Math.cos(ang) * len,
      size * 0.52 + Math.sin(ang) * len
    );
    g.stroke();
  }

  if (kind === 'pine') {
    // Layered Chinese mountain pine needle rosettes
    for (let k = 0; k < 56; k++) {
      const r = Math.pow(rnd(), 0.65) * size * 0.41;
      const a = rnd() * Math.PI * 2;
      const cx = size * 0.5 + Math.cos(a) * r;
      const cy = size * 0.5 + Math.sin(a) * r * 0.92;
      const rad = 14 + rnd() * 16;
      const shade = 0.58 + (1 - cy / size) * 0.52 + (rnd() - 0.5) * 0.22;
      const cr = Math.round(clamp(32 * shade, 14, 96));
      const cg = Math.round(clamp(82 * shade, 36, 158));
      const cb = Math.round(clamp(44 * shade, 18, 86));
      g.strokeStyle = `rgba(${cr},${cg},${cb},0.94)`;
      g.lineWidth = 2.1;
      for (let n = 0; n < 13; n++) {
        const na = (n / 13) * Math.PI * 2 + rnd() * 0.35;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(na) * rad, cy + Math.sin(na) * rad * 0.85);
        g.stroke();
      }
    }
  } else {
    // Broadleaf, autumn maple/ginkgo, or lush flowering shrub clusters
    const count = kind === 'shrub' ? 160 : 210;
    for (let k = 0; k < count; k++) {
      const r = Math.pow(rnd(), 0.62) * size * 0.43;
      const a = rnd() * Math.PI * 2;
      const cx = size * 0.5 + Math.cos(a) * r;
      const cy = size * 0.5 + Math.sin(a) * r * 0.95;
      const rx = (kind === 'shrub' ? 6 : 8) + rnd() * 10;
      const ry = rx * (0.45 + rnd() * 0.3);
      const topLit = clamp(1.15 - cy / size * 0.55 + (rnd() - 0.5) * 0.24, 0.48, 1.35);

      let col;
      if (kind === 'autumn') {
        const pick = rnd();
        if (pick < 0.55) col = [228 * topLit, 166 * topLit, 42 * topLit];
        else if (pick < 0.85) col = [212 * topLit, 92 * topLit, 38 * topLit];
        else col = [178 * topLit, 52 * topLit, 34 * topLit];
      } else if (kind === 'shrub') {
        const pick = rnd();
        if (pick > 0.91) col = [245, 224, 156];
        else col = [52 * topLit, 114 * topLit, 46 * topLit];
      } else {
        col = [56 * topLit, 118 * topLit, 48 * topLit];
      }
      g.fillStyle = `rgba(${clamp(col[0] | 0, 12, 255)},${clamp(col[1] | 0, 18, 255)},${clamp(col[2] | 0, 10, 255)},0.93)`;
      g.save();
      g.translate(cx, cy);
      g.rotate(rnd() * Math.PI * 2);
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  botanicalTexCache.set(kind, tex);
  return tex;
}

// Extract deduplicated tree anchors from legacy cone forest meshes + procedurally populate
// lush biome-appropriate forests across the entire 1758m mountain & valley continent!
export function extractForestAnchors(THREE, forestMeshes, heightfield, { cell = 13, maxTrees = 3200, bodyBoxes = [], terraceSlabBoxes = [] } = {}) {
  const buckets = new Map();
  const v = new THREE.Vector3();

  const clearOfBuildings = (x, z, pad = 10.5) => {
    for (let i = 0; i < bodyBoxes.length; i++) {
      const b = bodyBoxes[i];
      if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad) return false;
    }
    for (let i = 0; i < terraceSlabBoxes.length; i++) {
      const s = terraceSlabBoxes[i];
      if (x >= s.x0 - 2.6 && x <= s.x1 + 2.6 && z >= s.z0 - 2.6 && z <= s.z1 + 2.6) return false;
    }
    return true;
  };

  const tryAdd = (tx, tz, scaleMul = 1.0, seedBias = 0) => {
    if (buckets.size >= maxTrees) return false;
    const gx = Math.round(tx / cell);
    const gz = Math.round(tz / cell);
    const key = `${gx},${gz}`;
    if (buckets.has(key)) return false;
    const hit = heightfield.sampleSurface(tx, tz, 220);
    // STRICTLY natural soil terrain (priority === 0), dry land, below Kunlun glacial cap!
    if (!Number.isFinite(hit.y) || hit.priority !== 0 || hit.y < -1.1 || hit.y > 108) return false;
    // Check slope isn't vertical cliff
    const y2 = heightfield.sampleFloor(tx + 2.4, tz + 2.4, hit.y + 8);
    if (!Number.isFinite(y2) || Math.abs(y2 - hit.y) > 2.3) return false;
    if (!clearOfBuildings(tx, tz, 8.5)) return false;

    const h = hash2(gx, gz, 419 + seedBias);
    let species = 'pine';
    if (hit.y < 14 && h > 0.44) species = 'broadleaf';
    else if (hit.y < 42 && h > 0.78) species = 'autumn';
    else if (hit.y > 42 && h > 0.88) species = 'autumn';

    buckets.set(key, {
      x: tx,
      y: hit.y,
      z: tz,
      scale: (0.88 + hash2(gx, gz, 433 + seedBias) * 0.92) * scaleMul,
      yaw: hash2(gx, gz, 439 + seedBias) * Math.PI * 2,
      species
    });
    return true;
  };

  // 1. First extract authentic authored tree clusters from the GLB forest massing
  for (const mesh of forestMeshes) {
    const pos = mesh?.geometry?.attributes?.position;
    if (!pos) continue;
    mesh.updateWorldMatrix(true, false);
    const mat = mesh.matrixWorld;
    for (let i = 0; i < pos.count; i += 4) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      const jx = (hash2(v.x | 0, v.z | 0, 421) - 0.5) * cell * 0.5;
      const jz = (hash2(v.x | 0, v.z | 0, 431) - 0.5) * cell * 0.5;
      tryAdd(v.x + jx, v.z + jz, 1.05, 0);
      if (buckets.size >= maxTrees) return [...buckets.values()];
    }
  }

  // 2. Procedurally seed natural groves across rolling hills, riverbanks & mountain approaches
  //    using organic macro-grove clusters so valleys & ridges feel genuinely forested, NOT bald!
  const step = 17;
  for (let gz = -460; gz <= 460; gz += step) {
    for (let gx = -820; gx <= 860; gx += step) {
      if (buckets.size >= maxTrees) break;
      // Organic grove mask (leaves sunlit open meadows & river vistas while clothing slopes in woods!)
      const groveWave = Math.sin(gx * 0.017 + Math.cos(gz * 0.019) * 1.8) * Math.cos(gz * 0.015 - gx * 0.008);
      const h = hash2(gx, gz, 701);
      // Keep town core plaza open & clear
      if (Math.hypot(gx + 55, gz - 172) < 34) continue;
      if (groveWave + (h - 0.5) * 0.95 < 0.08) continue;
      const tx = gx + (hash2(gx, gz, 709) - 0.5) * step * 0.85;
      const tz = gz + (hash2(gx, gz, 719) - 0.5) * step * 0.85;
      tryAdd(tx, tz, 0.96, 17);
    }
    if (buckets.size >= maxTrees) break;
  }

  return [...buckets.values()];
}

function makeLayeredTreeTrunkGeo(THREE) {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.18, 0.44, 4.9, 7);
  main.translate(0, 2.4, 0);
  parts.push(main);
  // Subtle flared root buttresses at base
  for (let r = 0; r < 3; r++) {
    const a = r * 2.094 + 0.2;
    const rootB = new THREE.CylinderGeometry(0.10, 0.24, 1.4, 5);
    rootB.translate(0, 0.5, 0);
    rootB.rotateZ(0.55);
    rootB.rotateY(a);
    rootB.translate(Math.cos(a) * 0.22, 0.15, Math.sin(a) * 0.22);
    parts.push(rootB);
  }
  // Upper forked limbs
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.4;
    const br = new THREE.CylinderGeometry(0.07, 0.17, 2.9, 5);
    br.translate(0, 1.35, 0);
    br.rotateZ(0.62);
    br.rotateY(a);
    br.translate(0, 3.2 + i * 0.32, 0);
    parts.push(br);
  }
  return mergeNonIndexed(THREE, parts);
}

// Lush multi-tier crossed botanical canopy cards for rich organic silhouettes from every angle
function makeFeatheryCanopyGeo(THREE, tiers = 3) {
  const parts = [];
  const specs = tiers === 3
    ? [
        { y: 4.5, r: 3.7, h: 2.3, n: 4 },
        { y: 6.4, r: 3.0, h: 2.1, n: 3 },
        { y: 8.1, r: 2.1, h: 1.7, n: 3 }
      ]
    : [
        { y: 5.0, r: 3.9, h: 3.0, n: 4 },
        { y: 7.0, r: 2.9, h: 2.5, n: 4 }
      ];
  let idx = 0;
  for (const t of specs) {
    const cap = new THREE.PlaneGeometry(t.r * 2.2, t.r * 2.2, 2, 2);
    const cp = cap.attributes.position;
    for (let k = 0; k < cp.count; k++) {
      const dist = Math.hypot(cp.getX(k), cp.getY(k)) / (t.r * 1.1);
      cp.setZ(k, -dist * dist * t.h * 0.36);
    }
    cap.rotateX(-Math.PI / 2);
    cap.rotateY(idx * 1.15);
    cap.translate(0, t.y + t.h * 0.24, 0);
    parts.push(cap);

    for (let k = 0; k < t.n; k++) {
      const card = new THREE.PlaneGeometry(t.r * 2.15, t.h * 1.48);
      card.rotateX(0.18);
      card.rotateY((k / t.n) * Math.PI + idx * 0.65);
      card.translate(0, t.y, 0);
      parts.push(card);
    }
    idx++;
  }
  const merged = mergeNonIndexed(THREE, parts);
  const n = merged.attributes.normal;
  const p = merged.attributes.position;
  for (let i = 0; i < n.count; i++) {
    const x = p.getX(i), y = p.getY(i) - 3.6, z = p.getZ(i);
    const len = Math.hypot(x, y + 2.8, z) || 1;
    n.setXYZ(i, x / len, (y + 2.8) / len, z / len);
  }
  return merged;
}

function makeBotanicalCanopyMaterial(THREE, texture, baseHex, weatherUniforms, key) {
  const mat = new THREE.MeshStandardMaterial({
    map: texture || null,
    color: baseHex,
    alphaTest: 0.32,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWeatherSnow = weatherUniforms.uWeatherSnow;
    shader.uniforms.uWindSpeed = weatherUniforms.uWindSpeed;
    shader.uniforms.uWindTime = weatherUniforms.uWindTime || { value: 0 };
    shader.uniforms.uSunDir = weatherUniforms.uSunDir || { value: new THREE.Vector3(0.6, 0.5, -0.4).normalize() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindSpeed; uniform float uWindTime;\nvarying vec3 vFtWPos; varying vec3 vFtWNrm;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 ftInst = instanceMatrix * vec4(transformed, 1.0);
        float swayAmp = clamp((transformed.y - 2.6) * 0.032, 0.0, 0.24) * uWindSpeed;
        float ph = uWindTime * 1.45 + ftInst.x * 0.14 + ftInst.z * 0.11;
        transformed.x += sin(ph) * swayAmp;
        transformed.z += cos(ph * 0.83) * swayAmp * 0.7;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 ftWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vFtWPos = ftWp.xyz;
        vFtWNrm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWeatherSnow; uniform vec3 uSunDir;\nvarying vec3 vFtWPos; varying vec3 vFtWNrm;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float kunlunZone = 1.0 - smoothstep(0.42, 1.0, length((vFtWPos.xz - vec2(-720.0, -430.0)) / vec2(250.0, 220.0)));
        float alpineWest = kunlunZone * (1.0 - smoothstep(-760.0, -560.0, vFtWPos.x));
        float alpineSnow = alpineWest * smoothstep(52.0, 94.0, vFtWPos.y);
        float snowW = clamp(max(uWeatherSnow * 0.78, alpineSnow) * smoothstep(0.28, 0.82, vFtWNrm.y), 0.0, 0.88);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.96, 0.99), snowW);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 ftV = normalize(cameraPosition - vFtWPos);
        float sss = pow(clamp(dot(-normalize(uSunDir), ftV), 0.0, 1.0), 3.0) * 0.34;
        totalEmissiveRadiance += diffuseColor.rgb * (0.12 + sss);`);
  };
  mat.customProgramCacheKey = () => `sansi-ow-canopy-${key}-v2`;
  return mat;
}

export function buildInstancedForestAndRocks(THREE, root, anchors, heightfield, weatherUniforms, M) {
  const forestGroup = new THREE.Group();
  forestGroup.name = 'openworld-instanced-forest';
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 1. Gnarled bark trunks (1 draw call for all 3,000+ trees!)
  if (anchors.length) {
    const trunkGeo = makeLayeredTreeTrunkGeo(THREE);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: M.bark?.map || null,
      color: 0x523f2e,
      roughness: 0.94,
      metalness: 0.0
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, anchors.length);
    trunks.name = 'openworld-tree-trunks';
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    anchors.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.18, t.z);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(t.scale, t.scale * (0.90 + (i % 5) * 0.06), t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    forestGroup.add(trunks);
  }

  // 2. High-detail painted alpha-cutout feathery canopies (3 draw calls total across 1758m!)
  const bySpecies = { pine: [], broadleaf: [], autumn: [] };
  for (const t of anchors) (bySpecies[t.species] || bySpecies.pine).push(t);

  const speciesSpecs = [
    { key: 'pine', tiers: 3, tex: makeBotanicalLeafTexture(THREE, 'pine'), hex: 0xd4e8ca, tintFn: v => [0.76 + v * 0.28, 0.90 + v * 0.22, 0.78 + v * 0.22] },
    { key: 'broadleaf', tiers: 2, tex: makeBotanicalLeafTexture(THREE, 'broadleaf'), hex: 0xd8ebb8, tintFn: v => [0.80 + v * 0.28, 0.94 + v * 0.22, 0.76 + v * 0.22] },
    { key: 'autumn', tiers: 2, tex: makeBotanicalLeafTexture(THREE, 'autumn'), hex: 0xffe4a8, tintFn: v => v > 0.45 ? [1.08, 0.92, 0.62] : [1.04, 0.56, 0.36] }
  ];

  for (const sp of speciesSpecs) {
    const list = bySpecies[sp.key];
    if (!list.length) continue;
    const geo = makeFeatheryCanopyGeo(THREE, sp.tiers);
    const mat = makeBotanicalCanopyMaterial(THREE, sp.tex, sp.hex, weatherUniforms, sp.key);
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.name = `openworld-trees:${sp.key}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.18, t.z);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(t.scale, t.scale * (0.92 + (i % 4) * 0.07), t.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      const [r, g, b] = sp.tintFn((i * 0.37) % 1);
      color.setRGB(r, g, b);
      inst.setColorAt(i, color);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    forestGroup.add(inst);
  }

  // 3. Lush understory flowering shrubs & riverbank reeds (1 draw call!)
  const shrubSpots = [];
  for (let gz = -380; gz <= 400; gz += 19) {
    for (let gx = -760; gx <= 820; gx += 19) {
      if (shrubSpots.length >= 900) break;
      if (hash2(gx, gz, 601) > 0.38) continue;
      const sx = gx + (hash2(gx, gz, 607) - 0.5) * 14;
      const sz = gz + (hash2(gx, gz, 613) - 0.5) * 14;
      const hit = heightfield.sampleSurface(sx, sz, 180);
      if (!Number.isFinite(hit.y) || hit.priority !== 0 || hit.y < -2.4 || hit.y > 46) continue;
      shrubSpots.push({
        x: sx, y: hit.y, z: sz,
        scale: 0.72 + hash2(gx, gz, 619) * 0.95,
        yaw: hash2(gx, gz, 631) * Math.PI * 2
      });
    }
    if (shrubSpots.length >= 900) break;
  }
  if (shrubSpots.length) {
    const shrubParts = [];
    for (let k = 0; k < 3; k++) {
      const p = new THREE.PlaneGeometry(2.2, 1.5);
      p.rotateY((k / 3) * Math.PI);
      p.translate(0, 0.72, 0);
      shrubParts.push(p);
    }
    const shrubGeo = mergeNonIndexed(THREE, shrubParts);
    const shrubMat = makeBotanicalCanopyMaterial(THREE, makeBotanicalLeafTexture(THREE, 'shrub'), 0xc8dfa8, weatherUniforms, 'shrub');
    const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubSpots.length);
    shrubs.name = 'openworld-shrubs';
    shrubs.castShadow = false;
    shrubs.receiveShadow = true;
    shrubSpots.forEach((s, i) => {
      dummy.position.set(s.x, s.y - 0.08, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      shrubs.setMatrixAt(i, dummy.matrix);
    });
    shrubs.instanceMatrix.needsUpdate = true;
    forestGroup.add(shrubs);
  }

  // 4. Sculpted craggy granite boulders along cliff ridges & river shores (1 draw call!)
  const rockSpots = [];
  for (let gz = -440; gz <= 440; gz += 32) {
    for (let gx = -820; gx <= 820; gx += 34) {
      const h1 = hash2(gx, gz, 811);
      if (h1 > 0.36) continue;
      const rx = gx + (hash2(gx, gz, 821) - 0.5) * 22;
      const rz = gz + (hash2(gx, gz, 823) - 0.5) * 22;
      const hit = heightfield.sampleSurface(rx, rz, 220);
      if (!Number.isFinite(hit.y) || hit.priority !== 0 || hit.y < -2.4) continue;
      const y2 = heightfield.sampleFloor(rx + 2.5, rz + 2.5, 220);
      const steep = Number.isFinite(y2) ? Math.abs(y2 - hit.y) : 0;
      if (steep > 0.85 || hit.y < -0.5) {
        rockSpots.push({
          x: rx, y: hit.y, z: rz,
          sx: 1.5 + hash2(gx, gz, 827) * 3.0,
          sy: 0.9 + hash2(gx, gz, 829) * 2.0,
          sz: 1.4 + hash2(gx, gz, 839) * 2.8,
          yaw: hash2(gx, gz, 853) * Math.PI * 2
        });
      }
      if (rockSpots.length >= 260) break;
    }
    if (rockSpots.length >= 260) break;
  }

  if (rockSpots.length) {
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
      const crag = 0.82 + 0.30 * Math.sin(x * 3.1 + y * 2.4) * Math.cos(z * 2.8);
      rp.setXYZ(i, x * crag, y * (y < 0 ? 0.55 : 0.85) * crag, z * crag);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      map: M.rock?.map || null,
      color: 0x706c64,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rocks.name = 'openworld-cliff-boulders';
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    rockSpots.forEach((r, i) => {
      dummy.position.set(r.x, r.y - r.sy * 0.25, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    });
    rocks.instanceMatrix.needsUpdate = true;
    forestGroup.add(rocks);
  }

  root.add(forestGroup);
  return {
    group: forestGroup,
    trees: anchors.length,
    shrubs: shrubSpots.length,
    boulders: rockSpots.length
  };
}

// Bustling Chinese settlement streetscape: wooden market stalls with cloth awnings,
// GPU wind-fluttering silk shop banners (酒旗/茶幌/镖旗), and warm bridge/plaza lantern posts!
export function buildSettlementStreetscape(THREE, root, settlementSpawns, floorAt, weatherUniforms, materials) {
  const streetGroup = new THREE.Group();
  streetGroup.name = 'openworld-streetscape';

  const timberGeos = [];
  const awningGeos = [];
  const bannerSpecs = [];
  const lampSpots = [];

  const marketRegions = [
    { id: 'town', label: '茶', color: 0xb82e24, offsets: [[-6.5, -7.2, 0.3], [7.8, -6.4, -0.4]] },
    { id: 'temple', label: '禅', color: 0xc2781e, offsets: [[-7.2, -6.2, 0.2]] },
    { id: 'wudang', label: '道', color: 0x245a78, offsets: [[6.8, -6.2, -0.25]] },
    { id: 'sanjiang', label: '渡', color: 0x2a6658, offsets: [[-6.2, -5.8, 0.4]] },
    { id: 'escort', label: '镖', color: 0xa62620, offsets: [[6.6, -5.8, -0.3]] },
    { id: 'persia', label: '织', color: 0x8f2e58, offsets: [[-6.4, -5.8, 0.25], [6.8, -5.4, -0.35]] },
    { id: 'whale', label: '帆', color: 0x24557a, offsets: [[-5.8, -5.5, 0.1]] },
    { id: 'beggar', label: '酒', color: 0xa83822, offsets: [[6.2, -5.8, -0.2]] }
  ];

  for (const cfg of marketRegions) {
    const sp = settlementSpawns?.[cfg.id];
    if (!sp) continue;
    const [sx, sy, sz] = sp;

    for (const [dx, dz, yaw] of cfg.offsets) {
      const x = sx + dx, z = sz + dz;
      const y = floorAt(x, z, sy + 3);
      if (!Number.isFinite(y) || Math.abs(y - sy) > 2.2) continue;

      const c = Math.cos(yaw), s = Math.sin(yaw);
      const placeBox = (w, h, d, lx, ly, lz, target) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.rotateY(yaw);
        g.translate(x + lx * c + lz * s, y + ly, z - lx * s + lz * c);
        target.push(g);
      };

      // 4 timber stall corner posts + wooden counter + cross-beams
      for (const px of [-1.45, 1.45]) {
        for (const pz of [-0.95, 0.95]) {
          placeBox(0.14, 2.65, 0.14, px, 1.325, pz, timberGeos);
        }
      }
      placeBox(3.1, 0.85, 0.85, 0, 0.425, 0.35, timberGeos);
      placeBox(3.3, 0.12, 0.12, 0, 2.55, -0.95, timberGeos);
      placeBox(3.3, 0.12, 0.12, 0, 2.38, 0.95, timberGeos);

      // Sloped draped cloth awning roof
      const awn = new THREE.BoxGeometry(3.6, 0.08, 2.55);
      awn.rotateX(0.14);
      awn.rotateY(yaw);
      awn.translate(x, y + 2.56, z);
      awningGeos.push(awn);

      // Hanging stall lantern
      lampSpots.push([x + 1.45 * c + 0.95 * s, y + 2.12, z - 1.45 * s + 0.95 * c]);

      // Tall timber banner mast + horizontal crossarm beside the stall
      const mastX = x + 2.15 * c, mastZ = z - 2.15 * s;
      const mast = new THREE.CylinderGeometry(0.06, 0.09, 5.0, 6);
      mast.translate(mastX, y + 2.5, mastZ);
      timberGeos.push(mast);
      const cross = new THREE.BoxGeometry(1.15, 0.07, 0.07);
      cross.rotateY(yaw);
      cross.translate(mastX + 0.52 * c, y + 4.75, mastZ - 0.52 * s);
      timberGeos.push(cross);

      bannerSpecs.push({
        x: mastX + 0.55 * c,
        y: y + 3.65,
        z: mastZ - 0.55 * s,
        yaw,
        color: cfg.color,
        label: cfg.label
      });
    }
  }

  // Warm Chinese lantern lamp posts lining the grand stone bridge approach near 三四镇!
  const bridgePosts = [
    [-46, 168], [-34, 168], [-22, 168], [-10, 168], [2, 168],
    [-46, 180], [-34, 180], [-22, 180], [-10, 180], [2, 180]
  ];
  for (const [bx, bz] of bridgePosts) {
    const by = floorAt(bx, bz, 8);
    if (!Number.isFinite(by) || by < -2.6) continue;
    const pole = new THREE.CylinderGeometry(0.08, 0.11, 3.2, 6);
    pole.translate(bx, by + 1.6, bz);
    timberGeos.push(pole);
    const arm = new THREE.BoxGeometry(0.55, 0.08, 0.08);
    arm.translate(bx, by + 3.08, bz + (bz < 174 ? 0.24 : -0.24));
    timberGeos.push(arm);
    lampSpots.push([bx, by + 2.78, bz + (bz < 174 ? 0.44 : -0.44)]);
  }

  if (timberGeos.length) {
    const m = new THREE.Mesh(mergeNonIndexed(THREE, timberGeos), materials.timber);
    m.name = 'openworld-street-timber';
    m.castShadow = true;
    m.receiveShadow = true;
    streetGroup.add(m);
  }
  if (awningGeos.length) {
    const awnMat = new THREE.MeshStandardMaterial({ color: 0xc9a97c, roughness: 0.90, metalness: 0.02 });
    const m = new THREE.Mesh(mergeNonIndexed(THREE, awningGeos), awnMat);
    m.name = 'openworld-street-awnings';
    m.castShadow = true;
    m.receiveShadow = true;
    streetGroup.add(m);
  }
  if (lampSpots.length) {
    const geo = new THREE.SphereGeometry(0.20, 8, 6);
    geo.scale(1, 1.25, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff5a26,
      emissive: 0xff8a30,
      emissiveIntensity: 2.0,
      roughness: 0.35
    });
    const inst = new THREE.InstancedMesh(geo, mat, lampSpots.length);
    inst.name = 'openworld-street-lanterns';
    const dummy = new THREE.Object3D();
    lampSpots.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    streetGroup.add(inst);
  }

  // GPU wind-fluttering painted silk banners (酒旗/茶幌)
  if (bannerSpecs.length) {
    const bannerGeo = new THREE.PlaneGeometry(0.88, 2.05, 4, 8);
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      side: THREE.DoubleSide
    });
    bannerMat.onBeforeCompile = shader => {
      shader.uniforms.uWindTime = weatherUniforms.uWindTime || { value: 0 };
      shader.uniforms.uWindSpeed = weatherUniforms.uWindSpeed || { value: 1 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime; uniform float uWindSpeed;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float pin = 1.0 - uv.y;
          float wave = sin(uWindTime * 4.4 + position.y * 3.1 + position.x * 2.2) * 0.22 * pin * pin * uWindSpeed;
          transformed.z += wave;
          transformed.x += cos(uWindTime * 3.1 + position.y * 2.4) * 0.08 * pin * uWindSpeed;`);
    };
    bannerMat.customProgramCacheKey = () => 'sansi-ow-silk-banner-v1';

    const inst = new THREE.InstancedMesh(bannerGeo, bannerMat, bannerSpecs.length);
    inst.name = 'openworld-silk-banners';
    inst.castShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    bannerSpecs.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      col.setHex(b.color);
      inst.setColorAt(i, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    streetGroup.add(inst);
  }

  root.add(streetGroup);
  return {
    group: streetGroup,
    stalls: bannerSpecs.length,
    streetLanterns: lampSpots.length
  };
}
