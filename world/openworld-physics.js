// Interactive Rigid-Body Open-World Props, Shatter Debris VFX + Swimming Buoyancy Physics:
// - Handcrafted multi-part tea crates (banded wood + corner slats), glazed ceramic amphora
//   wine jars (lathe body + glossy ceramic shader), and woven wicker tea baskets (textured weave + tea mound)
// - Sprint, horse gallop, or free-roam wuxia sword slash -> impulse velocity, angular tumble,
//   gravity bounce, exploding wood/ceramic shatter debris particles, foley audio & reputation hook!
// - Pure deterministic physics helpers exported for Node unit tests.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const PROP_SPECS = Object.freeze({
  crate:  { radius: 0.48, height: 0.64, mass: 1.4, durability: 2.2, sound: 'wood', color: 0x7c5a38 },
  jar:    { radius: 0.32, height: 0.62, mass: 0.7, durability: 1.0, sound: 'ceramic', color: 0x5c3726 },
  basket: { radius: 0.38, height: 0.48, mass: 0.5, durability: 1.4, sound: 'wood', color: 0x8e7246 }
});

// Pure rigid-body impulse & break check (testable in Node without WebGL)
export function applyPropImpulse(prop, actorPos, actorVel, { radius = 0.65, forceScale = 1.0 } = {}) {
  if (!prop || prop.broken) return { hit: false, broke: false };
  const dx = prop.x - actorPos.x;
  const dz = prop.z - actorPos.z;
  const dy = Math.abs(prop.y - actorPos.y);
  const minDist = prop.radius + radius;
  const d = Math.hypot(dx, dz);
  if (d >= minDist || d < 1e-4 || dy > 1.7) return { hit: false, broke: false };

  const nx = dx / d, nz = dz / d;
  const impactSpeed = Math.hypot(actorVel.x || 0, actorVel.z || 0);
  const impulse = (Math.max(2.6, impactSpeed * 1.15) * forceScale) / prop.mass;

  prop.vx += nx * impulse;
  prop.vz += nz * impulse;
  prop.vy = Math.max(prop.vy, clamp(impulse * 0.42, 1.4, 6.2));
  prop.rxV = (Math.random() - 0.5) * 9 + nz * impulse * 0.8;
  prop.rzV = (Math.random() - 0.5) * 9 - nx * impulse * 0.8;
  prop.sleeping = false;

  const damage = impactSpeed * forceScale * 0.14;
  prop.hp = (prop.hp ?? prop.durability) - damage;
  const broke = prop.hp <= 0;
  if (broke) prop.broken = true;
  return { hit: true, broke, impactSpeed };
}

export function stepPropPhysics(prop, dt, floorY = 0) {
  if (!prop || prop.broken || prop.sleeping) return false;
  const h = clamp(Number(dt) || 0.016, 0.001, 0.05);
  prop.vy -= 18 * h;
  prop.x += prop.vx * h;
  prop.y += prop.vy * h;
  prop.z += prop.vz * h;
  prop.rx += prop.rxV * h;
  prop.rz += prop.rzV * h;

  if (prop.y <= floorY) {
    prop.y = floorY;
    if (prop.vy < -2.4) {
      prop.vy = -prop.vy * 0.34;
      prop.vx *= 0.72;
      prop.vz *= 0.72;
      prop.rxV *= 0.62;
      prop.rzV *= 0.62;
    } else {
      prop.vy = 0;
      prop.vx *= Math.max(0, 1 - h * 7.5);
      prop.vz *= Math.max(0, 1 - h * 7.5);
      prop.rxV *= Math.max(0, 1 - h * 8);
      prop.rzV *= Math.max(0, 1 - h * 8);
      if (Math.hypot(prop.vx, prop.vz) < 0.08 && Math.abs(prop.rxV) < 0.15) {
        prop.vx = prop.vz = prop.vy = prop.rxV = prop.rzV = 0;
        prop.sleeping = true;
      }
    }
  }
  return true;
}

// Swimming buoyancy state calculator (pure for unit testing)
export function evaluateSwimming({ floorY, playerY, waterY = -3.5, swimming = false } = {}) {
  const swimSurface = waterY - 1.12;
  const deepEnough = !Number.isFinite(floorY) || floorY < waterY - 0.88;
  if (!swimming) {
    if (deepEnough && playerY <= waterY - 0.55) {
      return { swimming: true, targetY: swimSurface, splashed: true };
    }
    return { swimming: false, targetY: playerY, splashed: false };
  }
  if (Number.isFinite(floorY) && floorY >= waterY - 0.52) {
    return { swimming: false, targetY: floorY, splashed: false };
  }
  return { swimming: true, targetY: swimSurface, splashed: false };
}

function makeWickerTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#735a34';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 16) {
      const off = ((y / 8) % 2) * 8;
      g.fillStyle = ((x + y) % 16 === 0) ? '#9a7c4b' : '#5e4727';
      g.fillRect((x + off) % 128, y + 1, 14, 6);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGlazeJarTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#362118');
  grad.addColorStop(0.24, '#6e422b');
  grad.addColorStop(0.55, '#54301f');
  grad.addColorStop(1, '#2b1810');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  // Decorative ceramic shoulder band
  g.fillStyle = 'rgba(218, 184, 124, 0.45)';
  g.fillRect(0, 32, 128, 6);
  g.fillRect(0, 42, 128, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildCraftedCrateMesh(THREE, crateMat, frameMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.58, 0.66), crateMat);
  body.position.y = 0.29;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Dark carved corner timber bracing & top lid slats
  for (const sx of [-0.32, 0.32]) {
    for (const sz of [-0.32, 0.32]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.06), frameMat);
      post.position.set(sx, 0.31, sz);
      post.castShadow = true;
      g.add(post);
    }
  }
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.05, 0.71), frameMat);
  lid.position.y = 0.60;
  lid.castShadow = true;
  g.add(lid);
  return g;
}

function buildCraftedJarMesh(THREE, jarGeo, jarMat, clothMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(jarGeo, jarMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  // Red silk wine-seal cloth tied over jar mouth
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 0.10, 10), clothMat);
  cap.position.y = 0.59;
  g.add(cap);
  return g;
}

function buildCraftedBasketMesh(THREE, basketGeo, basketMat, rimMat, teaMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(basketGeo, basketMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  // Dark woven bamboo lip rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.032, 6, 14), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.44;
  g.add(rim);
  // Heaped fresh tea leaves inside the basket
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.31, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), teaMat);
  mound.scale.set(1, 0.42, 1);
  mound.position.y = 0.39;
  g.add(mound);
  return g;
}

export function buildOpenWorldProps({
  THREE,
  root,
  settlementSpawns,
  floorAt,
  M,
  onImpact = null,
  onBreak = null
}) {
  const group = new THREE.Group();
  group.name = 'openworld-interactive-props';
  root.add(group);

  const jarGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.14, 0.0), new THREE.Vector2(0.24, 0.14),
    new THREE.Vector2(0.29, 0.32), new THREE.Vector2(0.22, 0.48),
    new THREE.Vector2(0.13, 0.55), new THREE.Vector2(0.16, 0.61),
    new THREE.Vector2(0.13, 0.62)
  ], 14);
  const basketGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.21, 0.0), new THREE.Vector2(0.27, 0.16),
    new THREE.Vector2(0.33, 0.34), new THREE.Vector2(0.36, 0.44)
  ], 14);

  const crateMat = M.crate || new THREE.MeshStandardMaterial({ color: 0x7c5a38, roughness: 0.86 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2818, roughness: 0.90 });
  const jarMat = new THREE.MeshStandardMaterial({ map: makeGlazeJarTexture(THREE), color: 0xffffff, roughness: 0.30, metalness: 0.10 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x9c261c, roughness: 0.86 });
  const basketMat = new THREE.MeshStandardMaterial({ map: makeWickerTexture(THREE), color: 0xccb488, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x4a351e, roughness: 0.88 });
  const teaMat = new THREE.MeshStandardMaterial({ color: 0x325826, roughness: 0.94 });

  // Flying wood splinter & ceramic shard shatter debris pool
  const shardGeo = new THREE.BoxGeometry(0.12, 0.04, 0.22);
  const woodShardMat = new THREE.MeshStandardMaterial({ color: 0x765332, roughness: 0.88 });
  const ceramicShardMat = new THREE.MeshStandardMaterial({ color: 0x623926, roughness: 0.35 });
  const debris = [];

  function spawnShatterDebris(prop) {
    const mat = prop.kind === 'jar' ? ceramicShardMat : woodShardMat;
    for (let k = 0; k < 10; k++) {
      const m = new THREE.Mesh(shardGeo, mat);
      m.position.set(prop.x, prop.y + 0.32, prop.z);
      m.scale.set(0.6 + Math.random() * 0.9, 0.6 + Math.random() * 0.8, 0.6 + Math.random() * 1.1);
      group.add(m);
      const ang = (k / 10) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.2 + Math.random() * 3.8;
      debris.push({
        mesh: m,
        vx: Math.cos(ang) * spd + prop.vx * 0.35,
        vy: 2.8 + Math.random() * 3.4,
        vz: Math.sin(ang) * spd + prop.vz * 0.35,
        rxV: (Math.random() - 0.5) * 14,
        rzV: (Math.random() - 0.5) * 14,
        life: 1.5
      });
    }
  }

  const props = [];
  const targetRegions = ['town', 'temple', 'wudang', 'emei', 'huashan', 'kunlun', 'escort', 'sanjiang', 'persia', 'fist', 'whale'];

  for (const region of targetRegions) {
    const sp = settlementSpawns?.[region];
    if (!sp) continue;
    const [sx, sy, sz] = sp;
    const cluster = [
      { kind: 'crate', dx: -2.4, dz: -4.2 },
      { kind: 'crate', dx: -1.5, dz: -4.4 },
      { kind: 'jar',   dx: -2.9, dz: -3.5 },
      { kind: 'jar',   dx:  2.8, dz: -4.5 },
      { kind: 'basket', dx: 2.1, dz: -4.2 }
    ];
    for (const item of cluster) {
      const px = sx + item.dx, pz = sz + item.dz;
      const py = floorAt(px, pz, sy + 3);
      if (!Number.isFinite(py) || Math.abs(py - sy) > 2.2) continue;
      const spec = PROP_SPECS[item.kind];
      const mesh = item.kind === 'jar'
        ? buildCraftedJarMesh(THREE, jarGeo, jarMat, clothMat)
        : item.kind === 'basket'
          ? buildCraftedBasketMesh(THREE, basketGeo, basketMat, rimMat, teaMat)
          : buildCraftedCrateMesh(THREE, crateMat, frameMat);
      mesh.position.set(px, py, pz);
      mesh.rotation.y = (px * 0.7 + pz * 1.1) % 6.28;
      group.add(mesh);

      props.push({
        region,
        kind: item.kind,
        mesh,
        x: px, y: py, z: pz,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: mesh.rotation.y, rz: 0,
        rxV: 0, rzV: 0,
        radius: spec.radius,
        mass: spec.mass,
        durability: spec.durability,
        hp: spec.durability,
        sound: spec.sound,
        broken: false,
        sleeping: true
      });
    }
  }

  let brokenCount = 0;

  function breakProp(p) {
    brokenCount++;
    p.mesh.visible = false;
    spawnShatterDebris(p);
    onBreak?.(p);
  }

  // Triggered by free-roam wuxia sword/palm slash combo (F key) to smash props in a forward cone!
  function hitPropsInArc(origin, fwdDir, { range = 3.8, arcCos = 0.25, force = 9.5 } = {}) {
    let hitAny = 0;
    for (const p of props) {
      if (p.broken) continue;
      const dx = p.x - origin.x, dz = p.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range || dist < 1e-4) continue;
      const dot = (dx / dist) * fwdDir.x + (dz / dist) * fwdDir.z;
      if (dot < arcCos) continue;
      hitAny++;
      p.vx += (dx / dist) * force / p.mass;
      p.vz += (dz / dist) * force / p.mass;
      p.vy = Math.max(p.vy, 3.6);
      p.rxV = (Math.random() - 0.5) * 12;
      p.rzV = (Math.random() - 0.5) * 12;
      p.sleeping = false;
      p.hp -= 1.6;
      const broke = p.hp <= 0;
      if (broke) p.broken = true;
      onImpact?.(p, { hit: true, broke, impactSpeed: force });
      if (broke) breakProp(p);
    }
    return hitAny;
  }

  function tick(dt, actorPos, actorVel, { mounted = false } = {}) {
    const h = clamp(Number(dt) || 0.016, 0.001, 0.05);
    if (actorPos) {
      const forceScale = mounted ? 1.85 : 1.0;
      const hitRadius = mounted ? 0.95 : 0.55;

      for (const p of props) {
        if (p.broken) continue;
        const distSq = (p.x - actorPos.x) ** 2 + (p.z - actorPos.z) ** 2;
        if (distSq < 9.0) {
          const res = applyPropImpulse(p, actorPos, actorVel || { x: 0, z: 0 }, { radius: hitRadius, forceScale });
          if (res.hit) {
            onImpact?.(p, res);
            if (res.broke) {
              breakProp(p);
              continue;
            }
          }
        }
        if (!p.sleeping) {
          const fy = floorAt(p.x, p.z, p.y + 3);
          const groundY = Number.isFinite(fy) ? fy : p.y - 5;
          stepPropPhysics(p, h, groundY);
          p.mesh.position.set(p.x, p.y, p.z);
          p.mesh.rotation.set(p.rx, p.ry, p.rz);
        }
      }
    }

    // Step flying splinter & shard debris particles
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= h;
      if (d.life <= 0) {
        group.remove(d.mesh);
        debris.splice(i, 1);
        continue;
      }
      d.vy -= 18 * h;
      d.mesh.position.x += d.vx * h;
      d.mesh.position.y += d.vy * h;
      d.mesh.position.z += d.vz * h;
      d.mesh.rotation.x += d.rxV * h;
      d.mesh.rotation.z += d.rzV * h;
      const fy = floorAt(d.mesh.position.x, d.mesh.position.z, d.mesh.position.y + 2);
      if (Number.isFinite(fy) && d.mesh.position.y < fy + 0.03) {
        d.mesh.position.y = fy + 0.03;
        d.vy = Math.abs(d.vy) * 0.25;
        d.vx *= 0.65;
        d.vz *= 0.65;
      }
      if (d.life < 0.35) d.mesh.scale.multiplyScalar(0.92);
    }
  }

  return {
    tick,
    hitPropsInArc,
    props,
    snapshot: () => ({ total: props.length, broken: brokenCount, active: props.filter(p => !p.broken && !p.sleeping).length })
  };
}
