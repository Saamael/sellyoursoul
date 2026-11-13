/* Sell Your Soul: the hanging souls rail.
   The section pins while the visitor scrolls; scroll progress drives the rail through a critically
   damped spring; every soul is a damped pendulum hanging from a brass ring, driven by the rail's
   acceleration and speed, a soft breeze and pointer brushes. Runs in the page's one loop (Felt.loop).
   Eyes are Felt.EyeRig and Felt.Blinker; names, badges, eye positions and hang points come from
   souls-data.js (window.SoulsData), the same data summon.html uses. Felt.swing is not used here: the
   rail drives each pendulum with its own speed and acceleration, which Felt.swing has no input for.
   Only transform and opacity change per frame; geometry is cached.
   Sign convention: θ > 0 means the bottom of the soul is to the RIGHT of the ring.
   CSS rotate() is clockwise, which moves a hanging bottom to the LEFT, so we write rotate(-θ). */
(() => {
  'use strict';
  const F = window.Felt, D = window.SoulsData;
  const section = document.getElementById('souls');
  if (!F || !section) return;
  // Felt.EyeRig sizes its canvas from a layout read; on the rail the size is known from the cached
  // geometry, and the art is rotated, so its bounding box would be wrong. setSize skips the read.
  class RailRig extends F.EyeRig {
    setSize(cssW, cssH) {
      const dpr = Math.min(2, devicePixelRatio || 1);
      this.w = Math.max(1, Math.round(cssW * dpr)); this.h = Math.max(1, Math.round(cssH * dpr));
      this.c.width = this.w; this.c.height = this.h; this.cssW = cssW;
    }
  }
  const stage = section.querySelector('.souls-stage');
  const track = section.querySelector('.track');
  const lis = [...track.querySelectorAll('.soul')];
  const reduced = F.reduced;
  const TAU = Math.PI * 2, DEG = 180 / Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- constants (reported in the final notes) ---------- */
  const K = {
    railPeriod: 0.25,          // s, critically damped spring from scroll target to drawn rail
    lowpass: 0.04,             // s, time constant of the a_rail / v_rail filters
    Tmin: 1.6, Tmax: 2.4,      // s, pendulum period, short thread to long thread
    zeta: 0.12,                // pendulum damping ratio
    ka: 0.07,                  // acceleration coupling (dimensionless): swing on start and stop
    kv: 0.155,                 // air-drag coupling, 1/s: trailing while the rail keeps moving
    refSlot: 230,              // px; couplings are normalised to desktop size and to page-scroll speed
    maxDeg: 28,                // |θ| clamp
    wind: 0.11,                // rad/s², breeze amplitude
    kick: 0.000225,            // rad/s per px/s of pointer speed, once, when the pointer enters a soul
    kickMax: 0.3,              // rad/s
    zetaHover: 0.5,            // damping ratio while the pointer is over a soul (or it has focus): it eases to rest
    flopZetaHover: 0.8,
    calmTime: 0.25,            // s, how fast a soul blends between free and calm damping
    para: 0.22,                // back layer speed, as a share of the rail
    holdVh: 0.5,               // screen heights of pin kept at the end, with the rail still
    ease: 0.1,                 // share of the rail travel eased in at the start and out at the end
    flopPeriod: 0.45, flopZeta: 0.3, flopDrive: 0.25,  // plush body lag δ
    squash: 0.05,              // max scaleY - 1 along the thread
    breath: 0.012,             // breathing scale amplitude
    tagShare: 0.3, tagMaxDeg: 6,
    step: 1 / 120,             // s, fixed physics step
  };
  const wr = TAU / K.railPeriod;
  const wd = TAU / K.flopPeriod;
  const maxRad = K.maxDeg / DEG;

  /* ---------- state ---------- */
  let live = false, onScreen = false;
  const G = {};                         // cached geometry
  const rail = { x: 0, v: 0, a: 0, aF: 0, vF: 0, target: 0 };
  let sy = scrollY;
  const pointer = { x: -1e4, y: -1e4, vx: 0, t: 0, lastX: 0, lastT: 0 };
  const stats = { n: 0, sum: 0, max: 0, samples: [] };
  window.__rail = { K, stats, rail };

  const backdrop = section.querySelector('.backdrop');
  const tapeFill = section.querySelector('.tape-fill'), tapeN = section.querySelector('.tape-count b');
  const souls = lis.map((li, i) => {
    const data = D && li.dataset.soul ? D.bySlug(li.dataset.soul) : null;
    const eyes = data ? F.parseEyes(data.eyes) : [];
    const r = (k) => Math.sin(i * 12.9898 + k * 78.233) * 43758.5453 % 1;   // stable per-soul pseudo-random
    const rnd = (k) => Math.abs(r(k));
    return {
      li, i, eyes, hit: li.querySelector('.hit'), isEmpty: li.classList.contains('is-empty'),
      z: K.zeta, calm: 0, hover: false, focus: false,
      swing: li.querySelector('.swing'), body: li.querySelector('.body'), art: li.querySelector('.art'),
      tag: li.querySelector('.tag'), img: li.querySelector('.art img'), canvas: li.querySelector('.art canvas'),
      eyed: li.querySelector('.art img') ? li.querySelector('.art img').getAttribute('src') : null,
      noeyes: data && eyes.length ? data.noeyes : null, ax: data ? data.ax : 0.5, ay: data ? data.ay : 0,
      baseTag: i % 2 ? 1.5 : -1.5,
      th: 0, om: 0, d: 0, dv: 0, thAcc: 0,
      wn: TAU / 2, L: 200,
      ph: [rnd(1) * TAU, rnd(2) * TAU, rnd(3) * TAU, rnd(4) * TAU],
      breathT: 3 + rnd(5), breathPh: rnd(6) * TAU,
      rig: null, blink: null, glance: { next: 0, x: 0, y: 0 }, drawn: { gx: 9, gy: 9, b: 9 },
      inside: false, visible: false,
    };
  });
  window.__rail.souls = souls;          // read by tools/rail-film.mjs
  window.__rail.G = G;

  /* ---------- geometry (layout reads happen only here) ---------- */
  function measure() {
    G.vw = innerWidth; G.vh = innerHeight;
    const first = lis[0], lastLi = lis[lis.length - 1];
    G.slot = first.offsetWidth;
    const pad = parseFloat(getComputedStyle(track).paddingRight) || 0;
    G.trackW = lastLi.offsetLeft + lastLi.offsetWidth + pad;
    G.travel = Math.max(0, G.trackW - G.vw);
    G.move = Math.min(1.6 * G.vh, G.travel);
    G.hold = G.travel ? K.holdVh * G.vh : 0;
    section.style.setProperty('--pin', Math.round(G.move + G.hold) + 'px');
    const sr = section.getBoundingClientRect();
    G.secTop = sr.top + scrollY;
    G.stageH = stage.offsetHeight;
    G.range = Math.max(1, section.offsetHeight - G.stageH);
    G.trackTop = track.getBoundingClientRect().top - stage.getBoundingClientRect().top;
    G.moveRange = Math.max(1, G.range * G.move / (G.move + G.hold || 1));   // scroll px over which the rail moves
    // Convert rail motion back to page-scroll px (the eased map is 1/(1-ease) steeper in the middle).
    G.norm = G.travel ? (G.moveRange * (1 - K.ease) / G.travel) * (G.slot / K.refSlot) : 1;
    G.n = souls.filter((s) => !s.isEmpty).length;
    G.base0 = lis[0].offsetLeft + G.slot / 2;
    if (backdrop) backdrop.style.width = Math.round(G.vw + G.travel * K.para + 40) + 'px';
    const lens = souls.map((s) => s.li.querySelector('.thread').offsetHeight);
    const lo = Math.min(...lens), hi = Math.max(...lens);
    souls.forEach((s, i) => {
      const len = lens[i];
      const { ax, ay } = s;
      s.base = s.li.offsetLeft + G.slot / 2;           // ring x in the track
      s.artW = s.art.offsetWidth; s.artH = s.art.offsetHeight;
      s.top = G.trackTop + 18 + len;                   // thread end, stage coordinates
      s.L = s.isEmpty
        ? 18 + len + s.tag.offsetTop + s.tag.offsetHeight / 2       // the tag is the weight
        : 18 + len + s.artH * Math.max(0.15, 0.5 - ay);              // ring to the soul's centre of mass, px
      const T = K.Tmin + (K.Tmax - K.Tmin) * (hi > lo ? (len - lo) / (hi - lo) : 0.5);
      s.wn = TAU / T;
      if (s.eyes.length) {
        const ex = (s.eyes[0].cx + s.eyes[1].cx) / 2, ey = (s.eyes[0].cy + s.eyes[1].cy) / 2;
        s.eyeDX = (ex - ax) * s.artW; s.eyeY = s.top + (ey - ay) * s.artH;
      } else { s.eyeDX = 0; s.eyeY = s.top + s.artH * 0.25; }
      if (s.rig) s.rig.setSize(s.artW, s.artH), s.drawn.gx = 9;
    });
  }

  /* ---------- eyes: eyeless image + code-drawn beads ---------- */
  function setupEyes(s) {
    if (!s.eyes.length || !s.noeyes || !s.canvas || s.rig) return;
    s.rig = new RailRig(s.canvas, s.eyes);
    s.rig.setSize(s.art.offsetWidth || 280, s.art.offsetHeight || 264);
    s.blink = new F.Blinker(1000 + Math.random() * 5000, 3000, 4000);   // every 3 to 7 s
    s.glance.next = performance.now() + 1000 + Math.random() * 4000;
    const img = s.img;
    const ready = () => { s.li.classList.add('has-eyes'); s.drawn.gx = 9; };
    img.addEventListener('load', function onload() {
      if (img.getAttribute('src') === s.noeyes) { img.removeEventListener('load', onload); ready(); }
    });
    img.addEventListener('error', () => { img.src = s.eyed; s.li.classList.remove('has-eyes'); }, { once: true });
    img.src = s.noeyes;                                  // the eyed image stays until the script gets here
    if (img.complete && img.naturalWidth && img.getAttribute('src') === s.noeyes) ready();
  }
  function teardownEyes(s) {
    if (!s.rig) return;
    s.li.classList.remove('has-eyes');
    if (s.img && s.eyed) s.img.src = s.eyed;
    s.rig = null;
  }

  /* ---------- live on / off ---------- */
  function start() {
    if (live) return;
    live = true;
    section.classList.add('is-live');
    souls.forEach(setupEyes);
    measure();
    rail.x = rail.target = -progress() * G.travel;
  }
  function stop() {
    if (!live) return;
    live = false;
    section.classList.remove('is-live');
    section.style.removeProperty('--pin');
    track.style.transform = '';
    if (backdrop) backdrop.style.transform = backdrop.style.width = '';
    souls.forEach((s) => { s.swing.style.transform = s.body.style.transform = s.art.style.transform = s.tag.style.transform = ''; teardownEyes(s); });
  }
  const apply = () => (reduced.matches ? stop() : start());
  reduced.addEventListener('change', apply);
  apply();

  addEventListener('resize', () => live && measure());
  if (document.fonts) document.fonts.ready.then(() => live && measure());
  addEventListener('load', () => live && measure());
  new ResizeObserver(() => live && measure()).observe(document.body);
  addEventListener('scroll', () => { sy = scrollY; }, { passive: true });

  // Scroll to rail: linear in the middle, eased in and out over the first and last K.ease of the
  // travel, then still for the hold at the end.
  function ease(f) {
    const e = K.ease, m = 1 / (1 - e);
    if (f < e) return (m * f * f) / (2 * e);
    if (f > 1 - e) return 1 - (m * (1 - f) * (1 - f)) / (2 * e);
    return m * (f - e / 2);
  }
  function progress() { return ease(clamp((sy - G.secTop) / G.moveRange, 0, 1)); }
  function stageTop() { const s = G.secTop - sy; return Math.min(Math.max(s, 0), s + G.range); }

  /* ---------- pointer: gaze target ---------- */
  addEventListener('pointermove', (e) => {
    const now = performance.now();
    const dt = Math.max(8, now - pointer.lastT) / 1000;
    pointer.vx = pointer.vx * 0.5 + ((e.clientX - pointer.lastX) / dt) * 0.5;
    pointer.lastX = e.clientX; pointer.lastT = now;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = now;
  }, { passive: true });

  // The still hit box: entering it gives one small nudge from the pointer's speed; while the pointer
  // stays (or the link has focus) the soul is damped to rest, so it is easy to click.
  souls.forEach((s) => {
    if (!s.hit) return;
    s.hit.addEventListener('pointerenter', () => {
      s.hover = true;
      if (live) s.om += clamp(pointer.vx * K.kick, -K.kickMax, K.kickMax);
    });
    s.hit.addEventListener('pointerleave', () => { s.hover = false; });
    s.hit.addEventListener('focus', () => { s.focus = true; });
    s.hit.addEventListener('blur', () => { s.focus = false; });
  });

  // Keyboard: a focused soul is scrolled onto the screen.
  track.addEventListener('focusin', (e) => {
    if (!live) return;
    const li = e.target.closest('.soul');
    const s = souls.find((q) => q.li === li);
    if (!s || !G.travel) return;
    const want = clamp(s.base - G.vw / 2, 0, G.travel) / G.travel;
    let lo = 0, hi = 1;                                   // invert the eased map
    for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (ease(mid) < want) lo = mid; else hi = mid; }
    const top = G.secTop + hi * G.moveRange;
    requestAnimationFrame(() => scrollTo({ top, left: 0, behavior: 'instant' }));
  });

  /* ---------- physics ---------- */
  function physics(h, t) {
    // Rail: critically damped spring toward the scroll target.
    rail.a = wr * wr * (rail.target - rail.x) - 2 * wr * rail.v;
    rail.v += rail.a * h;
    rail.x += rail.v * h;
    const k = h / (K.lowpass + h);
    rail.aF += (rail.a - rail.aF) * k;
    rail.vF += (rail.v - rail.vF) * k;
    // Normalised so the same scroll gesture gives the same swing at any screen size:
    // rail motion is converted back to page-scroll px, and lengths to desktop px.
    const drive = (K.ka * rail.aF + K.kv * rail.vF) * G.norm;
    const kc = h / (K.calmTime + h);
    for (const s of souls) {
      const p = s.ph;
      s.calm += ((s.hover || s.focus ? 1 : 0) - s.calm) * kc;
      const z = K.zeta + (K.zetaHover - K.zeta) * s.calm;
      const gust = (0.75 + 0.25 * Math.sin(t * 0.23 + p[3])) * (1 - 0.85 * s.calm);
      const wind = K.wind * gust * (Math.sin(t * 0.9 + p[0]) + 0.7 * Math.sin(t * 1.7 + p[1]) + 0.5 * Math.sin(t * 2.6 + p[2]));
      const acc = -s.wn * s.wn * Math.sin(s.th) - 2 * z * s.wn * s.om - (drive * Math.cos(s.th)) / s.L + wind;
      s.om += acc * h;
      s.th += s.om * h;
      if (s.th > maxRad) { s.th = maxRad; if (s.om > 0) s.om *= -0.3; }
      else if (s.th < -maxRad) { s.th = -maxRad; if (s.om < 0) s.om *= -0.3; }
      s.thAcc = acc;
      // Plush floppiness: the body lags and overshoots the thread a little.
      const fz = K.flopZeta + (K.flopZetaHover - K.flopZeta) * s.calm;
      const dacc = -wd * wd * s.d - 2 * fz * wd * s.dv - K.flopDrive * acc;
      s.dv += dacc * h;
      s.d += s.dv * h;
    }
  }

  /* ---------- per frame ---------- */
  let acc = 0;
  F.loop.add((now, dt, calm) => {
    if (!live) return;
    const top = stageTop();
    const was = onScreen;
    onScreen = top < G.vh && top + G.stageH > 0;
    if (!onScreen) return;
    if (!was) { rail.x = rail.target = -progress() * G.travel; rail.v = rail.aF = rail.vF = 0; acc = 0; }  // no jolt on re-entry
    const c0 = performance.now();
    const t = now / 1000;
    rail.target = -progress() * G.travel;
    acc += dt;
    let n = 0;
    while (acc >= K.step && n < 8) { physics(K.step, t); acc -= K.step; n++; }
    if (n === 8) acc = 0;

    track.style.transform = `translate3d(${rail.x.toFixed(2)}px,0,0)`;
    if (backdrop) backdrop.style.transform = `translate3d(${(rail.x * K.para).toFixed(2)}px,0,0)`;
    // Tape measure: how many souls have come on screen so far.
    const seen = clamp((G.vw - rail.x - G.base0) / G.slot, 0, G.n);
    if (tapeFill && Math.abs(seen - (G.seen ?? -1)) > 0.004) {
      tapeFill.style.transform = `scaleX(${(seen / G.n).toFixed(4)})`;
      const n = Math.max(1, Math.ceil(seen - 0.001));
      if (n !== G.seenN) { tapeN.textContent = n; G.seenN = n; }
      G.seen = seen;
    }
    const moving = Math.abs(rail.vF) > 160;
    const pointerHere = now - pointer.t < 4000 && pointer.y > top && pointer.y < top + G.stageH;
    let sum = 0, max = 0, vis = 0;
    for (const s of souls) {
      const x = s.base + rail.x;
      s.visible = x > -s.artW && x < G.vw + s.artW;
      if (!s.visible) continue;
      vis++;
      const deg = s.th * DEG, bodyDeg = (s.th + s.d) * DEG;
      sum += Math.abs(deg); if (Math.abs(deg) > max) max = Math.abs(deg);
      const sy2 = 1 + K.squash * Math.min(1, Math.abs(s.om) / 3);
      const br = 1 + K.breath * Math.sin((t / s.breathT) * TAU + s.breathPh);
      s.swing.style.transform = `rotate(${(-deg).toFixed(2)}deg)`;
      s.body.style.transform = `rotate(${(-s.d * DEG).toFixed(2)}deg)`;
      if (!s.isEmpty) {   // the empty slot's tag is the hanging weight: it turns with its hook
        s.art.style.transform = `scale(${(br / sy2).toFixed(4)},${(br * sy2).toFixed(4)})`;
        const tagAbs = clamp(-bodyDeg * K.tagShare, -K.tagMaxDeg, K.tagMaxDeg);
        s.tag.style.transform = `rotate(${(tagAbs + bodyDeg).toFixed(2)}deg)`;
      }

      if (s.rig && s.li.classList.contains('has-eyes')) {
        let tx, ty;
        if (pointerHere) {
          const dx = pointer.x - (x + s.eyeDX + s.th * s.L * 0.4), dy = pointer.y - (top + s.eyeY);
          const len = Math.hypot(dx, dy) || 1, reach = clamp(len / (s.artW * 0.9), 0, 1);
          tx = (dx / len) * reach; ty = (dy / len) * reach;
        } else if (moving) {
          tx = Math.sign(rail.vF) * 0.85; ty = 0.1;         // look the way the rail travels
        } else {
          if (now > s.glance.next) {
            const r = Math.random();
            s.glance.x = r < 0.3 ? 0 : (Math.random() * 2 - 1) * 0.85;
            s.glance.y = r < 0.3 ? 0.1 : (Math.random() * 2 - 1) * 0.55;
            s.glance.next = now + 4000 + Math.random() * 5000;
          }
          tx = s.glance.x; ty = s.glance.y;
        }
        const g = s.rig, kk = 1 - Math.pow(moving ? 0.0005 : 0.004, dt);
        g.gx += (tx - g.gx) * kk; g.gy += (ty - g.gy) * kk;
        g.blink = s.blink.value(now);
        const dr = s.drawn;
        if (Math.abs(dr.gx - g.gx) > 0.004 || Math.abs(dr.gy - g.gy) > 0.004 || dr.b !== g.blink) {
          g.draw(); dr.gx = g.gx; dr.gy = g.gy; dr.b = g.blink;
        }
      }
    }
    const cost = performance.now() - c0;
    stats.n++; stats.sum += cost; if (cost > stats.max && stats.n > 30) stats.max = cost;
    stats.last = { t: now, x: rail.x, v: rail.vF, a: rail.aF, mean: vis ? sum / vis : 0, max, cost };
    if (stats.record) stats.samples.push(stats.last);
  });
})();
