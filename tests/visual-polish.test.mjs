import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  shadowHalfExtent,
  snapShadowAnchor,
  createShadowTracker,
  createChineseAtmosphere,
  applyChinesePaletteToLibrary,
  deriveStatuePbrBuffers
} from '../world/visual-polish.js';

class MockColor {
  constructor(hex = 0) { this.isColor = true; this.r = ((hex >> 16) & 255) / 255; this.g = ((hex >> 8) & 255) / 255; this.b = (hex & 255) / 255; }
  copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  multiplyScalar(s) { this.r *= s; this.g *= s; this.b *= s; return this; }
  lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
}

test('shadowHalfExtent stays significantly tighter than the legacy 102 m static frustum', () => {
  assert.ok(shadowHalfExtent({ qualityLevel: 2, touch: false }) <= 64);
  assert.ok(shadowHalfExtent({ qualityLevel: 1, touch: false }) <= 56);
  assert.ok(shadowHalfExtent({ qualityLevel: 1, touch: true }) <= 48);
  assert.ok(shadowHalfExtent({ qualityLevel: 0, touch: true }) <= 46);
});

test('snapShadowAnchor quantises sub-texel micro-steps and tracks distant highroad coordinates', () => {
  const dir = { x: 0.6, y: 0.6, z: 0.529 };
  const a = snapShadowAnchor({ x: 10, y: 0, z: 20 }, dir, 54, 2048);
  const b = snapShadowAnchor({ x: 10.01, y: 0, z: 20.01 }, dir, 54, 2048);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.02);

  const far = snapShadowAnchor({ x: -680, y: 12, z: -20 }, dir, 54, 2048);
  assert.ok(Math.hypot(far.x - (-680), far.y - 12, far.z - (-20)) < a.texelStep * 2);
});

test('createShadowTracker avoids redundant refreshes on tiny moves and updates on travel', () => {
  let projections = 0;
  let matrixUpdates = 0;
  const sun = {
    position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    target: {
      position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      updateMatrixWorld() { matrixUpdates++; }
    },
    shadow: {
      mapSize: { x: 2048, y: 2048 },
      camera: { left: 0, right: 0, top: 0, bottom: 0, near: 0, far: 0, updateProjectionMatrix() { projections++; } }
    }
  };
  const tracker = createShadowTracker(sun, { distance: 200, minMove: 1.8 });
  const dir = { x: 0.5, y: 0.7, z: 0.5 };

  const first = tracker.update({ x: 0, y: 0, z: 34 }, dir, { qualityLevel: 2, touch: false });
  assert.equal(first.dirty, true);
  assert.equal(projections, 1);
  assert.equal(matrixUpdates, 1);
  assert.equal(sun.shadow.camera.right, 62);

  const micro = tracker.update({ x: 0.4, y: 0, z: 34.3 }, dir, { qualityLevel: 2, touch: false });
  assert.equal(micro.dirty, false);
  assert.equal(matrixUpdates, 1);

  const moved = tracker.update({ x: 0, y: 0, z: 28 }, dir, { qualityLevel: 2, touch: false });
  assert.equal(moved.dirty, true);
  assert.equal(matrixUpdates, 2);
  assert.equal(projections, 1);
});

test('Chinese atmosphere enhances architectural materials without recompiling on hd2d toggle', () => {
  const atmosphere = createChineseAtmosphere({ Color: MockColor });
  const makeMat = () => ({ isMeshStandardMaterial: true, userData: {}, needsUpdate: false });
  const M = { ashlar: makeMat(), paving: makeMat(), wood: makeMat(), tile: makeMat(), cliff: makeMat() };
  assert.equal(applyChinesePaletteToLibrary(M, atmosphere), 5);
  assert.equal(typeof M.ashlar.onBeforeCompile, 'function');
  assert.match(M.ashlar.customProgramCacheKey(), /sansi-cn-wall/);
  assert.match(M.paving.customProgramCacheKey(), /sansi-cn-ground/);

  // Toggling visual style only mutates the live uniform; materials keep their compiled program.
  M.ashlar.needsUpdate = false;
  atmosphere.setStyle('hd2d');
  assert.equal(atmosphere.uniforms.uPolishHd2d.value, 1);
  assert.equal(M.ashlar.needsUpdate, false);
  atmosphere.setStyle('3d');
  assert.equal(atmosphere.uniforms.uPolishHd2d.value, 0);
});

test('deriveStatuePbrBuffers separates gilded gold, matte stone and recessed crevices', () => {
  const w = 8, h = 8;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      if (x < 3) {
        // Warm gilded gold patch
        rgba[p] = 228; rgba[p + 1] = 178; rgba[p + 2] = 74; rgba[p + 3] = 255;
      } else if (x < 6) {
        // Neutral matte carved stone patch
        rgba[p] = 152; rgba[p + 1] = 148; rgba[p + 2] = 142; rgba[p + 3] = 255;
      } else {
        // Dark carved crevice
        rgba[p] = 28; rgba[p + 1] = 24; rgba[p + 2] = 20; rgba[p + 3] = 255;
      }
    }
  }
  const { normal, orm } = deriveStatuePbrBuffers(rgba, w, h);
  const sample = (x, y) => {
    const p = (y * w + x) * 4;
    return {
      roughness: orm[p + 1] / 255,
      metalness: orm[p + 2] / 255,
      nz: (normal[p + 2] / 255) * 2 - 1
    };
  };
  const gold = sample(1, 4);
  const stone = sample(4, 4);
  const crevice = sample(7, 4);

  assert.ok(gold.metalness > stone.metalness + 0.25, JSON.stringify({ gold, stone }));
  assert.ok(gold.roughness < stone.roughness - 0.15, JSON.stringify({ gold, stone }));
  assert.ok(crevice.roughness >= stone.roughness, JSON.stringify({ crevice, stone }));
  assert.ok(crevice.metalness <= 0.1, JSON.stringify(crevice));
  assert.ok(gold.nz > 0.5 && stone.nz > 0.5, JSON.stringify({ gold, stone }));
});

test('optimized shield.glb stays within low-poly gear budget and preserves mesh structure', () => {
  const buf = fs.readFileSync(new URL('../models/road/shield.glb', import.meta.url));
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF');
  assert.ok(buf.length <= 80 * 1024, `shield.glb too large: ${buf.length} bytes`);
  const jlen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  assert.equal(gltf.meshes.length, 2);
  assert.deepEqual(gltf.meshes.map(m => m.name), ['编藤盾面', '木托']);
  let tris = 0;
  for (const m of gltf.meshes) {
    for (const p of m.primitives) {
      tris += gltf.accessors[p.indices].count / 3;
    }
  }
  assert.ok(tris >= 400 && tris <= 2500, `unexpected shield triangle count: ${tris}`);
});
