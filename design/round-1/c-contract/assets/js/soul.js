/* ————————————————————————————————————————————————————————————————
   THE SOUL — an engraved flame over living guilloché.
   WebGL shader. Tone from line density, like an intaglio plate.
   The guilloché is moiré interference, like tilting a banknote.
   ———————————————————————————————————————————————————————————————— */
(function () {
  'use strict';

  var VERT = [
    'attribute vec2 a_pos;',
    'void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }'
  ].join('\n');

  var FRAG = [
    'precision highp float;',
    'uniform vec2 u_res;',
    'uniform float u_time;',
    'uniform vec2 u_mouse;',
    'uniform float u_scroll;',
    'uniform vec2 u_anchor;',
    'uniform float u_scale;',
    'uniform float u_glow;',
    '',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
    'float noise(vec2 p){',
    '  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),',
    '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);',
    '}',
    'float fbm(vec2 p){',
    '  float v = 0.0; float a = 0.5;',
    '  for (int i = 0; i < 5; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; }',
    '  return v;',
    '}',
    '',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / u_res;',
    '  uv.y = 1.0 - uv.y;',
    '  float aspect = u_res.x / u_res.y;',
    '  vec3 ink  = vec3(0.043, 0.063, 0.090);',
    '  vec3 bone = vec3(0.918, 0.882, 0.796);',
    '  vec3 ox   = vec3(0.620, 0.165, 0.230);',
    '  vec3 oxb  = vec3(0.760, 0.290, 0.353);',
    '  vec3 col = ink;',
    '',
    '  /* ——— guilloché: moiré interference, drifting with the cursor ——— */',
    '  vec2 g1c = u_anchor + (u_mouse - 0.5) * 0.05;',
    '  vec2 g2c = u_anchor + vec2(0.045, -0.03) - (u_mouse - 0.5) * 0.075;',
    '  vec2 gp1 = uv - g1c; gp1.x *= aspect;',
    '  vec2 gp2 = uv - g2c; gp2.x *= aspect;',
    '  float r1 = sin(length(gp1) * u_res.y * 0.42);',
    '  float r2 = sin(length(gp2) * u_res.y * 0.42 + 1.7);',
    '  float moire = r1 * r2;',
    '  float gl_ = smoothstep(0.955, 0.998, abs(moire));',
    '  float gfall = smoothstep(0.85, 0.25, length(gp1));',
    '  vec3 gcol = mix(ox, bone, 0.25 + 0.2 * r1);',
    '  col += gcol * gl_ * gfall * u_glow * 0.5;',
    '',
    '  /* ——— the flame ——— */',
    '  vec2 p = uv - u_anchor; p.x *= aspect;',
    '  p.y += u_scroll * 0.5;',
    '  vec2 m = u_mouse - u_anchor; m.x *= aspect;',
    '  float lean = clamp(m.x, -0.45, 0.45);',
    '  float y01 = clamp(p.y / u_scale + 0.55, 0.0, 1.0);',
    '  p.x -= lean * 0.22 * y01 * y01;',
    '  p.y -= clamp(m.y, -0.3, 0.3) * 0.08 * y01;',
    '  vec2 q = p / u_scale;',
    '',
    '  float t = u_time;',
    '  float n  = fbm(vec2(q.x * 2.2, q.y * 1.6 - t * 0.6));',
    '  float n2 = fbm(vec2(q.x * 4.5 + 7.3, q.y * 3.0 - t * 1.1));',
    '  float wob = (n - 0.5) * 0.42 + (n2 - 0.5) * 0.16;',
    '  float tipT = smoothstep(-0.35, 1.05, q.y);',
    '  float dx = abs(q.x + wob * tipT * 1.1);',
    '  float edgeN = (n2 - 0.5) * 0.12;',
    '  float width = 0.52 * pow(max(0.0, 1.0 - smoothstep(-0.55, 1.05, q.y)), 0.72) + edgeN;',
    '  float d = dx - width;',
    '  float body = smoothstep(0.05, -0.09, d) * smoothstep(-0.60, -0.40, q.y);',
    '  float coreD = dx - width * 0.4;',
    '  float core = smoothstep(0.04, -0.07, coreD) * smoothstep(0.55, -0.3, q.y);',
    '',
    '  /* engraved line work: brightness is line density, not glow */',
    '  float hand = (fbm(p * 30.0) - 0.5) * 0.010;',
    '  float ang1 = 1.1781 + q.y * 0.42; /* lines fan with the form */',
    '  vec2 hd1 = vec2(cos(ang1), sin(ang1));',
    '  float L1 = (dot(p, hd1) + hand) * u_res.y * 0.34;',
    '  float tri1 = abs(fract(L1) - 0.5) * 2.0;',
    '  float w1 = body * 0.88;',
    '  float stroke1 = smoothstep(w1 + 0.14, w1 - 0.14, tri1) * step(0.02, body);',
    '',
    '  float ang2 = 1.9635; /* cross-hatch */',
    '  vec2 hd2 = vec2(cos(ang2), sin(ang2));',
    '  float L2 = (dot(p, hd2) + hand) * u_res.y * 0.34;',
    '  float tri2 = abs(fract(L2) - 0.5) * 2.0;',
    '  float w2 = core * 0.9;',
    '  float stroke2 = smoothstep(w2 + 0.14, w2 - 0.14, tri2) * step(0.03, core);',
    '',
    '  col += bone * stroke1 * body * 0.85;',
    '  col += oxb * stroke2 * core * 0.95;',
    '  col += ox * body * 0.12; /* a breath of intaglio ink in the plate */',
    '',
    '  /* plate vignette */',
    '  vec2 vg = uv - 0.5; vg.x *= aspect;',
    '  col *= 1.0 - 0.38 * smoothstep(0.42, 1.05, length(vg));',
    '',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  /* Static engraved flame for no-WebGL and reduced-JS environments. */
  function buildFallback(holder) {
    if (!holder || holder.querySelector('.flame-fallback')) return;
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'flame-fallback');
    svg.setAttribute('viewBox', '0 0 400 440');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('aria-hidden', 'true');

    var defs = document.createElementNS(NS, 'defs');
    var clip = document.createElementNS(NS, 'clipPath');
    clip.id = 'flame-clip';
    var fp = document.createElementNS(NS, 'path');
    fp.setAttribute('d', 'M200,368 C118,322 108,232 158,158 C184,120 200,84 206,40 C236,92 266,124 286,170 C312,230 290,318 200,368 Z');
    clip.appendChild(fp);
    var clip2 = document.createElementNS(NS, 'clipPath');
    clip2.id = 'core-clip';
    var cp = document.createElementNS(NS, 'ellipse');
    cp.setAttribute('cx', '200'); cp.setAttribute('cy', '290');
    cp.setAttribute('rx', '52'); cp.setAttribute('ry', '66');
    clip2.appendChild(cp);
    defs.appendChild(clip); defs.appendChild(clip2);
    svg.appendChild(defs);

    function hatch(cx, cy, angleDeg, spacing, extent, color, width, clipId) {
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('clip-path', 'url(#' + clipId + ')');
      var a = angleDeg * Math.PI / 180;
      var dx = Math.cos(a), dy = Math.sin(a);
      var px = -dy, py = dx;
      var d = '';
      for (var o = -extent; o <= extent; o += spacing) {
        var x = cx + px * o, y = cy + py * o;
        d += 'M' + (x - dx * extent).toFixed(1) + ' ' + (y - dy * extent).toFixed(1) +
             'L' + (x + dx * extent).toFixed(1) + ' ' + (y + dy * extent).toFixed(1);
      }
      var path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', width);
      path.setAttribute('fill', 'none');
      g.appendChild(path);
      return g;
    }

    // Guilloché still: two offset ring systems interfering.
    [0, 3].forEach(function (off, gi) {
      var g = document.createElementNS(NS, 'g');
      for (var r = 18; r <= 260; r += 14) {
        var c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', 200 + off); c.setAttribute('cy', 210 - off);
        c.setAttribute('r', r);
        c.setAttribute('fill', 'none');
        c.setAttribute('stroke', gi ? '#EAE1CB' : '#9E2B3B');
        c.setAttribute('stroke-width', '0.4');
        c.setAttribute('opacity', gi ? '0.10' : '0.22');
        g.appendChild(c);
      }
      svg.appendChild(g);
    });

    svg.appendChild(hatch(200, 220, 67.5, 7, 300, '#EAE1CB', '1.1', 'flame-clip'));
    svg.appendChild(hatch(200, 290, 112.5, 5, 200, '#C24A5A', '1.1', 'core-clip'));
    holder.appendChild(svg);
  }

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error('shader: ' + gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function mount(canvas, opts) {
    opts = opts || {};
    var anchor = opts.anchor || [0.5, 0.5];
    var scale = opts.scale || 0.42;
    var glow = opts.glow == null ? 1.0 : opts.glow;
    var holder = canvas.closest('[data-flame]');
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var gl = canvas.getContext('webgl2', { antialias: true, alpha: false }) ||
             canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) {
      if (holder) { holder.classList.add('no-gl'); buildFallback(holder); }
      return null;
    }

    var prog = gl.createProgram();
    try {
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link failed');
    } catch (e) {
      if (holder) { holder.classList.add('no-gl'); buildFallback(holder); }
      return null;
    }
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var U = {};
    ['u_res', 'u_time', 'u_mouse', 'u_scroll', 'u_anchor', 'u_scale', 'u_glow'].forEach(function (n) {
      U[n] = gl.getUniformLocation(prog, n);
    });

    var mouse = [0.5, 0.5], target = [0.5, 0.5], scroll = 0;
    var running = true, visible = true, raf = 0, t0 = performance.now();

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var r = canvas.getBoundingClientRect();
      var w = Math.max(1, Math.round(r.width * dpr));
      var h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    }

    function frame(now) {
      raf = 0;
      if (!running || !visible) return;
      resize();
      mouse[0] += (target[0] - mouse[0]) * 0.055;
      mouse[1] += (target[1] - mouse[1]) * 0.055;
      gl.uniform2f(U.u_res, canvas.width, canvas.height);
      gl.uniform1f(U.u_time, (now - t0) / 1000);
      gl.uniform2f(U.u_mouse, mouse[0], mouse[1]);
      gl.uniform1f(U.u_scroll, scroll);
      gl.uniform2f(U.u_anchor, anchor[0], anchor[1]);
      gl.uniform1f(U.u_scale, scale);
      gl.uniform1f(U.u_glow, glow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    }

    function still() {
      resize();
      gl.uniform2f(U.u_res, canvas.width, canvas.height);
      gl.uniform1f(U.u_time, 2.4);
      gl.uniform2f(U.u_mouse, 0.5, 0.45);
      gl.uniform1f(U.u_scroll, 0);
      gl.uniform2f(U.u_anchor, anchor[0], anchor[1]);
      gl.uniform1f(U.u_scale, scale);
      gl.uniform1f(U.u_glow, glow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function play() { if (!raf && !reduced) raf = requestAnimationFrame(frame); }
    function pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    if (reduced) {
      still();
      window.addEventListener('resize', still);
    } else {
      play();
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible) { if (reduced) still(); else play(); } else pause();
      }, { rootMargin: '80px' }).observe(canvas);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pause();
      else if (visible && !reduced) play();
    });

    return {
      setMouse: function (x, y) { target[0] = x; target[1] = y; if (reduced) { mouse = [x, y]; } },
      setScroll: function (s) { scroll = s; },
      still: still,
      gl: gl
    };
  }

  window.SoulFlame = { mount: mount };
})();
