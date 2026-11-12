/* Motes: a small WebGL particle system. The file dissolves into specks, the specks turn to
   amber vapour, rise, and are drawn down into the flacon's mouth. Own shaders, no libraries. */
(function () {
  'use strict';
  var MAX = 1400;

  var VS = [
    'attribute vec2 aPos; attribute float aSize; attribute float aAlpha; attribute float aMix;',
    'uniform vec2 uRes; uniform float uDpr;',
    'varying float vAlpha; varying float vMix;',
    'void main(){',
    '  vec2 c = vec2(aPos.x/uRes.x*2.0-1.0, 1.0-aPos.y/uRes.y*2.0);',
    '  gl_Position = vec4(c, 0.0, 1.0);',
    '  gl_PointSize = aSize*uDpr;',
    '  vAlpha = aAlpha; vMix = aMix;',
    '}'
  ].join('\n');
  var FS = [
    'precision mediump float;',
    'varying float vAlpha; varying float vMix;',
    'void main(){',
    '  vec2 d = gl_PointCoord - 0.5; float r = length(d);',
    '  float a = smoothstep(0.5, 0.0, r);',
    '  vec3 paper = vec3(0.92,0.886,0.81); vec3 ink = vec3(0.35,0.3,0.24); vec3 amber = vec3(0.94,0.66,0.32);',
    '  vec3 c = vMix < 0.0 ? mix(ink, amber, vMix + 1.0) : mix(paper, amber, vMix);',
    '  gl_FragColor = vec4(c * a * vAlpha, a * vAlpha);',
    '}'
  ].join('\n');

  function Motes(canvas) {
    this.canvas = canvas; this.ok = false;
    var gl = null;
    try { gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }) || canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); } catch (e) { gl = null; }
    if (!gl) return;
    var p = prog(gl, VS, FS); if (!p) return;
    this.gl = gl; this.p = p;
    gl.useProgram(p);
    this.buf = gl.createBuffer();
    this.data = new Float32Array(MAX * 5);
    this.loc = { pos: gl.getAttribLocation(p, 'aPos'), size: gl.getAttribLocation(p, 'aSize'), alpha: gl.getAttribLocation(p, 'aAlpha'), mix: gl.getAttribLocation(p, 'aMix') };
    this.uRes = gl.getUniformLocation(p, 'uRes'); this.uDpr = gl.getUniformLocation(p, 'uDpr');
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.ps = [];
    this.target = { x: 0, y: 0 };
    this.mode = 'pull';
    this.idle = false;
    this.absorbed = 0;
    this.running = false;
    this.onAbsorb = null;
    this.ok = true;
    var self = this;
    this.resize();
    if ('ResizeObserver' in window) new ResizeObserver(function () { self.resize(); }).observe(canvas);
  }
  function prog(gl, vs, fs) {
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; } return o; }
    var a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs); if (!a || !b) return null;
    var p = gl.createProgram(); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }

  Motes.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = r.width; this.h = r.height;
    this.canvas.width = Math.max(2, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(2, Math.round(r.height * this.dpr));
  };

  /* Dissolve a rectangle (CSS px, relative to the canvas) into specks. */
  Motes.prototype.burst = function (rect, n) {
    n = Math.min(n || 900, MAX - this.ps.length);
    for (var i = 0; i < n; i++) {
      var inkSpeck = Math.random() < 0.28;
      this.ps.push({
        x: rect.x + Math.random() * rect.w, y: rect.y + Math.random() * rect.h,
        vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 60,
        age: -Math.random() * 0.45, // staggered release, top-left to bottom-right feel
        rise: 0.35 + Math.random() * 0.4,
        size: 1.6 + Math.random() * (inkSpeck ? 2.2 : 4.2),
        seed: Math.random() * 100, ink: inkSpeck, alive: true, a: 1
      });
    }
    this.mode = 'pull';
    this.start();
  };
  Motes.prototype.scatter = function () { this.mode = 'scatter'; this.start(); };
  Motes.prototype.setIdle = function (on) { this.idle = on; if (on) this.start(); };
  Motes.prototype.clear = function () { this.ps.length = 0; };

  Motes.prototype.start = function () {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    var self = this; requestAnimationFrame(function (t) { self.frame(t); });
  };

  Motes.prototype.frame = function (now) {
    var dt = Math.min(0.033, (now - this.last) / 1000); this.last = now;
    var T = this.target, ps = this.ps, absorbed = 0;
    // idle: while a file is dragged over, motes drift toward the mouth
    if (this.idle && ps.length < 160 && Math.random() < 0.7) {
      var ang = Math.random() * Math.PI * 2, rad = 160 + Math.random() * 120;
      ps.push({ x: T.x + Math.cos(ang) * rad, y: T.y - 40 + Math.sin(ang) * rad * 0.7, vx: 0, vy: 0, age: 1, rise: 0, size: 1.4 + Math.random() * 2.4, seed: Math.random() * 100, ink: false, alive: true, a: 0, idle: true });
    }
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      p.age += dt;
      if (p.age < 0) continue;
      if (this.mode === 'pull' || p.idle) {
        var dx = T.x - p.x, dy = (T.y - 6) - p.y, d = Math.sqrt(dx * dx + dy * dy) + 0.001;
        var sway = Math.sin(p.seed + p.age * 3.1) * 30;
        if (p.age < p.rise && !p.idle) {
          p.vy -= 90 * dt; p.vx += sway * dt;
        } else {
          var pull = p.idle ? 260 : Math.min(2600, 700 + (p.age - p.rise) * 2400);
          var sw = Math.min(1, d / 220) * (p.idle ? 120 : 520);
          p.vx += (dx / d * pull + (-dy / d) * sw) * dt;
          p.vy += (dy / d * pull + (dx / d) * sw) * dt;
        }
        var damp = Math.pow(p.idle ? 0.2 : 0.06, dt);
        p.vx *= damp; p.vy *= damp;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.a = Math.min(1, p.a + dt * 2);
        if (d < 9) { p.alive = false; if (!p.idle) absorbed++; }
      } else { // scatter: the vessel refuses, the specks evaporate upward and outward
        var ox = p.x - T.x, oy = p.y - T.y, od = Math.sqrt(ox * ox + oy * oy) + 0.001;
        p.vx += ox / od * 260 * dt; p.vy += (oy / od * 160 - 120) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.a -= dt * 0.9; if (p.a <= 0) p.alive = false;
      }
    }
    this.ps = ps = ps.filter(function (q) { return q.alive; });
    if (absorbed && this.onAbsorb) this.onAbsorb(absorbed);
    this.render();
    if (ps.length || this.idle) { var self = this; requestAnimationFrame(function (t) { self.frame(t); }); }
    else { this.running = false; this.render(); }
  };

  Motes.prototype.render = function () {
    var gl = this.gl, ps = this.ps, D = this.data, n = 0;
    for (var i = 0; i < ps.length && n < MAX; i++) {
      var p = ps[i]; if (p.age < 0) continue;
      var k = Math.min(1, Math.max(0, (p.age - 0.05) / 0.9));
      var o = n * 5;
      D[o] = p.x; D[o + 1] = p.y;
      D[o + 2] = p.size * (1 + k * 1.4);
      D[o + 3] = p.a * (p.idle ? 0.55 : 0.85);
      D[o + 4] = p.ink ? -1 + k : k;
      n++;
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!n) return;
    gl.useProgram(this.p);
    gl.uniform2f(this.uRes, this.w, this.h); gl.uniform1f(this.uDpr, this.dpr);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, n * 5), gl.DYNAMIC_DRAW);
    var L = this.loc, S = 20;
    gl.enableVertexAttribArray(L.pos); gl.vertexAttribPointer(L.pos, 2, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(L.size); gl.vertexAttribPointer(L.size, 1, gl.FLOAT, false, S, 8);
    gl.enableVertexAttribArray(L.alpha); gl.vertexAttribPointer(L.alpha, 1, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(L.mix); gl.vertexAttribPointer(L.mix, 1, gl.FLOAT, false, S, 16);
    gl.drawArrays(gl.POINTS, 0, n);
  };

  window.Motes = Motes;
})();
