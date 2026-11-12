/* The soul: a plume of amber vapour rising from an open flacon, lit from one window.
   Own fragment shader, no libraries. WebGL2 preferred, WebGL1 accepted (GLSL ES 1.00 runs in both). */
(function () {
  'use strict';

  var VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

  var FRAG = [
    'precision highp float;',
    'uniform vec2 uRes; uniform float uTime; uniform vec2 uMouth; uniform float uH;',
    'uniform vec2 uMouse; uniform vec2 uVel; uniform float uOn; uniform float uCond;',
    'uniform float uHorizon; uniform float uScale; uniform float uGlow;',
    'float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }',
    'float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f);',
    '  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x), u.y); }',
    'const mat2 R = mat2(1.6,1.2,-1.2,1.6);',
    'float fbm(vec2 p){ float s=0.0; float a=0.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=R*p; a*=0.5; } return s; }',
    'float fbm3(vec2 p){ float s=0.0; float a=0.5; for(int i=0;i<3;i++){ s+=a*noise(p); p=R*p; a*=0.5; } return s/0.875; }',
    'float plume(vec2 q, float t){',
    '  float h = q.y;',
    '  if (h < -0.04) return 0.0;',
    '  float top = mix(1.04, 0.18, uCond);',
    '  float hn = clamp(h/top, 0.0, 1.0);',
    '  vec2 m = (uMouse - uMouth)/uH;',
    '  float lean = clamp(m.x, -1.2, 1.2) * 0.30 * uOn;',
    '  float sway = (0.075*sin(h*2.3 - t*0.48) + 0.032*sin(h*6.1 - t*0.93 + 1.3)) * h;',
    '  float cx = sway + lean*h*h*1.3;',
    '  vec2 w = vec2(fbm3(vec2(q.x*2.6, h*2.0 - t*0.30)), fbm3(vec2(q.x*2.6 + 5.2, h*2.0 - t*0.24 + 1.7)));',
    '  float x = q.x - cx + (w.x - 0.5)*0.36*h;',
    '  vec2 dm = q - m;',
    '  float infl = exp(-dot(dm,dm)/0.035) * uOn;',
    '  x -= clamp(uVel.x, -3.0, 3.0) * infl * 0.10;',
    '  float width = mix(0.02, 0.27, pow(hn, 0.65)) * mix(1.0, 0.6, uCond);',
    '  float core = exp(-(x*x)/(width*width));',
    '  float det = fbm(vec2(x*4.2/(0.35+hn), h*3.2 - t*0.5) + w*1.7);',
    '  float fil = 1.0 - smoothstep(0.0, 0.05, abs(det - 0.52));',
    '  float d = core*(0.18 + 0.8*det) + core*fil*0.32*(0.4 + hn);',
    '  d *= smoothstep(-0.04, 0.03, h);',
    '  d *= 1.0 - smoothstep(0.3, 1.0, hn);',
    '  return d;',
    '}',
    'void main(){',
    '  vec2 fc = gl_FragCoord.xy; vec2 uv = fc/uRes; float t = uTime; float asp = uRes.x/uRes.y;',
    '  vec3 col = mix(vec3(0.043,0.036,0.029), vec3(0.064,0.054,0.043), smoothstep(0.0,1.0,uv.y));',
    '  vec2 a = vec2(uv.x*asp, uv.y);',
    '  float pool = exp(-length((a - vec2(0.08*asp, 1.12))*vec2(0.85,1.25))*1.8);',
    '  vec2 dir = normalize(vec2(0.6,-0.8)); vec2 nrm = vec2(-dir.y, dir.x);',
    '  vec2 r = a - vec2(0.02*asp, 1.08);',
    '  float across = dot(r, nrm); float along = dot(r, dir);',
    '  float shaft = smoothstep(0.36, 0.0, abs(across)) * smoothstep(1.6, 0.05, along) * step(0.0, along);',
    '  vec3 north = vec3(0.62,0.69,0.71);',
    '  col += north * (pool*0.075 + shaft*0.04);',
    '  vec2 g = fc/(uScale*44.0) + vec2(t*0.015, -t*0.045);',
    '  vec2 id = floor(g); vec2 f = fract(g) - 0.5; float hs = hash(id);',
    '  vec2 off = (vec2(hs, hash(id+7.1)) - 0.5)*0.6 + 0.12*vec2(sin(t*0.4 + hs*6.28), cos(t*0.33 + hs*12.0));',
    '  float mote = smoothstep(0.07, 0.0, length(f - off)) * step(0.84, hash(id+3.3));',
    '  col += vec3(0.92,0.86,0.74) * mote * shaft * 0.55;',
    '  float below = step(fc.y, uHorizon);',
    '  vec3 table = mix(vec3(0.078,0.063,0.048), vec3(0.036,0.03,0.024), clamp((uHorizon - fc.y)/(uRes.y*0.22),0.0,1.0));',
    '  col = mix(col, table, below);',
    '  col += vec3(0.92,0.88,0.8) * exp(-abs(fc.y - uHorizon)/(1.3*uScale)) * 0.10 * smoothstep(0.0, 0.5, uv.x);',
    '  vec2 q = (fc - uMouth)/uH;',
    '  float d0 = plume(q, t);',
    '  if (d0 > 0.003 && below < 0.5) {',
    '    float d1 = plume(q + vec2(-0.016, 0.016), t);',
    '    float lit = clamp(0.5 + (d0 - d1)*4.5, 0.0, 1.0);',
    '    vec3 smoke = vec3(0.36,0.33,0.29); vec3 amber = vec3(0.80,0.52,0.22); vec3 hot = vec3(0.96,0.78,0.50);',
    '    float warm = clamp(exp(-max(q.y,0.0)*2.4)*0.95 + 0.35*uCond, 0.0, 1.0);',
    '    vec3 pc = mix(smoke, amber, warm*smoothstep(0.04, 0.7, d0));',
    '    pc = mix(pc, hot, smoothstep(0.9, 1.4, d0) * smoothstep(0.35, 0.0, q.y));',
    '    pc *= 0.45 + 0.85*lit;',
    '    pc += north*lit*0.16*min(d0,1.0)*(1.0-warm);',
    '    float al = (1.0 - exp(-d0*1.35)) * 0.8;',
    '    col = mix(col, pc, al);',
    '  }',
    '  float ember = exp(-length(q*vec2(1.0,1.7))*15.0);',
    '  col += vec3(0.95,0.62,0.28) * ember * (0.30 + 0.35*uCond) * uGlow;',
    '  col *= 1.0 - 0.38*pow(length((uv - vec2(0.56,0.52))*vec2(1.0,0.95)), 2.4);',
    '  col += (hash(fc + fract(t*7.0)) - 0.5)/255.0;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function Vapour(canvas, opt) {
    this.canvas = canvas;
    this.opt = opt || {};
    this.ok = false;
    var attrs = { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' };
    var gl = null;
    try { gl = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs); } catch (e) { gl = null; }
    if (!gl) return;
    var prog = link(gl, VERT, FRAG);
    if (!prog) return;
    this.gl = gl; this.prog = prog;
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(prog);
    this.u = {};
    var names = ['uRes', 'uTime', 'uMouth', 'uH', 'uMouse', 'uVel', 'uOn', 'uCond', 'uHorizon', 'uScale', 'uGlow'];
    for (var i = 0; i < names.length; i++) this.u[names[i]] = gl.getUniformLocation(prog, names[i]);
    this.ok = true;

    this.t0 = performance.now();
    this.time = this.opt.startTime || 3.0;
    this.last = 0;
    this.running = false;
    this.visible = true;
    this.mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, on: 0, ton: 0, vx: 0, vy: 0, lastMove: 0 };
    this.cond = 0;
    this.glow = 1;
    this.anchor = { mx: 0, my: 0, horizon: 0, h: 1 };
    this.scale = 1;
    var self = this;
    this.resize();
    if ('ResizeObserver' in window) new ResizeObserver(function () { self.resize(); self.kick(); }).observe(canvas);
    else window.addEventListener('resize', function () { self.resize(); self.kick(); });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.ok = false; document.documentElement.classList.remove('gl'); document.documentElement.classList.add('no-gl'); });
  }

  function link(gl, vs, fs) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    var v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    var p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
    return p;
  }

  Vapour.prototype.resize = function () {
    if (!this.ok) return;
    var c = this.canvas, r = c.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Vapour is soft: render below CSS resolution, never above DPR 2.
    this.scale = Math.min(dpr * (this.opt.quality || 0.62), 1.05);
    var w = Math.max(2, Math.round(r.width * this.scale)), h = Math.max(2, Math.round(r.height * this.scale));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.cssH = r.height; this.cssW = r.width;
    this.measure();
  };

  /* Anchors come from the layout (the flacon's mouth and the table edge), in CSS px relative to the canvas. */
  Vapour.prototype.measure = function () {
    if (!this.ok || !this.opt.anchors) return;
    var a = this.opt.anchors(this.canvas.getBoundingClientRect());
    this.anchor = a;
  };

  Vapour.prototype.pointer = function (x, y) {
    var m = this.mouse, now = performance.now();
    m.tx = x; m.ty = y; m.ton = 1; m.lastMove = now;
    if (m.x < -9000) { m.x = x; m.y = y; }
    this.kick();
  };
  Vapour.prototype.leave = function () { this.mouse.ton = 0; };

  Vapour.prototype.kick = function () {
    if (!this.ok) return;
    if (SYS.reduced) { this.draw(0); return; }
    if (!this.running && this.visible) { this.running = true; this.last = performance.now(); var self = this; requestAnimationFrame(function (t) { self.frame(t); }); }
  };
  Vapour.prototype.setVisible = function (v) { this.visible = v; if (v) this.kick(); };

  Vapour.prototype.frame = function (now) {
    if (!this.visible || !this.ok) { this.running = false; return; }
    var dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.time += dt;
    this.draw(dt);
    var self = this;
    requestAnimationFrame(function (t) { self.frame(t); });
  };

  Vapour.prototype.draw = function (dt) {
    var gl = this.gl, u = this.u, m = this.mouse, A = this.anchor, s = this.scale;
    if (this.opt.beforeDraw) this.opt.beforeDraw(this, dt);
    if (now() - m.lastMove > 2200 && !this.opt.holdPointer) m.ton = 0;
    var k = dt > 0 ? 1 - Math.pow(0.002, dt) : 1;
    var px = m.x, py = m.y;
    m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k;
    m.on += (m.ton - m.on) * (dt > 0 ? 1 - Math.pow(0.05, dt) : 1);
    if (dt > 0) {
      var vx = (m.x - px) / Math.max(dt, 1e-3) / Math.max(A.h, 1);
      m.vx += (vx - m.vx) * Math.min(1, dt * 6);
    }
    var H = this.canvas.height;
    gl.viewport(0, 0, this.canvas.width, H);
    gl.uniform2f(u.uRes, this.canvas.width, H);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform2f(u.uMouth, A.mx * s, H - A.my * s);
    gl.uniform1f(u.uH, Math.max(40, A.h) * s);
    gl.uniform2f(u.uMouse, m.x * s, H - m.y * s);
    gl.uniform2f(u.uVel, m.vx, 0);
    gl.uniform1f(u.uOn, SYS.reduced ? 0 : m.on);
    gl.uniform1f(u.uCond, this.cond);
    gl.uniform1f(u.uHorizon, H - A.horizon * s);
    gl.uniform1f(u.uScale, s);
    gl.uniform1f(u.uGlow, this.glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  function now() { return performance.now(); }

  window.Vapour = Vapour;
})();
