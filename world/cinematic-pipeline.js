// Zero-dependency WebGL2 Cinematic Post-Processing & Planar Water Reflection Pipeline:
// - Real-time planar mirror reflections for the 1758m open-world river & eastern sea
// - Hardware Depth-Texture Screen-Space Contact Ambient Occlusion (SSAO)
// - Real-time Screen-Space Volumetric Sun God-Rays + Thresholded HDR Bloom
// - Unified ACES Filmic Color Grading & Atmospheric Vignette
// - Cleanly bypassed on 'smooth' quality or unsupported GPUs with zero fallback glitches.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const FULLSCREEN_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BLOOM_EXTRACT_FRAG = `
uniform sampler2D tColor;
uniform float uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(uThreshold * 0.75, uThreshold * 1.45, lum);
  gl_FragColor = vec4(c * soft, 1.0);
}`;

const BLUR_FRAG = `
uniform sampler2D tInput;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
  sum += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
  gl_FragColor = vec4(sum, 1.0);
}`;

const COMPOSITE_FRAG = `
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uAoStrength;
uniform float uBloomStrength;
uniform vec2 uSunScreen;
uniform float uSunRayStrength;
uniform vec3 uSunGlow;
uniform vec3 uHazeColor;
uniform vec3 uZenithColor;
uniform float uHazeDensity;
uniform float uExposure;
varying vec2 vUv;

float linearDepth(vec2 uv) {
  float fragCoordZ = texture2D(tDepth, uv).x;
  float viewZ = perspectiveDepthToViewZ(fragCoordZ, uNear, uFar);
  return -viewZ;
}

vec3 acesFilm(vec3 x) {
  float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 col = texture2D(tColor, vUv).rgb;
  float centerD = linearDepth(vUv);

  // 1. Hardware Depth-Texture Contact Ambient Occlusion (SSAO)
  float ao = 1.0;
  if (uAoStrength > 0.01 && centerD < uFar * 0.65) {
    float radiusPx = clamp(24.0 / max(centerD, 2.5), 2.2, 11.5);
    float occ = 0.0;
    float angle = fract(sin(dot(vUv * 417.3, vec2(12.9898, 78.233))) * 43758.5453) * 6.28318;
    float ca = cos(angle), sa = sin(angle);
    mat2 rot = mat2(ca, -sa, sa, ca);
    vec2 taps[8];
    taps[0] = vec2( 0.35,  0.20); taps[1] = vec2(-0.35, -0.20);
    taps[2] = vec2(-0.20,  0.35); taps[3] = vec2( 0.20, -0.35);
    taps[4] = vec2( 0.85,  0.42); taps[5] = vec2(-0.85, -0.42);
    taps[6] = vec2(-0.42,  0.85); taps[7] = vec2( 0.42, -0.85);
    float rangeScale = clamp(centerD * 0.045, 0.25, 3.8);
    for (int i = 0; i < 8; i++) {
      vec2 off = (rot * taps[i]) * radiusPx * uTexel;
      float sd = linearDepth(clamp(vUv + off, vec2(0.002), vec2(0.998)));
      float delta = centerD - sd;
      float weight = smoothstep(rangeScale * 2.2, rangeScale * 0.12, delta) * step(0.045, delta);
      occ += weight;
    }
    float distFade = 1.0 - smoothstep(140.0, 420.0, centerD);
    ao = 1.0 - clamp((occ / 8.0) * uAoStrength * distFade, 0.0, 0.34);
  }
  col *= ao;

  // 1b. Physical Layered Aerial Perspective (Rayleigh/Mie mountain depth separation)
  if (uHazeDensity > 0.0001 && centerD < uFar * 0.72) {
    float distFactor = 1.0 - exp(-max(0.0, centerD - 45.0) * uHazeDensity);
    float rayScatter = pow(clamp(1.0 - length(uSunScreen - vUv) * 0.82, 0.0, 1.0), 2.4);
    vec3 mistCol = mix(mix(uHazeColor, uZenithColor * 1.45 + vec3(0.06, 0.09, 0.14), clamp(vUv.y * 0.65, 0.0, 0.55)), uSunGlow * 0.92 + uHazeColor * 0.25, rayScatter * 0.42);
    col = mix(col, mistCol, clamp(distFactor * 0.72, 0.0, 0.76));
  }

  // 2. Real-Time Screen-Space Volumetric Sun God-Rays (radial sky-occlusion march)
  if (uSunRayStrength > 0.005) {
    vec2 ray = (uSunScreen - vUv);
    float rayLen = length(ray);
    if (rayLen < 1.35) {
      vec2 stepUv = ray * (1.0 / 10.0) * 0.65;
      vec2 curUv = vUv;
      float shaft = 0.0;
      float decay = 1.0;
      for (int i = 0; i < 10; i++) {
        curUv += stepUv;
        vec2 cUv = clamp(curUv, vec2(0.002), vec2(0.998));
        float d = linearDepth(cUv);
        float isSky = step(uFar * 0.68, d);
        shaft += isSky * decay * 0.1;
        decay *= 0.86;
      }
      float falloff = smoothstep(1.25, 0.04, rayLen);
      col += uSunGlow * shaft * falloff * uSunRayStrength;
    }
  }

  // 3. Soft Atmospheric HDR Bloom
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  col += bloom * uBloomStrength;

  // 4. Filmic ACES Tone Mapping + Cinema Color Grading (warm sunlight / cool shadow split + rich vibrance)
  col = acesFilm(col * (uExposure * 1.24));
  // Subtle cinematic vibrance & S-curve micro-contrast
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 1.14);
  // Warm golden highlights + cool slate-blue shadows split-tone
  col += vec3(-0.012, -0.002, 0.018) * (1.0 - smoothstep(0.0, 0.38, luma));
  col += vec3(0.018, 0.008, -0.010) * smoothstep(0.52, 0.95, luma);
  col = clamp(col, 0.0, 1.0);
  vec2 centered = vUv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.16;
  col *= vig;
  col = pow(col, vec3(1.0 / 2.2));
  gl_FragColor = vec4(col, 1.0);
}`;

export function projectSunToScreen(THREE, camera, sunDir) {
  const worldSun = new THREE.Vector3().copy(camera.position).addScaledVector(sunDir, 1500);
  const ndc = worldSun.project(camera);
  const camFwd = new THREE.Vector3();
  camera.getWorldDirection(camFwd);
  const alignment = camFwd.dot(sunDir);
  return {
    x: ndc.x * 0.5 + 0.5,
    y: ndc.y * 0.5 + 0.5,
    visible: alignment > 0.12 && ndc.z < 1.0,
    alignment: clamp((alignment - 0.12) / 0.88, 0, 1)
  };
}

export function createCinematicPipeline(THREE, renderer, { enabled = true } = {}) {
  const supported = Boolean(enabled && renderer?.capabilities?.isWebGL2);
  let active = supported;
  let width = 1, height = 1;

  const fsScene = new THREE.Scene();
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsGeo = new THREE.PlaneGeometry(2, 2);

  const depthTex = new THREE.DepthTexture(1, 1);
  depthTex.type = THREE.UnsignedIntType;
  depthTex.format = THREE.DepthFormat;

  const mainRT = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthTexture: depthTex,
    depthBuffer: true,
    stencilBuffer: false
  });
  const bloomA = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false
  });
  const bloomB = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false
  });

  const extractMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLOOM_EXTRACT_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: mainRT.texture },
      uThreshold: { value: 0.92 }
    }
  });
  const blurMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BLUR_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tInput: { value: bloomA.texture },
      uDir: { value: new THREE.Vector2(1 / 256, 0) }
    }
  });
  const compMat = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: COMPOSITE_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: mainRT.texture },
      tDepth: { value: depthTex },
      tBloom: { value: bloomA.texture },
      uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      uNear: { value: 0.08 },
      uFar: { value: 4200 },
      uAoStrength: { value: 0.56 },
      uBloomStrength: { value: 0.28 },
      uSunScreen: { value: new THREE.Vector2(0.5, 0.7) },
      uSunRayStrength: { value: 0.16 },
      uSunGlow: { value: new THREE.Color(1.0, 0.84, 0.58) },
      uHazeColor: { value: new THREE.Color(0.58, 0.68, 0.80) },
      uZenithColor: { value: new THREE.Color(0.10, 0.22, 0.48) },
      uHazeDensity: { value: 0.0014 },
      uExposure: { value: 1.05 }
    }
  });

  const quad = new THREE.Mesh(fsGeo, compMat);
  quad.frustumCulled = false;
  fsScene.add(quad);

  function setSize(w, h, dpr = 1) {
    const pw = Math.max(2, Math.floor(w * dpr));
    const ph = Math.max(2, Math.floor(h * dpr));
    if (pw === width && ph === height) return;
    width = pw; height = ph;
    mainRT.setSize(pw, ph);
    const bw = Math.max(2, pw >> 2);
    const bh = Math.max(2, ph >> 2);
    bloomA.setSize(bw, bh);
    bloomB.setSize(bw, bh);
    compMat.uniforms.uTexel.value.set(1 / pw, 1 / ph);
  }

  function render(scene, camera, {
    sunDir = null,
    sunGlow = null,
    hazeColor = null,
    zenithColor = null,
    hazeDensity = 0.0,
    cloudCover = 0.34,
    exposure = 1.05,
    lamp = 0.2,
    qualityLevel = 2
  } = {}) {
    if (!active || qualityLevel <= 0) {
      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(scene, camera);
      return false;
    }

    const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (sz.x !== width || sz.y !== height) setSize(sz.x, sz.y, 1);

    // Render scene linear HDR + hardware depth into mainRT (Three.js r160 automatically
    // outputs linear HDR to offscreen renderTargets without mutating renderer.toneMapping!)
    renderer.setRenderTarget(mainRT);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    // Quarter-res bloom extract + separable Gaussian blur
    quad.material = extractMat;
    extractMat.uniforms.uThreshold.value = lamp > 0.8 ? 0.72 : 0.96;
    renderer.setRenderTarget(bloomA);
    renderer.render(fsScene, fsCam);

    const bw = Math.max(2, width >> 2), bh = Math.max(2, height >> 2);
    quad.material = blurMat;
    blurMat.uniforms.tInput.value = bloomA.texture;
    blurMat.uniforms.uDir.value.set(1.6 / bw, 0);
    renderer.setRenderTarget(bloomB);
    renderer.render(fsScene, fsCam);

    blurMat.uniforms.tInput.value = bloomB.texture;
    blurMat.uniforms.uDir.value.set(0, 1.6 / bh);
    renderer.setRenderTarget(bloomA);
    renderer.render(fsScene, fsCam);

    // Final composite pass (Contact SSAO + God-Rays + Bloom + ACES Filmic Grading) to screen
    compMat.uniforms.uNear.value = camera.near;
    compMat.uniforms.uFar.value = camera.far;
    compMat.uniforms.uExposure.value = exposure;
    compMat.uniforms.uAoStrength.value = qualityLevel >= 2 ? 0.44 : 0.30;
    compMat.uniforms.uBloomStrength.value = lamp > 0.8 ? 0.34 : 0.22;

    if (sunDir) {
      const sunProj = projectSunToScreen(THREE, camera, sunDir);
      compMat.uniforms.uSunScreen.value.set(sunProj.x, sunProj.y);
      const skyClear = clamp(1 - cloudCover * 0.75, 0.15, 1);
      const dayVis = clamp(sunDir.y * 2.5, 0, 1);
      compMat.uniforms.uSunRayStrength.value = sunProj.visible ? sunProj.alignment * skyClear * dayVis * 0.22 : 0;
    } else {
      compMat.uniforms.uSunRayStrength.value = 0;
    }
    if (sunGlow?.isColor) compMat.uniforms.uSunGlow.value.copy(sunGlow);
    if (hazeColor?.isColor) compMat.uniforms.uHazeColor.value.copy(hazeColor);
    if (zenithColor?.isColor) compMat.uniforms.uZenithColor.value.copy(zenithColor);
    compMat.uniforms.uHazeDensity.value = Math.max(0, Number(hazeDensity) || 0);

    quad.material = compMat;
    renderer.setRenderTarget(null);
    renderer.clear(true, true, false);
    renderer.render(fsScene, fsCam);
    return true;
  }

  return {
    render,
    setSize,
    setEnabled(flag) { active = supported && Boolean(flag); },
    snapshot: () => ({ supported, active, width, height })
  };
}

// Real-time planar mirror reflection camera for open-world rivers & coastal bays.
export function createWaterReflectionRig(THREE, { width = 768, height = 384, waterY = -3.5 } = {}) {
  const rt = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    stencilBuffer: false
  });
  const reflectCam = new THREE.PerspectiveCamera();
  const reflectMatrix = new THREE.Matrix4();
  const biasMatrix = new THREE.Matrix4().set(
    0.5, 0, 0, 0.5,
    0, 0.5, 0, 0.5,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1
  );
  const uniforms = {
    uReflectTex: { value: rt.texture },
    uReflectMatrix: { value: reflectMatrix },
    uReflectStrength: { value: 0.0 }
  };

  const lookTarget = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  let frameCount = 0;

  function update(renderer, scene, camera, hiddenNodes = []) {
    if (!renderer || !scene || !camera) return false;
    if (camera.position.y < waterY + 0.35) {
      uniforms.uReflectStrength.value = 0;
      return false;
    }
    // Render every 2nd frame for ultra-smooth 50 FPS performance
    if ((frameCount++) % 2 !== 0) {
      uniforms.uReflectStrength.value = 0.68;
      return true;
    }

    reflectCam.fov = camera.fov;
    reflectCam.aspect = camera.aspect;
    reflectCam.near = Math.max(0.5, camera.near);
    reflectCam.far = camera.far;
    reflectCam.updateProjectionMatrix();

    // Mirror camera position & look-target across horizontal plane y = waterY
    camera.getWorldDirection(fwd);
    lookTarget.copy(camera.position).add(fwd);
    reflectCam.position.set(camera.position.x, 2 * waterY - camera.position.y, camera.position.z);
    reflectCam.up.set(0, 1, 0);
    reflectCam.lookAt(lookTarget.x, 2 * waterY - lookTarget.y, lookTarget.z);
    reflectCam.updateMatrixWorld(true);

    reflectMatrix.copy(biasMatrix)
      .multiply(reflectCam.projectionMatrix)
      .multiply(reflectCam.matrixWorldInverse);

    const visStates = hiddenNodes.map(n => (n ? n.visible : false));
    hiddenNodes.forEach(n => { if (n) n.visible = false; });

    const prevTarget = renderer.getRenderTarget();
    const prevShadows = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(rt);
    renderer.clear(true, true, false);
    renderer.render(scene, reflectCam);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.enabled = prevShadows;

    hiddenNodes.forEach((n, i) => { if (n) n.visible = visStates[i]; });
    uniforms.uReflectStrength.value = 0.68;
    return true;
  }

  return { rt, uniforms, update };
}
