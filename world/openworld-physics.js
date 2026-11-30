// Interactive Rigid-Body Open-World Props + Swimming Buoyancy Physics:
// - Marketplace crates, ceramic wine jars & bamboo baskets around settlement plazas
// - Sprint or gallop a horse into props -> realistic impulse velocity, angular tumble,
//   gravity bounce, smash particles, acoustic wood/ceramic foley, and reputation callback!
// - Pure deterministic physics helpers exported for Node unit tests.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const PROP_SPECS = Object.freeze({
  crate:  { radius: 0.48, height: 0.62, mass: 1.4, durability: 2.2, sound: 'wood', color: 0x8b6740 },
  jar:    { radius: 0.32, height: 0.58, mass: 0.7, durability: 1.0, sound: 'ceramic', color: 0x6b4634 },
  basket: { radius: 0.38, height: 0.48, mass: 0.5, durability: 1.4, sound: 'wood', color: 0xb69558 }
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
    // Enter water when stepping into deep water below chest depth
    if (deepEnough && playerY <= waterY - 0.55) {
      return { swimming: true, targetY: swimSurface, splashed: true };
    }
    return { swimming: false, targetY: playerY, splashed: false };
  }
  // Exit water smoothly onto a dry riverbank / shallow shore
  if (Number.isFinite(floorY) && floorY >= waterY - 0.52) {
    return { swimming: false, targetY: floorY, splashed: false };
  }
  return { swimming: true, targetY: swimSurface, splashed: false };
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

  const crateGeo = new THREE.BoxGeometry(0.68, 0.62, 0.68);
  crateGeo.translate(0, 0.31, 0);
  const jarGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.14, 0.0), new THREE.Vector2(0.24, 0.16),
    new THREE.Vector2(0.28, 0.34), new THREE.Vector2(0.19, 0.49),
    new THREE.Vector2(0.13, 0.56), new THREE.Vector2(0.16, 0.60)
  ], 10);
  const basketGeo = new THREE.CylinderGeometry(0.36, 0.25, 0.46, 10);
  basketGeo.translate(0, 0.23, 0);

  const crateMat = M.crate || new THREE.MeshStandardMaterial({ color: 0x8b6740, roughness: 0.85 });
  const jarMat = new THREE.MeshStandardMaterial({ color: 0x6f432f, roughness: 0.42, metalness: 0.08 });
  const basketMat = new THREE.MeshStandardMaterial({ color: 0xb69558, roughness: 0.90 });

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
      const mesh = new THREE.Mesh(
        item.kind === 'jar' ? jarGeo : item.kind === 'basket' ? basketGeo : crateGeo,
        item.kind === 'jar' ? jarMat : item.kind === 'basket' ? basketMat : crateMat
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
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

  function tick(dt, actorPos, actorVel, { mounted = false } = {}) {
    if (!actorPos) return;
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
            brokenCount++;
            p.mesh.visible = false;
            onBreak?.(p);
            continue;
          }
        }
      }
      if (!p.sleeping) {
        const fy = floorAt(p.x, p.z, p.y + 3);
        const groundY = Number.isFinite(fy) ? fy : p.y - 5;
        stepPropPhysics(p, dt, groundY);
        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.rotation.set(p.rx, p.ry, p.rz);
      }
    }
  }

  return {
    tick,
    props,
    snapshot: () => ({ total: props.length, broken: brokenCount, active: props.filter(p => !p.broken && !p.sleeping).length })
  };
}
