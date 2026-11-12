/* Landing: the soul in the hero, title sequence, copy blocks, archive frames, ledger. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, $$ = DR.$$;
  var hero = $('.hero');
  var copy = $('.hero-copy');
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ---------- the soul: it rises out of the word "soul." ---------- */
  var canvas = $('.soul-canvas');
  var scrollP = 0;
  var narrow = function (s) { return s.w < 820; };
  var mA = { x: 700, y: 300 };
  var small = window.innerWidth < 820;
  var soul = window.Soul && window.Soul.create(canvas, {
    seed: 1337,
    scale: small ? 0.72 : 1.25,
    decay: 0.94,
    exposure: 2.3,
    hal: 0.9,
    vol: 1, volR: small ? 0.075 : 0.13, beam: 0.9, motes: 1, ca: 0.003, beamSrc: small ? [0.1, -0.15, 0.5] : [0.16, -0.32, 0.66],
    maxDpr: small ? 1.5 : 2,
    anchor: function (s) { return { x: mA.x, y: mA.y - scrollP * s.h * 0.18 }; },
    clampPointer: function (s, x, y) {
      var rx = narrow(s) ? 60 : s.w * 0.2, ry = narrow(s) ? 40 : s.h * 0.16;
      return { x: clamp(mA.x + (x - mA.x) * 0.55, mA.x - rx, Math.min(s.w - 40, mA.x + rx)), y: clamp(mA.y + (y - mA.y) * 0.5, mA.y - ry, mA.y + ry * 0.5) };
    }
  });

  var words = [];
  function light() {
    if (!soul) return;
    var R = soul.S.w < 820 ? 320 : 760;
    for (var i = 0; i < words.length; i++) {
      var st = words[i].el.style;
      st.setProperty('--lx', (soul.S.hx - words[i].x).toFixed(1) + 'px');
      st.setProperty('--ly', (soul.S.hy - words[i].y).toFixed(1) + 'px');
      st.setProperty('--lr', (R * (0.85 + 0.15 * soul.S.intensity + soul.S.energy * 0.1)).toFixed(0) + 'px');
    }
  }
  function layout() {
    if (!soul) return;
    var c = canvas.getBoundingClientRect();
    var w = $('.hero-title .w-soul').getBoundingClientRect();
    if (c.width < 820) {
      mA = { x: Math.min(c.width - 52, (w.right + c.width) / 2 - c.left + 4), y: w.top + w.height * 0.12 - c.top };
    } else {
      mA = { x: w.left + w.width * 0.42 - c.left, y: w.top - w.height * 0.2 - c.top };
    }
    // the reading text sits in a slightly darker pocket of the scene
    var r = $('.hero-say').getBoundingClientRect();
    soul.S.shield = [(r.left - c.left) / c.width, (r.top - c.top) / c.height, (r.right - c.left) / c.width, (r.bottom - c.top) / c.height];
    soul.S.shieldK = 0.6;
    words = $$('.hero-title .w').map(function (el) { var r2 = el.getBoundingClientRect(); return { el: el, x: r2.left - c.left, y: r2.top - c.top }; });
    var strip = $('.strip');
    if (strip && c.width >= 820) hero.style.setProperty('--strip-h', strip.offsetHeight + 'px');
  }

  if (!soul) {
    hero.classList.add('no-gl');
  } else {
    layout();
    document.documentElement.classList.add('lit');
    soul.onFrame(function () { light(); });
    var relayout = function () { layout(); if (DR.reduced) { soul.still(170); light(); } };
    window.addEventListener('resize', layout);
    if (document.fonts) document.fonts.ready.then(relayout);
    setTimeout(layout, 1300);
    if (DR.reduced) {
      soul.S.wander = 0;
      soul.still(170);
      light();
    } else {
      soul.bindPointer(window);
      // depth: dust layers drift against the cursor at different rates
      var px = 0, py = 0, tx = 0, ty = 0;
      window.addEventListener('pointermove', function (e) { tx = (e.clientX / window.innerWidth - 0.5) * 0.06; ty = (e.clientY / window.innerHeight - 0.5) * 0.04; }, { passive: true });
      soul.onFrame(function (dt, s) {
        px += (tx - px) * 0.05 * dt; py += (ty - py) * 0.05 * dt;
        s.par[0] = px; s.par[1] = py - scrollP * 0.25;
      });
      var lastY = window.scrollY;
      window.addEventListener('scroll', function () {
        var y = window.scrollY, dy = Math.abs(y - lastY); lastY = y;
        scrollP = clamp(y / Math.max(1, hero.offsetHeight), 0, 1);
        // scrolling opens the shutter longer, lifts the soul and stirs the light
        soul.S.decay = 0.94 + 0.045 * scrollP;
        soul.S.volR = (small ? 0.075 : 0.13) * (1 + scrollP * 0.5);
        soul.S.energy = Math.min(1.6, soul.S.energy + Math.min(dy / 60, 0.6));
      }, { passive: true });

      if (DR.demo) {
        // A cursor sweeps across the hero, deterministically.
        var t0 = performance.now();
        soul.onFrame(function (dt, s) {
          var u = (performance.now() - t0) / 1000;
          if (u < 0.25 || u > 6) return;
          var k = (u - 0.25) / 4.4;
          var x = s.w * (0.3 + 0.62 * Math.min(1, k)) + Math.sin(k * 9) * s.w * 0.04;
          var y = mA.y + s.h * (0.12 * Math.sin(k * 7.4) - 0.06);
          soul.setPointer(x, y);
          tx = (x / s.w - 0.5) * 0.06; ty = (y / s.h - 0.5) * 0.04;
        });
      }
      soul.sync();
    }
  }
  /* ---------- prompt block ---------- */
  DR.bindCopy();
  var expand = $('.expand-btn'), body = $('.prompt-body');
  if (expand) expand.addEventListener('click', function () {
    var open = body.getAttribute('data-open') !== 'true';
    body.setAttribute('data-open', String(open));
    expand.setAttribute('aria-expanded', String(open));
    expand.textContent = open ? 'Fold it back' : 'Show all six steps';
  });

  /* ---------- archive: each soul's light signature ---------- */
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function signature(cv, seed) {
    var r = cv.getBoundingClientRect();
    if (!r.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    var c = cv.getContext('2d', { willReadFrequently: true }), w = r.width, h = r.height, R = rng(seed * 7919);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#121110'; c.fillRect(0, 0, w, h);
    var f1 = 1 + Math.floor(R() * 3), f2 = f1 + 1 + R() * 0.03, f3 = 1 + Math.floor(R() * 3) + R() * 0.02, f4 = f3 + 1 + R() * 0.03;
    var p1 = R() * 6.28, p2 = R() * 6.28, p3 = R() * 6.28, p4 = R() * 6.28, d = 0.0018 + R() * 0.0022;
    var cx = w * (0.44 + R() * 0.12), cy = h * (0.42 + R() * 0.08), A = Math.min(w, h) * 0.34;
    var pts = [];
    for (var t = 0; t < 900; t += 0.6) {
      var e = Math.exp(-d * t);
      pts.push([cx + A * e * (Math.sin(f1 * t * 0.05 + p1) * 0.62 + Math.sin(f2 * t * 0.05 + p2) * 0.38),
        cy + A * 1.2 * e * (Math.sin(f3 * t * 0.05 + p3) * 0.6 + Math.sin(f4 * t * 0.05 + p4) * 0.4) - t * 0.02]);
    }
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round'; c.lineJoin = 'round';
    var passes = [[22, 'rgba(255,61,42,', 0.10, 9], [8, 'rgba(232,228,218,', 0.10, 4], [0, 'rgba(244,240,232,', 0.42, 1]];
    passes.forEach(function (p) {
      c.shadowBlur = p[0]; c.shadowColor = p[1] + '0.9)';
      for (var i = 1; i < pts.length; i += 40) {
        var a = p[2] * (1 - i / pts.length * 0.75);
        c.strokeStyle = p[1] + a + ')'; c.lineWidth = p[3];
        c.beginPath(); c.moveTo(pts[i - 1][0], pts[i - 1][1]);
        for (var j = i; j < Math.min(pts.length, i + 41); j++) c.lineTo(pts[j][0], pts[j][1]);
        c.stroke();
      }
    });
    c.shadowBlur = 0;
    var g = c.createRadialGradient(pts[0][0], pts[0][1], 0, pts[0][0], pts[0][1], A * 0.55);
    g.addColorStop(0, 'rgba(255,250,240,0.55)'); g.addColorStop(0.2, 'rgba(232,228,218,0.14)'); g.addColorStop(1, 'rgba(232,228,218,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // silver grain, only where there is light
    c.globalCompositeOperation = 'source-over';
    var img = c.getImageData(0, 0, cv.width, cv.height), px = img.data;
    for (var k = 0; k < px.length; k += 4) {
      var l = px[k] / 255;
      if (l < 0.03) continue;
      var n = (R() - 0.5) * 34 * (0.3 + 3 * l * (1 - l));
      px[k] += n; px[k + 1] += n; px[k + 2] += n;
    }
    c.putImageData(img, 0, 0);
  }
  function drawFrames() {
    $$('.frame').forEach(function (f) {
      var img = $('.frame-img', f);
      f.style.setProperty('--imgh', img.offsetHeight + 'px');
      signature($('canvas', f), Number(f.getAttribute('data-seed')) || 1);
    });
  }
  drawFrames();
  var rt = 0;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(drawFrames, 200); });

  /* ---------- ledger ---------- */
  var L = DR.ledger;
  L.bind(document);
  L.on(function (what) {
    if (what !== 'answer') return;
    DR.mark($('.lframe[data-frame="answers"]'));
    setTimeout(function () { $$('.rebate-live b.tick').forEach(function (b) { b.classList.remove('tick'); }); }, 1400);
  });
  L.start();

  DR.develop();
})();
