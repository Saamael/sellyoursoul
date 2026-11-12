/* The soul: ectoplasmic light caught on a long exposure.
   WebGL2. Particles are simulated on the CPU, drawn additively into an
   accumulation buffer that decays (the open shutter), then composited with
   silver tone, red halation and per-frame grain. No libraries. */
(function () {
  'use strict';

  var VS_PTS = '#version 300 es\n' +
    'layout(location=0) in vec4 aP;\n' +
    'uniform vec2 uRes; uniform float uDpr;\n' +
    'out float vB;\n' +
    'void main(){ vec2 p = aP.xy / uRes * 2.0 - 1.0; gl_Position = vec4(p.x, -p.y, 0.0, 1.0);' +
    ' gl_PointSize = max(1.0, aP.z * uDpr); vB = aP.w; }';

  var FS_PTS = '#version 300 es\n' +
    'precision mediump float; in float vB; out vec4 o;\n' +
    'void main(){ vec2 c = gl_PointCoord * 2.0 - 1.0; float d = dot(c, c); if (d > 1.0) discard;' +
    ' float g = max(exp(-d * 3.2) - 0.04, 0.0); o = vec4(vec3(g * vB), 1.0); }';

  var VS_QUAD = '#version 300 es\n' +
    'out vec2 vUv; void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));' +
    ' vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';

  var FS_FADE = '#version 300 es\n' +
    'precision mediump float; uniform float uV; out vec4 o; void main(){ o = vec4(uV); }';

  // Composite: long-exposure light + volumetric ectoplasm + safelight haze + lit dust,
  // silver tone, red halation, light chromatic aberration, per-frame grain, optional glass.
  var FS_COMP = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uA; uniform vec2 uPx; uniform float uT, uExp, uHal, uGrain, uGain;
uniform vec4 uShield; uniform float uShieldK;
uniform vec2 uHead, uVel, uPar; uniform float uAsp, uVol, uVolR, uBreath, uBeam, uMotes, uCA, uLift;
uniform vec4 uGlass; uniform float uGlassK, uLevel; uniform vec3 uLiq; uniform vec3 uBeamSrc;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
float bl(float lod, vec2 suv){ float a = h(gl_FragCoord.xy * 0.73) * 6.2831; vec2 r = uPx * exp2(lod) * 1.6; float s = 0.0;
  for (int i = 0; i < 8; i++) { float t = a + float(i) * 0.7854; float k = 0.6 + 0.4 * fract(float(i) * 0.618);
    s += textureLod(uA, suv + vec2(cos(t), sin(t)) * r * k, lod - 0.6).r; } return s * 0.125; }
float mote(vec2 uv, float cells, float rad, float speed, float seed, vec2 par){
  vec2 p = vec2(uv.x * uAsp, uv.y) * cells + par * cells;
  p.y += uT * speed * cells * 0.02; p.x += sin(uT * 0.11 + seed) * 0.4;
  vec2 id = floor(p), f = fract(p) - 0.5;
  float r = h2(id + seed);
  if (r > 0.3) return 0.0;
  vec2 c = vec2(h2(id + seed + 4.1), h2(id + seed + 7.3)) - 0.5;
  c += 0.25 * vec2(sin(uT * 0.3 + r * 40.0), cos(uT * 0.27 + r * 30.0));
  float d = length(f - c * 0.6);
  return smoothstep(rad, rad * 0.55, d) * (0.4 + 0.6 * h2(id + seed + 2.0)) * (0.7 + 0.3 * sin(uT * 1.3 + r * 60.0));
}
void main(){
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 suv = vUv;
  float inG = 0.0, gx = 0.0, gy = 0.0, inLiq = 0.0, lv = 1.0;
  if (uGlassK > 0.0) {
    vec2 g0 = uGlass.xy, g1 = uGlass.zw;
    if (uv.x > g0.x && uv.x < g1.x && uv.y > g0.y && uv.y < g1.y) {
      inG = 1.0;
      gx = (uv.x - g0.x) / (g1.x - g0.x) * 2.0 - 1.0;
      gy = (uv.y - g0.y) / (g1.y - g0.y);
      lv = 1.0 - uLevel;
      inLiq = smoothstep(lv - 0.004, lv + 0.004, gy) * step(0.002, uLevel);
      float bend = gx * (1.0 - sqrt(max(0.0, 1.0 - gx * gx)));
      suv.x -= bend * (g1.x - g0.x) * (0.12 + inLiq * 0.16);
      suv.y += inLiq * 0.004 * sin(gx * 9.0 + uT * 2.0);
    }
  }
  vec2 ca = (uv - 0.5) * uCA;
  float cr = texture(uA, suv + vec2(ca.x, -ca.y)).r * uGain;
  float c = texture(uA, suv).r * uGain;
  float cb = texture(uA, suv - vec2(ca.x, -ca.y)).r * uGain;
  float b1 = bl(1.5, suv) * uGain; float b2 = bl(3.5, suv) * uGain; float b3 = bl(5.5, suv) * uGain;

  // volumetric ectoplasm around the head
  float ecto = 0.0, env = 0.0, rim = 0.0;
  if (uVol > 0.0) {
    vec2 q = (uv - uHead) * vec2(uAsp, 1.0) / uVolR;
    float lag = smoothstep(0.0, 2.5, length(q));
    q += uVel * lag * 1.2;
    float up = clamp(-q.y, 0.0, 5.0);
    vec2 w = vec2(q.x / (1.0 + up * 0.32), q.y);
    w.x += sin(q.y * 1.7 + uT * 0.9) * 0.18 * up * 0.3;
    vec2 flow = vec2(0.0, uT * 0.42);
    float body = exp(-dot(w * vec2(1.0, 1.2), w * vec2(1.0, 1.2)) * 1.45);
    float plume = exp(-w.x * w.x * 3.4) * smoothstep(0.3, -0.7, q.y) * exp(-up * 0.5);
    env = max(body, plume * 0.9) * uBreath;
    if (env > 0.004) {
      float n1 = fbm(w * 1.5 + flow);
      float n2 = fbm(w * 2.3 + vec2(n1 * 1.9, n1 * 1.3) + flow * 1.35 + 3.1);
      float dens = smoothstep(0.44, 0.96, n2) * env;
      float fil = pow(1.0 - abs(n2 * 2.0 - 1.08), 7.0) * env;   // bright filaments
      ecto = pow(dens, 1.5) * 1.9 + fil * 0.85;
      rim = env * (1.0 - smoothstep(0.15, 0.7, dens)) * 0.5;
    }
    float core2 = exp(-dot(q, q) * 9.0);
    ecto += core2 * 1.6 + exp(-dot(q, q) * 60.0) * 2.5;
  }

  float L = c + ecto * uVol;
  float core = 1.0 - exp(-L * uExp);
  float coreR = 1.0 - exp(-(cr + ecto * uVol) * uExp);
  float coreB = 1.0 - exp(-(cb + ecto * uVol) * uExp);
  float bloom = 1.0 - exp(-(b1 * 0.6 + b2 * 0.4 + ecto * uVol * 0.3) * uExp * 0.6);
  float hal = 1.0 - exp(-(b2 * 0.35 + b3 * 0.55 + rim * uVol * 0.45 + env * uVol * 0.035) * uExp * 0.9);
  vec3 silver = vec3(0.95, 0.93, 0.875);
  vec3 red = vec3(1.0, 0.239, 0.165);
  vec3 col = silver * vec3(coreR, core, coreB) + silver * bloom * 0.32 + red * hal * uHal * (1.0 - core * 0.85);

  // safelight haze from above, and dust that catches the light
  float beam = 0.0;
  if (uBeam > 0.0) {
    vec2 src = uBeamSrc.xy;
    vec2 d = (uv - src) * vec2(uAsp, 1.0);
    float ang = atan(d.x, d.y);
    float cone = smoothstep(0.26, 0.0, abs(ang - uBeamSrc.z)) * smoothstep(1.7, 0.2, length(d));
    float haze = 0.55 + 0.45 * fbm(uv * vec2(uAsp, 1.0) * 2.2 + vec2(uT * 0.03, -uT * 0.05));
    beam = cone * haze;
    col += red * beam * uBeam * 0.12 + silver * beam * uBeam * 0.03;
  }
  if (uMotes > 0.0) {
    float lit = beam * 2.2 + env * 3.0 + core * 2.0 + 0.12;
    float m = mote(uv, 34.0, 0.05, 0.6, 1.0, uPar * 0.2) * 0.5
            + mote(uv, 15.0, 0.07, 1.0, 9.0, uPar * 0.6) * 0.45
            + mote(uv, 6.0, 0.11, 1.6, 17.0, uPar * 1.4) * 0.32;
    col += mix(red, silver, 0.55) * m * lit * uMotes * 0.35;
  }

  // the glass: rim light, two speculars, liquid tint and meniscus
  if (inG > 0.0) {
    float ag = abs(gx);
    float fres = pow(ag, 7.0) * 0.28;
    float spec = exp(-pow((gx + 0.74) / 0.035, 2.0)) * 0.30 + exp(-pow((gx - 0.66) / 0.012, 2.0)) * 0.22;
    spec *= smoothstep(0.0, 0.08, gy) * smoothstep(1.0, 0.9, gy);
    float glow = clamp(b3 * 2.5 + b2, 0.0, 1.0);
    col += silver * (fres + spec) * uGlassK * (0.45 + glow) ;
    col += red * pow(ag, 3.0) * glow * 0.25 * uGlassK;
    if (inLiq > 0.0) {
      col = mix(col, col * (0.55 + uLiq * 0.9), 0.65 * inLiq);
      col += uLiq * (b3 * 0.9 + b2 * 0.4) * 0.6 * inLiq + uLiq * 0.035 * inLiq * uGlassK;
    }
    float men = exp(-pow((gy - lv) / 0.005, 2.0)) * step(0.002, uLevel) * (1.0 - ag * 0.4);
    col += mix(uLiq, silver, 0.6) * men * 0.55 * uGlassK;
  }

  vec2 s0 = smoothstep(uShield.xy - 0.07, uShield.xy + 0.02, uv);
  vec2 s1 = 1.0 - smoothstep(uShield.zw - 0.02, uShield.zw + 0.07, uv);
  col *= 1.0 - uShieldK * s0.x * s0.y * s1.x * s1.y;
  col *= uLift;
  float l = max(col.r, max(col.g, col.b));
  float g = h(gl_FragCoord.xy + floor(uT * 24.0) * vec2(17.0, 59.0)) - 0.5;
  col += g * uGrain * (0.2 + 3.0 * l * (1.0 - l)) * step(0.006, l);
  col = clamp(col, 0.0, 1.0);
  o = vec4(col, max(col.r, max(col.g, col.b)));
}`;

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(gl, vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p: p, u: u };
  }

  // Deterministic random, so demo mode replays the same.
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  function create(canvas, opts) {
    opts = opts || {};
    var gl;
    try {
      gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    } catch (e) { gl = null; }
    if (!gl) return null;

    var floatOK = !!gl.getExtension('EXT_color_buffer_float');
    var pts, fade, comp;
    try {
      pts = program(gl, VS_PTS, FS_PTS);
      fade = program(gl, VS_QUAD, FS_FADE);
      comp = program(gl, VS_QUAD, FS_COMP);
    } catch (e) {
      console.warn('soul shaders failed', e);
      return null;
    }

    var small = Math.min(window.innerWidth, window.innerHeight) < 600;
    var POOL = opts.pool || (small ? 460 : 760);
    var PENS = opts.pens || 5;
    var SUB = 5;
    var MAXPTS = POOL + PENS * SUB + 4;
    var gpu = new Float32Array(MAXPTS * 4);
    var vao = gl.createVertexArray();
    var vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, gpu.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    gl.bindVertexArray(null);
    var emptyVao = gl.createVertexArray();

    // particle state
    var px = new Float32Array(POOL), py = new Float32Array(POOL), vx = new Float32Array(POOL), vy = new Float32Array(POOL);
    var life = new Float32Array(POOL), maxl = new Float32Array(POOL), sz = new Float32Array(POOL), br = new Float32Array(POOL);
    var kind = new Uint8Array(POOL);
    var next = 0;
    var rand = rng(opts.seed || 7);

    var pen = [];
    for (var i = 0; i < PENS; i++) {
      pen.push({ th: rand() * 6.283, w: (0.022 + rand() * 0.02) * (i % 2 ? -1 : 1), r0: 0.55 + rand() * 0.6, f: 0.13 + rand() * 0.22, ph: rand() * 6.283, rot: rand() * 6.283, lx: 0, ly: 0, init: false });
    }

    var S = {
      w: 1, h: 1, dpr: 1, t: 0,
      hx: 0, hy: 0, hvx: 0, hvy: 0,
      target: null,          // explicit target {x,y}
      anchor: opts.anchor || function (s) { return { x: s.w * 0.5, y: s.h * 0.5 }; },
      clampPointer: opts.clampPointer || null,
      pointer: { x: 0, y: 0, on: false, last: -1e9, speed: 0 },
      scale: opts.scale || 1,
      decay: opts.decay || 0.94,
      intensity: 1,
      hal: opts.hal == null ? 1 : opts.hal,
      gain: opts.gain || 1,
      exposure: opts.exposure || 2.2,
      grain: opts.grain == null ? 0.07 : opts.grain,
      emit: 1,
      stiff: 1,
      penR: 1, squash: 0.62, spin: 1, penB: 1,
      wander: opts.wander == null ? 1 : opts.wander,
      confine: null,
      shield: [0, 0, 0, 0], shieldK: 0,
      vol: opts.vol || 0, volR: opts.volR || 0.16, beam: opts.beam || 0, motes: opts.motes || 0,
      ca: opts.ca == null ? 0.004 : opts.ca, lift: 1, par: [0, 0], svx: 0, svy: 0,
      glass: [0, 0, 0, 0], glassK: 0, beamSrc: opts.beamSrc || [0.82, -0.18, 0.5], level: 0, liq: [0.55, 0.53, 0.5],
      energy: 0
    };

    var tex = null, fbo = null, levels = 1, texW = 0, texH = 0;

    function makeTarget(w, h) {
      if (tex) { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); }
      levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      var fmt = floatOK ? gl.RGBA16F : gl.RGBA8;
      gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (floatOK && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        floatOK = false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return makeTarget(w, h);
      }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      texW = w; texH = h;
    }

    function resize() {
      var r = canvas.getBoundingClientRect();
      var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      var dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 2);
      while (w * h * dpr * dpr > 2.6e6 && dpr > 1) dpr -= 0.25;
      var cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      var first = S.w === 1;
      S.w = w; S.h = h; S.dpr = dpr;
      if (canvas.width !== cw || canvas.height !== ch || !tex) {
        canvas.width = cw; canvas.height = ch;
        makeTarget(cw, ch);
      }
      if (first) { var a = S.anchor(S); S.hx = a.x; S.hy = a.y; }
    }

    // pseudo curl noise (analytic derivatives of a moving potential)
    var cx = 0, cy = 0;
    function curl(x, y, t) {
      var s = 0.0058 / S.scale, X = x * s, Y = y * s;
      var a = X * 1.7 + t * 0.55, b = Y * 1.3 - t * 0.4, c = (X - Y) * 2.3 + t * 0.85, d = (X + Y * 0.6) * 3.1 - t * 0.3;
      var dx = 1.7 * Math.cos(a) * Math.cos(b) + 1.38 * Math.cos(c) + 0.62 * Math.cos(d);
      var dy = -1.3 * Math.sin(a) * Math.sin(b) - 1.38 * Math.cos(c) + 0.37 * Math.cos(d);
      cx = dy; cy = -dx;
    }

    function spawn(k, x, y, vxx, vyy, ml, size, b) {
      var i = next; next = (next + 1) % POOL;
      kind[i] = k; px[i] = x; py[i] = y; vx[i] = vxx; vy[i] = vyy; life[i] = 0; maxl[i] = ml; sz[i] = size; br[i] = b;
    }

    var gather = null; // {x,y,w,h,left,rate}
    function emitRect(rect, count, frames) {
      gather = { x: rect.x, y: rect.y, w: rect.w, h: rect.h, left: count, rate: count / Math.max(1, frames) };
    }

    var emitAcc = 0;
    function step(dt) {
      S.t += dt / 60;
      var t = S.t, sc = S.scale;
      // choose target
      var tx, ty, p = S.pointer;
      if (S.target) { tx = S.target.x; ty = S.target.y; }
      else if (p.on && t - p.last < 3.0) {
        tx = p.x; ty = p.y;
        if (S.clampPointer) { var c2 = S.clampPointer(S, tx, ty); tx = c2.x; ty = c2.y; }
      } else {
        var a = S.anchor(S), wv = S.wander;
        tx = a.x + wv * (S.w * 0.045 * Math.sin(t * 0.37) + S.w * 0.022 * Math.sin(t * 0.91 + 2.0));
        ty = a.y + wv * (S.h * 0.05 * Math.sin(t * 0.53 + 1.0) + S.h * 0.02 * Math.sin(t * 1.21));
      }
      var k = 0.0055 * S.stiff;
      S.hvx = (S.hvx + (tx - S.hx) * k * dt) * Math.pow(0.9, dt);
      S.hvy = (S.hvy + (ty - S.hy) * k * dt) * Math.pow(0.9, dt);
      S.hx += S.hvx * dt; S.hy += S.hvy * dt;
      var hs = Math.hypot(S.hvx, S.hvy);
      S.energy += (Math.min(hs / (6 * sc), 1.5) - S.energy) * 0.05 * dt;

      // emit plume from the head
      emitAcc += 6.5 * S.emit * dt * (1 + S.energy * 0.8);
      while (emitAcc >= 1) {
        emitAcc -= 1;
        var ang = rand() * 6.283, rr = rand() * 9 * sc;
        spawn(0, S.hx + Math.cos(ang) * rr, S.hy + Math.sin(ang) * rr,
          (rand() - 0.5) * 0.9 * sc + S.hvx * 0.25, (rand() - 0.5) * 0.9 * sc - 0.35 * sc + S.hvy * 0.25,
          40 + rand() * 60, (3 + rand() * 5) * sc, 0.008 + rand() * 0.01);
      }
      // dissolve: particles leave a rectangle and gather into the head
      if (gather && gather.left > 0) {
        var n = Math.min(gather.left, gather.rate * dt);
        gather.acc = (gather.acc || 0) + n; gather.left -= n;
        while (gather.acc >= 1) {
          gather.acc -= 1;
          spawn(1, gather.x + rand() * gather.w, gather.y + rand() * gather.h,
            (rand() - 0.5) * 1.2, (rand() - 0.5) * 1.2 - 0.4, 120 + rand() * 80, (2.5 + rand() * 3) * sc, 0.06 + rand() * 0.05);
        }
      }

      var buoy = -0.034 * sc, cf = 0.028 * sc, damp = Math.pow(0.975, dt), cfx = S.confine;
      for (var i = 0; i < POOL; i++) {
        if (life[i] >= maxl[i]) continue;
        curl(px[i], py[i], t);
        if (kind[i] === 1) {
          var dx = S.hx - px[i], dy = S.hy - py[i], dd = Math.hypot(dx, dy) + 1;
          vx[i] = (vx[i] + (dx / dd * 0.32 + cx * 0.06) * dt) * Math.pow(0.955, dt);
          vy[i] = (vy[i] + (dy / dd * 0.32 + cy * 0.06) * dt) * Math.pow(0.955, dt);
          if (dd < 16 * sc) life[i] = maxl[i];
        } else {
          vx[i] = (vx[i] + cx * cf * dt) * damp;
          vy[i] = (vy[i] + (cy * cf + buoy) * dt) * damp;
        }
        px[i] += vx[i] * dt; py[i] += vy[i] * dt;
        if (cfx) {
          if (px[i] < cfx.x0) { px[i] = cfx.x0; vx[i] = Math.abs(vx[i]) * 0.5; }
          if (px[i] > cfx.x1) { px[i] = cfx.x1; vx[i] = -Math.abs(vx[i]) * 0.5; }
          if (py[i] < cfx.y0) { py[i] = cfx.y0; vy[i] = Math.abs(vy[i]) * 0.5; }
          if (py[i] > cfx.y1) { py[i] = cfx.y1; vy[i] = -Math.abs(vy[i]) * 0.5; }
        }
        life[i] += dt;
      }
    }

    function fill() {
      var n = 0, I = S.intensity, sc = S.scale, t = S.t;
      for (var i = 0; i < POOL; i++) {
        if (life[i] >= maxl[i]) continue;
        var u = life[i] / maxl[i];
        var env = kind[i] === 1 ? Math.sin(Math.PI * Math.min(1, u * 1.4)) : Math.pow(Math.sin(Math.PI * u), 1.5);
        var o = n * 4;
        gpu[o] = px[i]; gpu[o + 1] = py[i]; gpu[o + 2] = sz[i] * (1 + u * 1.2); gpu[o + 3] = br[i] * env * I;
        n++;
      }
      // pens: light painted around the head, sub-stepped so lines stay continuous
      var R = 64 * sc * S.penR * (1 + S.energy * 0.35);
      for (var j = 0; j < pen.length; j++) {
        var q = pen[j];
        var w = q.w * S.spin * (1 + S.energy * 0.9);
        for (var s = 0; s < SUB; s++) {
          q.th += w / SUB;
          var rr = R * q.r0 * (0.5 + 0.32 * Math.sin(t * q.f + q.ph) + 0.18 * Math.sin(q.th * 2.0 + t * 0.7));
          var ex = Math.cos(q.th) * rr, ey = Math.sin(q.th) * rr * S.squash * (0.75 + 0.5 * Math.sin(t * 0.21 + q.ph));
          var ro = q.rot + t * 0.07 * (j % 2 ? 1 : -1);
          var cr = Math.cos(ro), sr = Math.sin(ro);
          curl(S.hx + ex, S.hy + ey, t);
          var o2 = n * 4;
          gpu[o2] = S.hx + ex * cr - ey * sr + cx * 16 * sc;
          gpu[o2 + 1] = S.hy + ex * sr + ey * cr + cy * 16 * sc;
          gpu[o2 + 2] = 2.6 * sc;
          gpu[o2 + 3] = 0.15 * I * S.penB;
          n++;
        }
      }
      // the core
      var cores = [[90, 0.01], [30, 0.05], [10, 0.22]];
      for (var c = 0; c < cores.length; c++) {
        var o3 = n * 4;
        gpu[o3] = S.hx; gpu[o3 + 1] = S.hy; gpu[o3 + 2] = cores[c][0] * sc * (1 + 0.06 * Math.sin(t * 2.1)); gpu[o3 + 3] = cores[c][1] * I;
        n++;
      }
      return n;
    }

    function expose(dt) {
      var n = fill();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, texW, texH);
      gl.enable(gl.BLEND);
      // shutter: multiply what is there by the decay
      var d = Math.pow(S.decay, dt);
      gl.useProgram(fade.p);
      gl.bindVertexArray(emptyVao);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR);
      gl.blendColor(d, d, d, d);
      gl.uniform1f(fade.u.uV, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!floatOK) { // 8-bit buffers never reach zero by multiplying; subtract a floor
        gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.uniform1f(fade.u.uV, 1.2 / 255);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.blendEquation(gl.FUNC_ADD);
      }
      // light
      gl.useProgram(pts.p);
      gl.uniform2f(pts.u.uRes, S.w, S.h);
      gl.uniform1f(pts.u.uDpr, S.dpr);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, gpu, 0, n * 4);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function present() {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(comp.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(comp.u.uA, 0);
      gl.uniform2f(comp.u.uPx, 1 / texW, 1 / texH);
      gl.uniform1f(comp.u.uT, S.t);
      gl.uniform1f(comp.u.uExp, S.exposure);
      gl.uniform1f(comp.u.uHal, S.hal);
      gl.uniform1f(comp.u.uGrain, S.grain);
      gl.uniform1f(comp.u.uGain, S.gain);
      gl.uniform4f(comp.u.uShield, S.shield[0], S.shield[1], S.shield[2], S.shield[3]);
      gl.uniform1f(comp.u.uShieldK, S.shieldK);
      // smoothed head velocity in "radius units", so the ectoplasm trails behind motion
      var vr = Math.max(1, S.volR * S.h);
      S.svx += ((S.hvx * 9) / vr - S.svx) * 0.12; S.svy += ((S.hvy * 9) / vr - S.svy) * 0.12;
      gl.uniform2f(comp.u.uHead, S.hx / S.w, S.hy / S.h);
      gl.uniform2f(comp.u.uVel, Math.max(-2, Math.min(2, S.svx)), Math.max(-2, Math.min(2, S.svy)));
      gl.uniform2f(comp.u.uPar, S.par[0], S.par[1]);
      gl.uniform1f(comp.u.uAsp, S.w / S.h);
      gl.uniform1f(comp.u.uVol, S.vol * S.intensity);
      gl.uniform1f(comp.u.uVolR, S.volR * (1 + 0.04 * Math.sin(S.t * 1.25)) * (1 + S.energy * 0.12));
      gl.uniform1f(comp.u.uBreath, 0.85 + 0.15 * Math.sin(S.t * 1.25));
      gl.uniform1f(comp.u.uBeam, S.beam);
      gl.uniform3f(comp.u.uBeamSrc, S.beamSrc[0], S.beamSrc[1], S.beamSrc[2]);
      gl.uniform1f(comp.u.uMotes, S.motes);
      gl.uniform1f(comp.u.uCA, S.ca);
      gl.uniform1f(comp.u.uLift, S.lift);
      gl.uniform4f(comp.u.uGlass, S.glass[0], S.glass[1], S.glass[2], S.glass[3]);
      gl.uniform1f(comp.u.uGlassK, S.glassK);
      gl.uniform1f(comp.u.uLevel, S.level);
      gl.uniform3f(comp.u.uLiq, S.liq[0], S.liq[1], S.liq[2]);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }

    var running = false, raf = 0, lastTs = 0, visible = true, hooks = [];
    function frame(ts) {
      raf = 0;
      if (!running) return;
      var dt = lastTs ? Math.min(3, (ts - lastTs) / 16.667) : 1;
      lastTs = ts;
      for (var i = 0; i < hooks.length; i++) hooks[i](dt, S);
      step(dt);
      expose(dt);
      present();
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (running) return;
      running = true; lastTs = 0;
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    function sync() { if (visible && !document.hidden && !stillMode) start(); else stop(); }

    // A single long exposure for reduced motion: simulate, then present once.
    var stillMode = false;
    function still(steps) {
      stillMode = true; stop();
      var n = steps || 150, keep = S.decay;
      S.decay = Math.max(keep, 0.975);
      for (var i = 0; i < n; i++) { step(1); expose(1); }
      S.decay = keep;
      present();
    }

    document.addEventListener('visibilitychange', sync);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; sync(); }).observe(canvas);
    }

    function setPointer(x, y) {
      var p = S.pointer;
      if (p.on) p.speed = Math.hypot(x - p.x, y - p.y);
      p.x = x; p.y = y; p.on = true; p.last = S.t;
    }
    function bindPointer(el) {
      var target = el || window;
      target.addEventListener('pointermove', function (e) {
        var r = canvas.getBoundingClientRect();
        var x = e.clientX - r.left, y = e.clientY - r.top;
        if (x < -40 || y < -40 || x > r.width + 40 || y > r.height + 40) return;
        setPointer(x, y);
      }, { passive: true });
      target.addEventListener('pointerdown', function (e) {
        var r = canvas.getBoundingClientRect();
        var x = e.clientX - r.left, y = e.clientY - r.top;
        if (x >= 0 && y >= 0 && x <= r.width && y <= r.height) setPointer(x, y);
      }, { passive: true });
      document.addEventListener('pointerleave', function () { S.pointer.on = false; }, { passive: true });
    }

    resize();
    var ro = 'ResizeObserver' in window ? new ResizeObserver(function () { resize(); if (stillMode) still(); }) : null;
    if (ro) ro.observe(canvas); else window.addEventListener('resize', resize);

    return {
      S: S, start: start, stop: stop, sync: sync, still: still, resize: resize,
      setPointer: setPointer, bindPointer: bindPointer, emitRect: emitRect,
      onFrame: function (f) { hooks.push(f); },
      head: function () { return { x: S.hx, y: S.hy }; },
      float: function () { return floatOK; }
    };
  }

  window.Soul = { create: create };
})();
