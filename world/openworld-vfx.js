// Next-gen Real-Time Open-World VFX Engine:
// - 3-hit wuxia crescent sword/qi slash arcs + golden spark bursts (F key free-roam combat!)
// - Wind-step dash kinetic rings (Q key 轻功瞬步)
// - Twin luminous jade-gold flowing silk ribbon trails during wind-glide (G key)
// - Clean expanding concentric water ripple rings for river/sea swimming (ZERO white square artifacts!)

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function makeCrescentArcGeo(THREE, innerR = 1.15, outerR = 2.65, arc = Math.PI * 0.88, segs = 24) {
  const pos = [], uvs = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = -arc * 0.5 + t * arc;
    // Taper crescent tips to razor sharp points at both ends
    const taper = Math.sin(t * Math.PI);
    const rIn = innerR + (outerR - innerR) * (1 - taper) * 0.55;
    const rOut = innerR + (outerR - innerR) * (0.35 + 0.65 * taper);
    const ca = Math.cos(a), sa = Math.sin(a);
    pos.push(sa * rIn, 0, -ca * rIn, sa * rOut, 0, -ca * rOut);
    uvs.push(t, 0, t, 1);
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createOpenWorldVfx(THREE, scene) {
  const root = new THREE.Group();
  root.name = 'openworld-vfx-layer';
  scene.add(root);

  const slashGeo = makeCrescentArcGeo(THREE, 1.05, 3.15, Math.PI * 0.96, 28);
  const ringGeo = new THREE.PlaneGeometry(1.0, 1.0);
  ringGeo.rotateX(-Math.PI / 2);
  const dashGeo = new THREE.RingGeometry(0.45, 0.72, 24);
  const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.24);

  const activeEffects = [];
  const sparks = [];

  // Twin flowing jade-gold silk energy ribbons for wind-glide (G key)
  const TRAIL_SEGS = 22;
  const trails = [-1, 1].map(side => {
    const positions = new Float32Array((TRAIL_SEGS + 1) * 2 * 3);
    const uvs = new Float32Array((TRAIL_SEGS + 1) * 2 * 2);
    const idx = [];
    for (let i = 0; i <= TRAIL_SEGS; i++) {
      const u = i / TRAIL_SEGS;
      uvs[i * 4 + 0] = u; uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
      if (i < TRAIL_SEGS) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({
      color: side > 0 ? 0xf6d87a : 0x76e8cf,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    root.add(mesh);
    const pts = Array.from({ length: TRAIL_SEGS + 1 }, () => new THREE.Vector3());
    return { side, mesh, geo, mat, pts, initialized: false };
  });

  function spawnSlashArc(pos, yaw, combo = 0) {
    // Luminous HDR gold-jade crescent wave that catches cinematic Bloom!
    const colHex = combo === 2 ? 0xffe478 : combo === 1 ? 0x7ef2d4 : 0xffcb64;
    const hdrCol = new THREE.Color(colHex).multiplyScalar(1.85);
    const mat = new THREE.MeshBasicMaterial({
      color: hdrCol,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(slashGeo, mat);
    mesh.position.set(pos.x - Math.sin(yaw) * 0.35, pos.y + 1.18, pos.z - Math.cos(yaw) * 0.35);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw;
    mesh.rotation.z = combo === 0 ? 0.24 : combo === 1 ? -0.34 : 0.05;
    mesh.rotation.x = combo === 2 ? 0.08 : -0.10;
    const scaleBase = combo === 2 ? 1.38 : 1.15;
    mesh.scale.setScalar(scaleBase * 0.80);
    root.add(mesh);
    activeEffects.push({
      kind: 'slash',
      mesh,
      mat,
      life: 0,
      maxLife: combo === 2 ? 0.48 : 0.40,
      spin: combo === 0 ? -7.5 : combo === 1 ? 8.5 : -12.0,
      scaleBase
    });

    // Directional golden spark shower along the arc
    const sparkMat = new THREE.MeshBasicMaterial({
      color: combo === 1 ? 0x98ffe2 : 0xffdf80,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      const spread = (i / 11 - 0.5) * 1.9;
      const ca = Math.cos(spread), sa = Math.sin(spread);
      const dx = fwdX * ca - fwdZ * sa;
      const dz = fwdX * sa + fwdZ * ca;
      m.position.set(pos.x + dx * 1.3, pos.y + 1.05 + (Math.random() - 0.5) * 0.4, pos.z + dz * 1.3);
      m.rotation.y = Math.atan2(dx, dz);
      root.add(m);
      const spd = 6.5 + Math.random() * 6.5;
      sparks.push({
        mesh: m,
        vx: dx * spd,
        vy: 1.5 + Math.random() * 3.2,
        vz: dz * spd,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.20,
        sharedMat: i > 0 ? null : sparkMat
      });
    }
  }

  function spawnDashRing(pos, yaw) {
    for (let k = 0; k < 2; k++) {
      const mat = new THREE.MeshBasicMaterial({
        color: k === 0 ? 0x8ef5dc : 0xffe28a,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(dashGeo, mat);
      mesh.position.set(pos.x + Math.sin(yaw) * k * 0.85, pos.y + 1.0, pos.z + Math.cos(yaw) * k * 0.85);
      mesh.rotation.y = yaw;
      root.add(mesh);
      activeEffects.push({
        kind: 'dash',
        mesh,
        mat,
        life: 0,
        maxLife: 0.36 + k * 0.08,
        scaleBase: 1.0 + k * 0.35
      });
    }
  }

  // Delicate feathered liquid concentric ripple shader (razor-thin soft crest, ZERO thick white donut!)
  function spawnWaterRipple(x, waterY, z, heavy = false) {
    const rings = heavy ? 2 : 1;
    for (let k = 0; k < rings; k++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uAlpha: { value: heavy ? 0.34 : 0.26 },
          uColor: { value: new THREE.Color(0xe6f6f8) }
        },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uAlpha; uniform vec3 uColor; varying vec2 vUv;
          void main() {
            float r = length(vUv - 0.5) * 2.0;
            float ringA = smoothstep(0.76, 0.88, r) * (1.0 - smoothstep(0.88, 0.99, r));
            float ringB = smoothstep(0.50, 0.58, r) * (1.0 - smoothstep(0.58, 0.66, r)) * 0.45;
            float a = (ringA + ringB) * uAlpha;
            if (a < 0.008) discard;
            gl_FragColor = vec4(uColor, a);
          }`
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.position.set(x, waterY + 0.03, z);
      mesh.scale.setScalar(0.9 + k * 0.5);
      root.add(mesh);
      activeEffects.push({
        kind: 'ripple',
        mesh,
        mat,
        life: 0,
        maxLife: heavy ? 1.25 : 0.95,
        scaleBase: heavy ? 4.4 + k * 1.4 : 3.2
      });
    }
  }

  function updateFlightTrails(dt, active, pos, yaw, time = 0) {
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const bx = Math.sin(yaw), bz = Math.cos(yaw);
    for (const tr of trails) {
      if (!active || !pos) {
        tr.mesh.visible = false;
        tr.initialized = false;
        continue;
      }
      tr.mesh.visible = true;
      const headX = pos.x + rx * tr.side * 0.52 + bx * 0.25;
      const headY = pos.y + 1.18 + Math.sin(time * 5.2 + tr.side) * 0.08;
      const headZ = pos.z + rz * tr.side * 0.52 + bz * 0.25;
      if (!tr.initialized) {
        for (const p of tr.pts) p.set(headX, headY, headZ);
        tr.initialized = true;
      } else {
        for (let i = TRAIL_SEGS; i > 0; i--) {
          tr.pts[i].lerp(tr.pts[i - 1], clamp(dt * 34, 0.25, 0.92));
        }
        tr.pts[0].set(headX, headY, headZ);
      }

      const arr = tr.geo.attributes.position.array;
      for (let i = 0; i <= TRAIL_SEGS; i++) {
        const p = tr.pts[i];
        const w = (1 - i / TRAIL_SEGS) * 0.14;
        const flutter = Math.sin(time * 9 + i * 0.55 + tr.side) * 0.06 * (i / TRAIL_SEGS);
        const o = i * 6;
        arr[o + 0] = p.x; arr[o + 1] = p.y - w + flutter; arr[o + 2] = p.z;
        arr[o + 3] = p.x; arr[o + 4] = p.y + w + flutter; arr[o + 5] = p.z;
      }
      tr.geo.attributes.position.needsUpdate = true;
    }
  }

  function update(dt) {
    const h = clamp(Number(dt) || 0.016, 0.001, 0.06);
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];
      fx.life += h;
      const t = fx.life / fx.maxLife;
      if (t >= 1) {
        root.remove(fx.mesh);
        fx.mat.dispose();
        activeEffects.splice(i, 1);
        continue;
      }
      if (fx.kind === 'slash') {
        fx.mesh.rotation.y += fx.spin * h;
        const s = fx.scaleBase * (0.72 + t * 0.65);
        fx.mesh.scale.setScalar(s);
        fx.mat.opacity = (1 - t) * (1 - t) * 0.92;
      } else if (fx.kind === 'dash') {
        const s = fx.scaleBase * (0.8 + t * 2.2);
        fx.mesh.scale.setScalar(s);
        fx.mat.opacity = (1 - t) * 0.72;
      } else if (fx.kind === 'ripple') {
        const s = 0.8 + t * fx.scaleBase;
        fx.mesh.scale.setScalar(s);
        if (fx.mat.uniforms?.uAlpha) fx.mat.uniforms.uAlpha.value = (1 - t) * (1 - t) * 0.34;
        else fx.mat.opacity = (1 - t) * (1 - t) * 0.34;
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life += h;
      const t = sp.life / sp.maxLife;
      if (t >= 1) {
        root.remove(sp.mesh);
        if (sp.sharedMat) sp.sharedMat.dispose();
        sparks.splice(i, 1);
        continue;
      }
      sp.vy -= 14 * h;
      sp.mesh.position.x += sp.vx * h;
      sp.mesh.position.y += sp.vy * h;
      sp.mesh.position.z += sp.vz * h;
      sp.mesh.scale.setScalar(1 - t * 0.85);
    }
  }

  return {
    root,
    spawnSlashArc,
    spawnDashRing,
    spawnWaterRipple,
    updateFlightTrails,
    update,
    snapshot: () => ({ activeEffects: activeEffects.length, sparks: sparks.length })
  };
}
