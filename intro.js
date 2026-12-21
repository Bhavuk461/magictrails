/* ═══════════════════════════════════════════════════════════════════════════
   MAGICTRAILS — INITIAL DAWN INTRO ("Deodar Pass at First Light")

   Two-pass WebGL1 procedural ASCII overlay for index.html only:
     Pass 1 renders a 3D raymarched Himalayan pass, pine canopy, volumetric
            god-rays, and a 3D flapping crow/raptor shadow into a tiny
            (COLS × ROWS) cell framebuffer (~5k–12k cells, <0.6 ms/frame).
     Pass 2 converts that HDR cell buffer into native-DPR dual paper+ink ASCII
            with Gumbel-dithered perceptual glyph matching, 2D Sobel contour
            slashes (/ and \), backlit feather vanes, and an organic Alpenglow
            Mist Burn-Off transition: sunlit clouds clear from the pass outward
            with a golden-lit evaporating rim, characters thin and lift gently
            on thermals, and mountain ridges + the centered crow dissolve last
            directly over the live MagicTrails hero.

   Lifecycle & safeguards:
     - Runs only when <head> bootstrap marks html.mt-intro-pending (skipped on
       repeat visits in the same session, prefers-reduced-motion, and #section
       deep links; pass ?intro=1 to force a replay).
     - Automatically scales down on MT.lite devices and portrait phones.
     - Instant skip on tap, click, wheel, touch swipe, or keypress.
     - Releases its WebGL context and removes itself from the DOM once done.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var docEl = document.documentElement;
  var root = document.getElementById('mt-intro');

  function dispatchReveal() {
    try {
      window.dispatchEvent(new CustomEvent('mt:intro-reveal'));
    } catch (e) {
      var ev = document.createEvent('Event');
      ev.initEvent('mt:intro-reveal', false, false);
      window.dispatchEvent(ev);
    }
  }

  function markSeen() {
    try { sessionStorage.setItem('mt_intro_seen', '1'); } catch (e) {}
  }

  function abortToHero() {
    docEl.classList.remove('mt-intro-pending', 'mt-intro-free');
    if (root && root.parentNode) root.parentNode.removeChild(root);
    dispatchReveal();
  }

  if (!docEl.classList.contains('mt-intro-pending') || !root) {
    if (root && root.parentNode) root.parentNode.removeChild(root);
    return;
  }

  var canvas = root.querySelector('.mt-intro__canvas');
  var elevEl = root.querySelector('[data-intro-elev]');
  var hudEl = root.querySelector('.mt-intro__hud');
  if (!canvas) { abortToHero(); return; }

  var gl = null;
  try {
    gl = canvas.getContext('webgl', {
      alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false,
      antialias: false, depth: false, stencil: false, powerPreference: 'high-performance'
    }) || canvas.getContext('experimental-webgl', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false
    });
  } catch (e) { gl = null; }

  if (!gl) { markSeen(); abortToHero(); return; }

  var LITE = !!(window.MT && window.MT.lite);

  /* ── 1. Density-Measured Glyph Atlas (21 ramp chars + directional strokes) ── */
  function buildGlyphAtlasTexture() {
    var rawRamp = ' .,:;r*+tivcoxXJ$B#@%';
    var tileW = 32, tileH = 64, slots = 32;

    var tmp = document.createElement('canvas');
    tmp.width = tileW; tmp.height = tileH;
    var tc = tmp.getContext('2d', { willReadFrequently: true });
    var fontSpec = '600 46px Menlo, Consolas, "DejaVu Sans Mono", ui-monospace, monospace';

    var measured = [];
    for (var i = 0; i < rawRamp.length; i++) {
      var ch = rawRamp[i];
      tc.clearRect(0, 0, tileW, tileH);
      tc.fillStyle = '#fff';
      tc.font = fontSpec;
      tc.textAlign = 'center';
      tc.textBaseline = 'middle';
      tc.fillText(ch, tileW * 0.5, tileH * 0.54);
      var img = tc.getImageData(0, 0, tileW, tileH).data;
      var sum = 0;
      for (var p = 3; p < img.length; p += 4) sum += img[p];
      measured.push({ ch: ch, sum: sum });
    }
    measured.sort(function (a, b) { return a.sum - b.sum; });

    var ordered = measured.map(function (m) { return m.ch; });
    ordered.push('/', '\\', '-', '|');

    var sheet = document.createElement('canvas');
    sheet.width = slots * tileW;
    sheet.height = tileH;
    var sc = sheet.getContext('2d');
    sc.fillStyle = '#000';
    sc.fillRect(0, 0, sheet.width, sheet.height);
    sc.fillStyle = '#fff';
    sc.font = fontSpec;
    sc.textAlign = 'center';
    sc.textBaseline = 'middle';
    for (var k = 0; k < ordered.length; k++) {
      if (ordered[k] !== ' ') {
        sc.fillText(ordered[k], k * tileW + tileW * 0.5, tileH * 0.54);
      }
    }

    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /* ── 2. Shared Articulated Jagged-Wing Silhouette GLSL ──────────────────── */
  var GLSL_BIRD_SHAPE = [
    'vec3 evalBirdShape(vec2 loc, float flap, float bend, float jitter, float headTilt) {',
    '  float x = loc.x;',
    '  float y = loc.y;',
    '  float ax = abs(x);',
    '  if (ax > 1.56 || y > 1.25 || y < -1.18) return vec3(0.0);',

    '  float wristX = 0.46;',
    '  float innerH = ax * (0.36 + flap * 0.56);',
    '  float wristY = wristX * (0.36 + flap * 0.56);',
    '  float outerDx = max(0.0, ax - wristX);',
    '  float outerSlope = -0.32 + flap * 0.62 - bend * 0.68;',
    '  float outerH = wristY + outerDx * outerSlope - outerDx * outerDx * (0.28 + bend * 0.24);',
    '  float wingY = ax < wristX ? innerH : outerH;',
    '  wingY += x * 0.06 + jitter * 0.065 * smoothstep(0.35, 1.35, ax) * sin(ax * 19.0);',

    '  float baseChord = 0.34 * max(0.0, 1.0 - ax * 0.54) * (1.0 + 0.32 * exp(-pow((ax - 0.36) / 0.26, 2.0)));',
    '  float jagTrail = 0.055 * (abs(fract(ax * 7.5 + jitter * 0.4) * 2.0 - 1.0) - 0.5) * smoothstep(0.18, 0.95, ax);',
    '  float dyWing = y - wingY;',
    '  float halfC = baseChord * 0.56 + (dyWing < 0.0 ? jagTrail : 0.0);',

    '  float wingCov = 0.0;',
    '  if (ax < 1.44) {',
    '    if (ax > 0.94) {',
    '      float tipP = (ax - 0.94) / 0.50;',
    '      float finger = sin((dyWing * 20.0) - tipP * (3.2 + bend * 1.4));',
    '      halfC *= mix(1.0, 0.48 + 0.62 * smoothstep(-0.15, 0.35, finger), smoothstep(0.0, 0.28, tipP));',
    '    }',
    '    wingCov = smoothstep(halfC * 1.16, halfC * 0.54, abs(dyWing)) * smoothstep(1.44, 1.22, ax);',
    '  }',

    '  float headCov = 0.0;',
    '  if (y > -0.04 && y < 0.46) {',
    '    float hw = 0.12 * (1.0 - max(0.0, y) / 0.50) + 0.028;',
    '    float hx = x - y * headTilt;',
    '    headCov = smoothstep(hw * 1.24, hw * 0.64, abs(hx)) * smoothstep(0.46, 0.32, y);',
    '  }',

    '  float tailCov = 0.0;',
    '  if (y <= 0.02 && y > -0.58) {',
    '    float ty = -y;',
    '    float tw = ty < 0.34 ? (0.07 + ty * 0.48) : (0.23 * max(0.0, 1.0 - (ty - 0.34) / 0.24));',
    '    float tx = x + ty * (headTilt * 0.32 - flap * 0.05);',
    '    tailCov = smoothstep(tw * 1.20, tw * 0.65, abs(tx)) * smoothstep(0.58, 0.44, ty);',
    '  }',

    '  float cov = max(wingCov, max(headCov, tailCov));',
    '  float vane = exp(-pow(dyWing / max(0.04, baseChord * 0.20), 2.0)) * smoothstep(0.14, 0.42, ax) * smoothstep(1.32, 0.72, ax);',
    '  float side = x >= 0.0 ? 1.0 : -1.0;',
    '  return vec3(cov, vane, side);',
    '}'
  ].join('\n');

  var VS_QUAD = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = aPos * 0.5 + 0.5;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  /* ── 3. Pass 1: 3D Himalayan Pass + Volumetric Mist + Flapping Shadow ──── */
  var FS_SCENE = [
    'precision highp float;',
    'varying vec2 vUv;',
    'uniform float uAspect;',
    'uniform float uFov;',
    'uniform float uTime;',
    'uniform float uLite;',
    'uniform vec3  uSunDir;',
    'uniform vec3  uBirdPos;',
    'uniform float uBirdScale;',
    'uniform float uBirdBank;',
    'uniform float uBirdFlap;',
    'uniform float uBirdBend;',
    'uniform float uBirdJitter;',
    'uniform float uHeadTilt;',

    'float hash21(vec2 p) {',
    '  p = fract(p * vec2(234.34, 435.345));',
    '  p += dot(p, p + 34.23);',
    '  return fract(p.x * p.y);',
    '}',

    'float vnoise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = hash21(i);',
    '  float b = hash21(i + vec2(1.0, 0.0));',
    '  float c = hash21(i + vec2(0.0, 1.0));',
    '  float d = hash21(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',

    'float ridgedFbm(vec2 p) {',
    '  float s = 0.0, amp = 0.52;',
    '  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);',
    '  for (int i = 0; i < 4; i++) {',
    '    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);',
    '    s += n * n * amp;',
    '    p = rot * p * 2.12 + vec2(3.7, 1.9);',
    '    amp *= 0.48;',
    '  }',
    '  return s;',
    '}',

    'float terrainH(vec2 xz) {',
    '  float z = xz.y;',
    '  float passCenter = 0.55 + sin(z * 0.13) * 0.72;',
    '  float valleyX = abs(xz.x - passCenter);',
    '  float wallSlope = smoothstep(0.55, 4.6, valleyX);',
    '  float ridge = ridgedFbm(xz * 0.18 + vec2(1.6, -0.5));',
    '  float farScale = smoothstep(2.5, 16.0, z);',
    '  float h = -0.45 + wallSlope * (3.6 + farScale * 4.8) + ridge * (1.85 + farScale * 3.8) * (0.30 + 0.70 * wallSlope);',
    '  float passGap = 1.0 - 0.78 * exp(-pow((xz.x - 1.15) / 3.1, 2.0));',
    '  h += smoothstep(13.5, 25.0, z) * (4.1 * passGap + ridge * 3.4);',
    '  float nearMask = smoothstep(1.5, 4.0, z) * (1.0 - smoothstep(7.8, 13.0, z)) * smoothstep(0.60, 2.9, valleyX);',
    '  float crowns = pow(vnoise(xz * 2.7 + vec2(0.3, 1.9)), 1.5) * 1.95;',
    '  h += nearMask * crowns;',
    '  return h;',
    '}',

    'vec3 terrainNormal(vec2 xz) {',
    '  vec2 e = vec2(0.10, 0.0);',
    '  return normalize(vec3(terrainH(xz - e.xy) - terrainH(xz + e.xy), 2.0 * e.x, terrainH(xz - e.yx) - terrainH(xz + e.yx)));',
    '}',

    GLSL_BIRD_SHAPE,

    'float birdShadowRay(vec3 p, vec3 sDir) {',
    '  float denom = max(0.001, sDir.z);',
    '  float t = (uBirdPos.z - p.z) / denom;',
    '  if (t <= 0.0 || t > 18.0) return 1.0;',
    '  vec3 hit = p + sDir * t;',
    '  vec2 d = (hit.xy - uBirdPos.xy) / uBirdScale;',
    '  float cb = cos(uBirdBank), sb = sin(uBirdBank);',
    '  vec2 loc = vec2(d.x * cb + d.y * sb, -d.x * sb + d.y * cb);',
    '  float occ = evalBirdShape(loc, uBirdFlap, uBirdBend, uBirdJitter, uHeadTilt).x;',
    '  return 1.0 - occ * 0.90;',
    '}',

    'void main() {',
    '  vec2 ndc = (vUv - 0.5) * 2.0;',
    '  ndc.x *= uAspect;',

    '  vec3 ro = vec3(sin(uTime * 0.22) * 0.35, 1.85 + uTime * 0.07, uTime * 0.42);',
    '  vec3 fwd = normalize(vec3(0.09, 0.14, 1.0));',
    '  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));',
    '  vec3 up = cross(right, fwd);',
    '  vec3 rd = normalize(fwd * uFov + right * ndc.x + up * ndc.y);',

    '  float t = 1.2;',
    '  float maxT = 32.0;',
    '  bool hit = false;',
    '  for (int i = 0; i < 38; i++) {',
    '    if (uLite > 0.5 && i >= 22) break;',
    '    vec3 p = ro + rd * t;',
    '    float h = p.y - terrainH(p.xz);',
    '    if (h < 0.025 * t) { hit = true; break; }',
    '    t += clamp(h * 0.48, 0.14, 1.65);',
    '    if (t > maxT) break;',
    '  }',

    '  float sunCos = max(0.0, dot(rd, uSunDir));',
    '  float sunDisk = smoothstep(0.991, 0.9985, sunCos);',
    '  float sunHalo = pow(sunCos, 10.0) * 1.15 + pow(sunCos, 46.0) * 2.2;',

    '  vec3 skyCold = vec3(0.06, 0.085, 0.085);',
    '  vec3 skyWarm = vec3(0.46, 0.32, 0.19);',
    '  vec3 col = mix(skyWarm, skyCold, smoothstep(-0.05, 0.58, rd.y));',
    '  col += vec3(1.15, 0.88, 0.54) * sunHalo * 0.55;',
    '  col += vec3(2.80, 2.55, 2.05) * sunDisk;',
    '  float directOut = sunDisk * 2.9 + pow(sunCos, 22.0) * 1.45;',

    '  if (hit) {',
    '    vec3 p = ro + rd * t;',
    '    vec3 n = terrainNormal(p.xz);',
    '    float ndl = max(0.0, dot(n, uSunDir));',
    '    float sh = 1.0;',
    '    for (int k = 1; k <= 2; k++) {',
    '      vec3 sp = p + uSunDir * (float(k) * 2.1);',
    '      if (sp.y < terrainH(sp.xz) + 0.08) sh *= 0.25;',
    '    }',
    '    float bSh = birdShadowRay(p, uSunDir);',
    '    float lit = ndl * sh * bSh;',

    '    float snowMask = smoothstep(2.4, 4.4, p.y) * smoothstep(0.32, 0.72, n.y);',
    '    float canopyMask = (1.0 - smoothstep(5.5, 13.5, t)) * (1.0 - snowMask);',
    '    vec3 pineShadow = vec3(0.035, 0.052, 0.034);',
    '    vec3 mossGold   = vec3(0.28, 0.32, 0.11);',
    '    vec3 rockTone   = vec3(0.11, 0.10, 0.085);',
    '    vec3 snowTone   = vec3(0.72, 0.67, 0.60);',

    '    vec3 albedo = mix(rockTone, pineShadow, canopyMask * 0.85);',
    '    albedo = mix(albedo, snowTone, snowMask);',

    '    vec3 sunColor = vec3(1.65, 1.02, 0.44);',
    '    vec3 rimFoliage = mossGold * canopyMask * pow(1.0 - abs(dot(n, rd)), 2.0) * (0.28 + 0.95 * sh) * (0.35 + 0.65 * pow(sunCos, 2.0));',
    '    vec3 amb = vec3(0.055, 0.068, 0.062) * (0.5 + 0.5 * n.y);',
    '    col = albedo * (amb + sunColor * lit) + rimFoliage;',
    '    directOut = lit * (0.65 + snowMask * 0.95);',

    '    float fog = 1.0 - exp(-t * 0.058);',
    '    vec3 fogCol = mix(vec3(0.09, 0.105, 0.095), vec3(0.68, 0.48, 0.27), pow(sunCos, 3.0));',
    '    col = mix(col, fogCol, fog * 0.78);',
    '  }',

    '  float marchEnd = hit ? min(t, 22.0) : 22.0;',
    '  float volSteps = uLite > 0.5 ? 8.0 : 14.0;',
    '  float stepLen = (marchEnd - 1.5) / volSteps;',
    '  float g = 0.68;',
    '  float hg = (1.0 - g * g) / (4.0 * 3.14159 * pow(1.0 + g * g - 2.0 * g * sunCos, 1.5));',
    '  float shaftAcc = 0.0;',
    '  vec3 mistLight = vec3(0.0);',
    '  float jitter = hash21(vUv * 412.0) * stepLen;',

    '  for (int i = 0; i < 14; i++) {',
    '    if (uLite > 0.5 && i >= 8) break;',
    '    float mt = 1.5 + (float(i) + 0.35) * stepLen + jitter * 0.45;',
    '    if (mt >= marchEnd) break;',
    '    vec3 mp = ro + rd * mt;',
    '    float altBand = exp(-pow((mp.y - 2.6) / 2.7, 2.0));',
    '    float wisp = vnoise(mp.xz * 0.34 + vec2(-uTime * 0.22, uTime * 0.08)) * 0.65 + 0.35;',
    '    float dens = altBand * wisp * 0.095;',

    '    float occ = 1.0;',
    '    vec3 s1 = mp + uSunDir * 2.4;',
    '    vec3 s2 = mp + uSunDir * 6.2;',
    '    if (s1.y < terrainH(s1.xz)) occ *= 0.14;',
    '    if (s2.y < terrainH(s2.xz)) occ *= 0.22;',
    '    occ *= birdShadowRay(mp, uSunDir);',

    '    float contrib = dens * occ * stepLen * (0.28 + hg * 0.72);',
    '    shaftAcc += contrib;',
    '    vec3 shaftCol = mix(vec3(0.62, 0.54, 0.38), vec3(1.38, 0.96, 0.52), smoothstep(0.1, 0.9, sunCos));',
    '    mistLight += shaftCol * contrib;',
    '  }',

    '  col += mistLight * 1.45;',
    '  directOut += shaftAcc * 2.65;',

    '  vec3 encRGB = col / (1.0 + col * 0.42);',
    '  float encDir = clamp(directOut / 3.2, 0.0, 1.0);',
    '  gl_FragColor = vec4(encRGB, encDir);',
    '}'
  ].join('\n');

  /* ── 4. Pass 2: Dual Paper+Ink ASCII + Alpenglow Mist Burn-Off Transition ── */
  var FS_ASCII = [
    'precision highp float;',
    'varying vec2 vUv;',
    'uniform sampler2D uSceneTex;',
    'uniform sampler2D uAtlasTex;',
    'uniform vec2  uGrid;',
    'uniform float uAspect;',
    'uniform float uFov;',
    'uniform float uTime;',
    'uniform float uDissolve;',
    'uniform vec2  uSunUv;',
    'uniform vec3  uBirdPos;',
    'uniform float uBirdScale;',
    'uniform float uBirdBank;',
    'uniform float uBirdFlap;',
    'uniform float uBirdBend;',
    'uniform float uBirdJitter;',
    'uniform float uHeadTilt;',

    'const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);',

    'float hash21(vec2 p) {',
    '  p = fract(p * vec2(127.1, 311.7));',
    '  p += dot(p, p + 19.19);',
    '  return fract(p.x * p.y);',
    '}',

    'float vnoise2(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),',
    '             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}',

    'float fbmCloud(vec2 p) {',
    '  float s = 0.0, a = 0.56;',
    '  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);',
    '  for (int i = 0; i < 3; i++) {',
    '    s += vnoise2(p) * a;',
    '    p = rot * p * 2.08 + vec2(4.1, 2.3);',
    '    a *= 0.48;',
    '  }',
    '  return s;',
    '}',

    'vec4 sampleCell(vec2 cellIdx) {',
    '  vec2 uv = (clamp(cellIdx, vec2(0.0), uGrid - 1.0) + 0.5) / uGrid;',
    '  vec4 raw = texture2D(uSceneTex, uv);',
    '  vec3 lin = raw.rgb / max(vec3(0.004), 1.0 - raw.rgb * 0.42);',
    '  return vec4(lin, raw.a * 3.2);',
    '}',

    'vec3 expose(vec3 lin) {',
    '  return pow(clamp(1.0 - exp(-2.65 * max(lin, 0.0)), 0.0, 1.0), vec3(0.75));',
    '}',

    GLSL_BIRD_SHAPE,

    'vec3 evalBird(vec2 cellUv) {',
    '  vec3 ro = vec3(sin(uTime * 0.22) * 0.35, 1.85 + uTime * 0.07, uTime * 0.42);',
    '  vec3 fwd = normalize(vec3(0.09, 0.14, 1.0));',
    '  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));',
    '  vec3 up = cross(right, fwd);',
    '  vec3 rel = uBirdPos - ro;',
    '  float depth = dot(rel, fwd);',
    '  if (depth <= 0.5) return vec3(0.0);',
    '  vec2 bNdc = vec2(dot(rel, right), dot(rel, up)) * uFov / depth;',
    '  vec2 cNdc = (cellUv - 0.5) * 2.0;',
    '  cNdc.x *= uAspect;',
    '  float pixScale = (uBirdScale * uFov) / depth;',
    '  vec2 d = (cNdc - bNdc) / pixScale;',
    '  float cb = cos(uBirdBank), sb = sin(uBirdBank);',
    '  vec2 loc = vec2(d.x * cb + d.y * sb, -d.x * sb + d.y * cb);',
    '  return evalBirdShape(loc, uBirdFlap, uBirdBend, uBirdJitter, uHeadTilt);',
    '}',

    'float sampleGlyph(float slot, vec2 localUv) {',
    '  if (localUv.y < 0.0 || localUv.y > 1.0) return 0.0;',
    '  vec2 uv = vec2((slot + clamp(localUv.x, 0.02, 0.98)) / 32.0, 1.0 - clamp(localUv.y, 0.02, 0.98));',
    '  return texture2D(uAtlasTex, uv).r;',
    '}',

    'void main() {',
    '  vec2 cell = floor(vUv * uGrid);',
    '  vec2 local = fract(vUv * uGrid);',
    '  vec2 cellUv = (cell + 0.5) / uGrid;',

    '  vec4 C = sampleCell(cell);',
    '  vec4 L = sampleCell(cell - vec2(1.0, 0.0));',
    '  vec4 R = sampleCell(cell + vec2(1.0, 0.0));',
    '  vec4 D = sampleCell(cell - vec2(0.0, 1.0));',
    '  vec4 U = sampleCell(cell + vec2(0.0, 1.0));',

    '  vec3 linear = C.rgb;',
    '  float direct = C.a;',
    '  float lumaLin = dot(linear, LUMA);',

    '  float shadows = 0.84 + 0.16 * smoothstep(0.18, 0.75, direct);',
    '  float shafts  = 0.40 * smoothstep(0.45, 1.85, direct) * (1.0 - smoothstep(0.70, 1.45, lumaLin));',
    '  float directAvg = 0.25 * (L.a + R.a + D.a + U.a);',
    '  float ridge = direct - directAvg;',
    '  float contrast = 0.18 * clamp(ridge / 0.40, -1.0, 1.0) * smoothstep(0.58, 1.45, direct);',
    '  linear *= (shadows + shafts + contrast);',

    '  vec3 rgb = expose(linear);',
    '  float lumC = dot(rgb, LUMA);',
    '  float lumL = dot(expose(L.rgb), LUMA);',
    '  float lumR = dot(expose(R.rgb), LUMA);',
    '  float lumD = dot(expose(D.rgb), LUMA);',
    '  float lumU = dot(expose(U.rgb), LUMA);',

    '  float dx = (lumR - lumL) * 0.5;',
    '  float dy = (lumU - lumD) * 0.5;',
    '  float edge = length(vec2(dx, dy));',

    '  vec3 paper = vec3(0.014, 0.014, 0.012) + 0.43 * rgb;',
    '  vec3 ink   = min(vec3(1.0), rgb * 1.22 + 0.048);',

    '  float lightNow = dot(linear, LUMA);',
    '  float shaftPaper = 0.20 * smoothstep(0.62, 1.65, direct) * (1.0 - smoothstep(0.65, 1.08, lightNow));',
    '  paper += shaftPaper * (ink - paper);',
    '  float highlights = 0.94 * smoothstep(0.95, 2.05, lightNow) * smoothstep(1.10, 3.00, direct);',
    '  float fringe = 0.48 * smoothstep(0.10, 0.42, ridge) * smoothstep(1.05, 2.40, direct) * (1.0 - smoothstep(2.8, 4.2, direct));',
    '  highlights = max(highlights, fringe);',
    '  vec3 warmWhite = vec3(1.0, 0.975, 0.925);',
    '  paper = mix(paper, warmWhite, highlights);',
    '  ink   = mix(ink, warmWhite, highlights * 0.38);',

    '  float rnd = clamp(hash21(cell + 13.7), 0.001, 0.999);',
    '  float gumbel = -log(-log(rnd));',
    '  float densityTarget = clamp(pow(lumC, 0.83) * 0.94 + 0.030 * gumbel, 0.0, 1.0);',
    '  float glyphIdx = floor(densityTarget * 20.99);',

    '  bool isContour = (edge > 0.095) && (lumC > 0.12) && (abs(dx) < 2.2 * abs(dy)) && (abs(dy) < 2.2 * abs(dx));',
    '  if (isContour) {',
    '    glyphIdx = (dx * dy < 0.0) ? 21.0 : 22.0;',
    '  }',

    '  vec3 bird = evalBird(cellUv);',
    '  float birdCov = bird.x;',
    '  if (birdCov > 0.08) {',
    '    float matte = smoothstep(0.12, 0.76, birdCov);',
    '    vec3 birdPaper = vec3(0.018, 0.016, 0.014);',
    '    vec3 vaneInk = bird.z > 0.0 ? vec3(0.84, 0.69, 0.46) : vec3(0.62, 0.68, 0.54);',
    '    float vaneLight = (0.40 + 0.72 * smoothstep(0.0, 0.55, lumC)) * bird.y;',
    '    paper = mix(paper, birdPaper, matte);',
    '    ink = mix(ink, mix(birdPaper + 0.03, vaneInk, vaneLight), matte);',
    '    if (matte > 0.45) {',
    '      glyphIdx = bird.y > 0.25 ? ((bird.z * (uBirdFlap + 0.25)) > 0.0 ? 21.0 : 22.0) : 23.0;',
    '    }',
    '  }',

    '  float aP = 1.0;',
    '  float charKeep = 1.0;',
    '  vec2 glyphLocal = local;',

    '  if (uDissolve > 0.001) {',
    '    /* Billowing wind-advected Himalayan mist field (smooth continuous pixel-space fBm, zero blocky grid) */',
    '    vec2 windUv = vUv * vec2(max(1.2, uAspect * 1.45), 1.65) + vec2(-uTime * 0.26, -uTime * 0.09);',
    '    float cloud = fbmCloud(windUv);',
    '    float dSun = length((vUv - uSunUv) * vec2(min(uAspect, 1.75) * 0.54, 0.88));',
    '    float skyFirst = (1.0 - vUv.y) * 0.22;',

    '    /* Stage 1: Opaque paper burns off organically outward from the sunlit pass like parting mountain fog */',
    '    float paperDelay = clamp(dSun * 0.44 + cloud * 0.42 + skyFirst, 0.0, 0.88);',
    '    float pPaper = smoothstep(paperDelay * 0.62, paperDelay * 0.62 + 0.34, uDissolve);',
    '    aP = 1.0 - smoothstep(0.0, 0.76, pPaper);',

    '    /* Warm golden alpenglow rim catching the thinning edge of the evaporating mist */',
    '    float rimGlow = pow(sin(clamp(pPaper, 0.0, 1.0) * 3.14159), 1.4) * (1.0 - birdCov);',
    '    vec3 alpenGold = vec3(1.0, 0.80, 0.45);',
    '    ink = mix(ink, alpenGold, rimGlow * 0.78);',
    '    paper = mix(paper, vec3(0.58, 0.40, 0.20), rimGlow * 0.26);',

    '    /* Stage 2: Characters thin down the density ramp and lift gently on rising thermals;',
    '       sharp mountain ridge contours and the centered flapping crow linger solo over the live hero! */',
    '    float structureHold = (isContour ? 0.14 : 0.0) + smoothstep(0.14, 0.45, edge) * 0.09;',
    '    float cellCloud = fbmCloud(cellUv * vec2(max(1.2, uAspect * 1.45), 1.65) + vec2(-uTime * 0.26, -uTime * 0.09));',
    '    float charDelay = clamp(dSun * 0.38 + cellCloud * 0.38 + skyFirst * 0.75 + structureHold, 0.0, 0.90);',
    '    /* Keep the centered crow hovering briefly solo over the unveiled hero before scattering into mist */',
    '    charDelay = mix(charDelay, max(charDelay, 0.64), smoothstep(0.12, 0.55, birdCov));',
    '    aP = mix(aP, 1.0 - smoothstep(0.46, 0.82, uDissolve), smoothstep(0.25, 0.75, birdCov));',
    '    float pChar = smoothstep(charDelay * 0.56, charDelay * 0.56 + 0.42, uDissolve);',

    '    float stepDown = 1.0 - smoothstep(0.04, 0.92, pChar);',
    '    if (glyphIdx < 21.0) {',
    '      glyphIdx = floor(glyphIdx * stepDown);',
    '    } else if (stepDown < 0.30) {',
    '      glyphIdx = floor(stepDown * 12.0);',
    '    }',

    '    /* Subtle upward thermal drift as thinning glyphs evaporate into vapor */',
    '    glyphLocal.y -= smoothstep(0.10, 1.0, pChar) * 0.28;',

    '    float dropJitter = smoothstep(0.0, 0.20, stepDown - hash21(cell + 91.7) * 0.18);',
    '    charKeep = (1.0 - smoothstep(0.50, 1.0, pChar)) * dropJitter;',
    '  }',

    '  float gMask = glyphIdx < 0.5 ? 0.0 : sampleGlyph(glyphIdx, glyphLocal);',
    '  float aI = gMask * charKeep;',

    '  float outA = aI + aP * (1.0 - aI);',
    '  vec3 outRGB = ink * aI + paper * aP * (1.0 - aI);',
    '  gl_FragColor = vec4(outRGB, outA);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
    return sh;
  }

  function link(vsSrc, fsSrc) {
    var vs = compile(gl.VERTEX_SHADER, vsSrc);
    var fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    return prog;
  }

  var progScene = link(VS_QUAD, FS_SCENE);
  var progAscii = link(VS_QUAD, FS_ASCII);
  if (!progScene || !progAscii) { markSeen(); abortToHero(); return; }

  var atlasTex = buildGlyphAtlasTexture();
  var quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  var uS = {
    aPos: gl.getAttribLocation(progScene, 'aPos'),
    uAspect: gl.getUniformLocation(progScene, 'uAspect'),
    uFov: gl.getUniformLocation(progScene, 'uFov'),
    uTime: gl.getUniformLocation(progScene, 'uTime'),
    uLite: gl.getUniformLocation(progScene, 'uLite'),
    uSunDir: gl.getUniformLocation(progScene, 'uSunDir'),
    uBirdPos: gl.getUniformLocation(progScene, 'uBirdPos'),
    uBirdScale: gl.getUniformLocation(progScene, 'uBirdScale'),
    uBirdBank: gl.getUniformLocation(progScene, 'uBirdBank'),
    uBirdFlap: gl.getUniformLocation(progScene, 'uBirdFlap'),
    uBirdBend: gl.getUniformLocation(progScene, 'uBirdBend'),
    uBirdJitter: gl.getUniformLocation(progScene, 'uBirdJitter'),
    uHeadTilt: gl.getUniformLocation(progScene, 'uHeadTilt')
  };
  var uA = {
    aPos: gl.getAttribLocation(progAscii, 'aPos'),
    uSceneTex: gl.getUniformLocation(progAscii, 'uSceneTex'),
    uAtlasTex: gl.getUniformLocation(progAscii, 'uAtlasTex'),
    uGrid: gl.getUniformLocation(progAscii, 'uGrid'),
    uAspect: gl.getUniformLocation(progAscii, 'uAspect'),
    uFov: gl.getUniformLocation(progAscii, 'uFov'),
    uTime: gl.getUniformLocation(progAscii, 'uTime'),
    uDissolve: gl.getUniformLocation(progAscii, 'uDissolve'),
    uSunUv: gl.getUniformLocation(progAscii, 'uSunUv'),
    uBirdPos: gl.getUniformLocation(progAscii, 'uBirdPos'),
    uBirdScale: gl.getUniformLocation(progAscii, 'uBirdScale'),
    uBirdBank: gl.getUniformLocation(progAscii, 'uBirdBank'),
    uBirdFlap: gl.getUniformLocation(progAscii, 'uBirdFlap'),
    uBirdBend: gl.getUniformLocation(progAscii, 'uBirdBend'),
    uBirdJitter: gl.getUniformLocation(progAscii, 'uBirdJitter'),
    uHeadTilt: gl.getUniformLocation(progAscii, 'uHeadTilt')
  };

  var fbo = gl.createFramebuffer();
  var sceneTex = gl.createTexture();

  var W = 0, H = 0, DPR = 1, COLS = 150, ROWS = 48;
  var DISSOLVE_START = 0.92;
  var TOTAL_DUR = 2.85;

  function resize() {
    W = Math.max(240, window.innerWidth || docEl.clientWidth || 360);
    H = Math.max(240, window.innerHeight || docEl.clientHeight || 640);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);

    var targetCh = LITE ? 17 : (W < 560 ? 13 : 14);
    ROWS = Math.max(28, Math.min(68, Math.round(H / targetCh)));
    var ch = H / ROWS;
    var cw = ch * (LITE ? 0.68 : 0.50);
    COLS = Math.max(48, Math.min(220, Math.round(W / cw)));

    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, COLS, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function smooth(x) { var c = clamp(x, 0, 1); return c * c * (3 - 2 * c); }

  /* Jagged, stuttering stop-motion wingbeat kinematics (~9.2 Hz hold-and-snap) */
  var FLAP_POSES = [
    { flap:  0.96, bend: -0.35, recoil: -0.09, jit:  0.55 },
    { flap:  0.72, bend:  0.15, recoil: -0.05, jit: -0.80 },
    { flap: -0.92, bend:  0.88, recoil:  0.16, jit:  0.95 },
    { flap: -0.58, bend:  0.48, recoil:  0.11, jit: -0.70 },
    { flap:  0.18, bend: -0.10, recoil:  0.02, jit:  0.40 }
  ];

  function sampleJaggedWing(t) {
    var raw = t * 9.2;
    var idx = Math.floor(raw);
    var frac = raw - idx;
    var snap = Math.pow(clamp((frac - 0.74) / 0.26, 0, 1), 3.0);
    var a = FLAP_POSES[idx % FLAP_POSES.length];
    var b = FLAP_POSES[(idx + 1) % FLAP_POSES.length];
    var st = Math.sin(idx * 12.9898) * 43758.5453;
    var stHash = (st - Math.floor(st)) * 2 - 1;
    return {
      flap: a.flap + (b.flap - a.flap) * snap + stHash * 0.08,
      bend: a.bend + (b.bend - a.bend) * snap,
      recoil: a.recoil + (b.recoil - a.recoil) * snap,
      jitter: (a.jit + (b.jit - a.jit) * snap) * (0.75 + Math.abs(stHash) * 0.45),
      bankKick: stHash * 0.075
    };
  }

  /* First half: brisk dynamic swoop into dead center over the sunlit pass.
     Second half: holds near center drifting very slowly with extremely subtle
     upward lift and whisper-subtle opposite tilt. */
  function evalBirdPos(t) {
    var u = t / 2.45;
    var p1 = clamp(u / 0.42, 0.0, 1.0);
    var arrival = 1.0 - Math.pow(1.0 - p1, 2.1);
    var p2 = Math.max(0.0, u - 0.42);
    var slowDriftX = 0.78 * Math.log(1.0 + p2 * 1.35);
    var x = -3.35 + arrival * 3.88 + slowDriftX + Math.sin(u * 4.2 + 0.3) * (0.14 * (1.0 - p1 * 0.65));

    var firstDescent = arrival * 1.24;
    var subtleRise = smooth(p2 / 0.72) * 0.28;
    var halfMask = smooth((u - 0.36) / 0.22);
    var breezeAmp = 1.0 - halfMask * 0.72;
    var breeze = (Math.sin(u * 9.0 + 0.9) * 0.10 + Math.cos(u * 15.2) * 0.04) * breezeAmp;

    var y = 4.08 - firstDescent + subtleRise + breeze;
    var z = 5.20 + Math.sin(u * 4.4 + 0.7) * (0.48 - halfMask * 0.34);
    return { x: x, y: y, z: z, u: u };
  }

  function sampleBirdMotion(t) {
    var wing = sampleJaggedWing(t);
    var p0 = evalBirdPos(t);
    var pPrev = evalBirdPos(Math.max(0, t - 0.03));
    var pNext = evalBirdPos(t + 0.03);
    var vx = (pNext.x - pPrev.x) / 0.06;
    var vy = (pNext.y - pPrev.y) / 0.06;

    var secondHalf = smooth((p0.u - 0.38) / 0.30);
    var climb = clamp(vy / 2.2, -0.75, 0.55);
    var flapDrive = clamp(wing.flap * (0.88 + Math.max(0, climb) * 0.18) - Math.max(0, -climb) * 0.18, -1.10, 1.10);
    var bendDrive = wing.bend + Math.max(0, -climb) * 0.24;

    var tangentWeight = 0.22 * (1 - secondHalf) + 0.02 * secondHalf;
    var tangentNudge = clamp(Math.atan2(vy, Math.max(1.0, Math.abs(vx))) * tangentWeight, -0.22, 0.04);
    var kickScale = 1.0 - secondHalf * 0.58;
    var bank = (-0.64 * (1 - secondHalf) + 0.07 * secondHalf) + tangentNudge + wing.bankKick * kickScale;
    var headTilt = 0.36 * (1 - secondHalf) - 0.09 * secondHalf;

    return {
      x: p0.x,
      y: p0.y + wing.recoil * (0.88 - secondHalf * 0.42),
      z: p0.z,
      bank: bank,
      flap: flapDrive,
      bend: bendDrive,
      jitter: wing.jitter,
      headTilt: headTilt
    };
  }

  var raf = null, t0 = 0, elapsed = 0, skipping = false, finished = false;
  var firstPainted = false, heroDispatched = false, passing = false;

  function render(t) {
    var aspect = W / H;
    var dissolve = smooth((t - DISSOLVE_START) / (TOTAL_DUR - DISSOLVE_START));

    /* Launch hero headline right as the sunlit sky aperture clears, and free scroll/clicks immediately after */
    if (!heroDispatched && dissolve > 0.32) {
      heroDispatched = true;
      dispatchReveal();
    }
    if (!passing && dissolve > 0.42) {
      passing = true;
      root.classList.add('is-passing');
      docEl.classList.add('mt-intro-free');
    }

    var portrait = aspect < 1.0;
    var fov = portrait ? 1.05 : 1.55;
    var sunLift = smooth(t / 1.8) * 0.07;
    var sx = portrait ? 0.10 : 0.16, sy = 0.30 + sunLift, sz = 1.0;
    var slen = Math.hypot(sx, sy, sz);
    sx /= slen; sy /= slen; sz /= slen;

    /* Scale wingspan proportionally on narrow portrait phones so the full silhouette fits comfortably */
    var birdScale = portrait ? (1.82 * Math.max(0.58, aspect * 1.05)) : 1.82;
    var bird = sampleBirdMotion(t);

    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);

    /* Pass 1: 3D Scene FBO */
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, COLS, ROWS);
    gl.useProgram(progScene);
    gl.enableVertexAttribArray(uS.aPos);
    gl.vertexAttribPointer(uS.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(uS.uAspect, aspect);
    gl.uniform1f(uS.uFov, fov);
    gl.uniform1f(uS.uTime, t);
    gl.uniform1f(uS.uLite, LITE ? 1.0 : 0.0);
    gl.uniform3f(uS.uSunDir, sx, sy, sz);
    gl.uniform3f(uS.uBirdPos, bird.x, bird.y, bird.z);
    gl.uniform1f(uS.uBirdScale, birdScale);
    gl.uniform1f(uS.uBirdBank, bird.bank);
    gl.uniform1f(uS.uBirdFlap, bird.flap);
    gl.uniform1f(uS.uBirdBend, bird.bend);
    gl.uniform1f(uS.uBirdJitter, bird.jitter);
    gl.uniform1f(uS.uHeadTilt, bird.headTilt);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* Pass 2: Native-DPR ASCII + Alpenglow Mist Burn-Off */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(progAscii);
    gl.enableVertexAttribArray(uA.aPos);
    gl.vertexAttribPointer(uA.aPos, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(uA.uSceneTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(uA.uAtlasTex, 1);

    gl.uniform2f(uA.uGrid, COLS, ROWS);
    gl.uniform1f(uA.uAspect, aspect);
    gl.uniform1f(uA.uFov, fov);
    gl.uniform1f(uA.uTime, t);
    gl.uniform1f(uA.uDissolve, dissolve);
    gl.uniform2f(uA.uSunUv, portrait ? 0.50 : 0.53, 0.58);
    gl.uniform3f(uA.uBirdPos, bird.x, bird.y, bird.z);
    gl.uniform1f(uA.uBirdScale, birdScale);
    gl.uniform1f(uA.uBirdBank, bird.bank);
    gl.uniform1f(uA.uBirdFlap, bird.flap);
    gl.uniform1f(uA.uBirdBend, bird.bend);
    gl.uniform1f(uA.uBirdJitter, bird.jitter);
    gl.uniform1f(uA.uHeadTilt, bird.headTilt);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* Drop the solid fallback curtain color once Frame 1 has painted opaque ASCII */
    if (!firstPainted) {
      firstPainted = true;
      root.classList.add('is-stripping');
    }

    if (elevEl) {
      elevEl.textContent = Math.round(3000 + smooth(t / 1.5) * 2029).toLocaleString();
    }
    if (hudEl) {
      hudEl.style.opacity = String((1 - smooth(dissolve * 1.45)).toFixed(3));
    }
  }

  function finish() {
    if (finished) return;
    finished = true;
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    markSeen();
    unbind();

    /* Release WebGL buffers, textures, programs and context so zero GPU memory stays allocated */
    try {
      gl.deleteTexture(atlasTex);
      gl.deleteTexture(sceneTex);
      gl.deleteFramebuffer(fbo);
      gl.deleteBuffer(quadBuf);
      gl.deleteProgram(progScene);
      gl.deleteProgram(progAscii);
      var ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    } catch (e) {}

    docEl.classList.remove('mt-intro-pending', 'mt-intro-free');
    if (root && root.parentNode) root.parentNode.removeChild(root);
    if (!heroDispatched) {
      heroDispatched = true;
      dispatchReveal();
    }
  }

  function skip() {
    if (finished || skipping) return;
    skipping = true;
    if (elapsed < DISSOLVE_START) elapsed = DISSOLVE_START;
  }

  function onKey(e) {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') skip();
  }

  function onResize() {
    if (finished) return;
    resize();
    render(elapsed);
  }

  function unbind() {
    root.removeEventListener('click', skip);
    window.removeEventListener('wheel', skip);
    window.removeEventListener('touchmove', skip);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
  }

  root.addEventListener('click', skip);
  window.addEventListener('wheel', skip, { passive: true });
  window.addEventListener('touchmove', skip, { passive: true });
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize, { passive: true });

  function tick(now) {
    if (finished) return;
    if (!t0) t0 = now;
    var dt = Math.min(0.05, (now - t0) / 1000);
    t0 = now;
    elapsed += skipping ? dt * 3.4 : dt;

    if (elapsed >= TOTAL_DUR) {
      finish();
      return;
    }
    render(elapsed);
    raf = requestAnimationFrame(tick);
  }

  resize();
  render(0);
  raf = requestAnimationFrame(tick);
})();
