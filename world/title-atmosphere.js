// Cinema Title-Screen Live Atmospheric Overlay:
// Renders drifting golden ginkgo leaves, warm rising sunset lantern embers,
// and slow translucent valley mist over the full-bleed key art at 60fps.
// Automatically pauses when entering 3D play (0% runtime overhead in-game).

export function mountTitleAtmosphere(overlayEl) {
  if (typeof document === 'undefined' || !overlayEl) {
    return { setActive() {}, dispose() {} };
  }
  const prefersReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.createElement('canvas');
  canvas.id = 'entryAtmosCanvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;';
  overlayEl.prepend(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx || prefersReduced) {
    return { setActive() {}, dispose() { canvas.remove(); } };
  }

  let W = 1280, H = 720, dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth || 1280;
    H = window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  resize();
  window.addEventListener('resize', resize);

  // Drifting golden ginkgo leaves
  const leaves = Array.from({ length: 22 }, (_, i) => ({
    x: ((i * 137.5) % 100) / 100,
    y: ((i * 53.7) % 100) / 100,
    vx: 0.012 + (i % 5) * 0.004,
    vy: 0.016 + (i % 4) * 0.005,
    size: 5 + (i % 5) * 2.2,
    rot: i * 1.1,
    spin: (i % 2 ? 1 : -1) * (0.7 + (i % 4) * 0.35),
    phase: i * 0.9,
    alpha: 0.45 + (i % 4) * 0.12
  }));

  // Rising warm sunset lantern sparks & golden dust motes
  const embers = Array.from({ length: 44 }, (_, i) => ({
    x: ((i * 89.3) % 100) / 100,
    y: ((i * 61.9) % 100) / 100,
    vx: (i % 2 ? 1 : -1) * (0.002 + (i % 4) * 0.0015),
    vy: -(0.008 + (i % 6) * 0.003),
    r: 1.2 + (i % 4) * 0.75,
    phase: i * 1.4,
    warm: i % 3 !== 0
  }));

  // Slow volumetric river mist clouds
  const mists = Array.from({ length: 5 }, (_, i) => ({
    x: i * 0.28,
    y: 0.56 + (i % 3) * 0.14,
    rx: 0.32 + (i % 2) * 0.16,
    ry: 0.09 + (i % 3) * 0.03,
    speed: 0.006 + i * 0.0018,
    alpha: 0.065 + (i % 2) * 0.03
  }));

  let active = true;
  let raf = 0;
  let lastT = performance.now();
  let t = 0;

  function drawLeaf(x, y, sz, rot, flutter, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(1, Math.max(0.28, Math.abs(Math.cos(flutter))));
    ctx.globalAlpha = alpha;
    // Classic fan-shaped golden ginkgo silhouette
    const g = ctx.createLinearGradient(-sz, -sz, sz, sz);
    g.addColorStop(0, '#ffe394');
    g.addColorStop(0.6, '#e2a93b');
    g.addColorStop(1, '#9f6318');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, sz * 0.7);
    ctx.quadraticCurveTo(-sz * 1.15, -sz * 0.15, -sz * 0.45, -sz * 0.85);
    ctx.quadraticCurveTo(0, -sz * 0.42, sz * 0.45, -sz * 0.85);
    ctx.quadraticCurveTo(sz * 1.15, -sz * 0.15, 0, sz * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function step(now) {
    if (!active) { raf = 0; return; }
    raf = requestAnimationFrame(step);
    if (overlayEl.style.display === 'none' || overlayEl.dataset.entryState === 'paused') {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      lastT = now;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    t += dt;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 1. Breathing warm golden sunbeam glow from upper mountain valley
    const sunPulse = 0.09 + Math.sin(t * 0.45) * 0.025;
    const sunGrad = ctx.createRadialGradient(W * 0.48, H * 0.24, 10, W * 0.48, H * 0.28, W * 0.56);
    sunGrad.addColorStop(0, `rgba(255, 212, 134, ${sunPulse.toFixed(3)})`);
    sunGrad.addColorStop(0.5, `rgba(246, 178, 92, ${(sunPulse * 0.42).toFixed(3)})`);
    sunGrad.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Slow drifting river mist ribbons
    for (const m of mists) {
      m.x = (m.x + m.speed * dt) % 1.45;
      const mx = (m.x - 0.22) * W;
      const my = m.y * H;
      const rx = m.rx * W;
      const ry = m.ry * H;
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(1, ry / rx);
      const mg = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      mg.addColorStop(0, `rgba(235, 224, 198, ${m.alpha})`);
      mg.addColorStop(1, 'rgba(235, 224, 198, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Rising warm lantern sparks & golden dust motes
    for (const e of embers) {
      e.x = (e.x + (e.vx + Math.sin(t * 0.7 + e.phase) * 0.004) * dt + 1) % 1;
      e.y = (e.y + e.vy * dt + 1) % 1;
      const blink = 0.35 + 0.65 * Math.pow(Math.sin(t * 1.9 + e.phase) * 0.5 + 0.5, 1.5);
      const ex = e.x * W, ey = e.y * H;
      const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, e.r * 3.8);
      eg.addColorStop(0, e.warm ? `rgba(255, 228, 152, ${(0.72 * blink).toFixed(3)})` : `rgba(218, 245, 230, ${(0.55 * blink).toFixed(3)})`);
      eg.addColorStop(1, 'rgba(255, 190, 96, 0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(ex, ey, e.r * 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Drifting golden ginkgo leaves
    for (const l of leaves) {
      l.x = (l.x + (l.vx + Math.sin(t * 0.8 + l.phase) * 0.008) * dt) % 1.08;
      l.y = (l.y + l.vy * dt) % 1.08;
      l.rot += l.spin * dt;
      drawLeaf((l.x - 0.04) * W, (l.y - 0.04) * H, l.size, l.rot, t * 2.2 + l.phase, l.alpha);
    }
  }

  raf = requestAnimationFrame(step);

  return {
    setActive(flag) {
      const next = Boolean(flag);
      if (next === active) return;
      active = next;
      if (active && !raf) {
        lastT = performance.now();
        raf = requestAnimationFrame(step);
      } else if (!active && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    },
    dispose() {
      active = false;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      canvas.remove();
    }
  };
}

// A restrained looping camera rail for the title vista. The four beats mirror
// the arrival route so the underlying 3D scene keeps moving while the entry UI
// is visible. Consumers only need the sampled position and look target.
export const TITLE_CAMERA_KEYFRAMES = Object.freeze([
  Object.freeze({at: 0, position: [-16, 11, 214], target: [-40, 3.2, 172], label: 'wudang-cloud-sea'}),
  Object.freeze({at: 0.28, position: [-104, 11, 211], target: [-104, 3.8, 198], label: 'mist-bridge-waterfall'}),
  Object.freeze({at: 0.62, position: [-23, 8, 193], target: [-41, 3.1, 172], label: 'sansi-town-lanterns'}),
  Object.freeze({at: 0.84, position: [-54, 5.8, 184], target: [-62, 1.8, 174], label: 'hero-handoff'}),
  Object.freeze({at: 1, position: [-16, 11, 214], target: [-40, 3.2, 172], label: 'wudang-cloud-sea'})
]);

function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function createTitleCameraTrack({keyframes = TITLE_CAMERA_KEYFRAMES, duration = 24} = {}) {
  const frames = Array.isArray(keyframes) && keyframes.length > 1 ? keyframes : TITLE_CAMERA_KEYFRAMES;
  const span = Math.max(1, Number(duration) || 24);
  return {
    duration: span,
    sample(time = 0) {
      const phase = ((Number(time) || 0) / span) % 1;
      const normalized = phase < 0 ? phase + 1 : phase;
      let left = frames[0], right = frames[1];
      for (let i = 1; i < frames.length; i += 1) {
        if (normalized <= frames[i].at + 1e-6) { left = frames[i - 1]; right = frames[i]; break; }
      }
      const spanAt = Math.max(1e-6, right.at - left.at);
      const k = smoothstep((normalized - left.at) / spanAt);
      const mix = (a, b) => a.map((value, i) => value + (b[i] - value) * k);
      return {position: mix(left.position, right.position), target: mix(left.target, right.target), label: normalized === 0 ? left.label : right.label};
    }
  };
}
