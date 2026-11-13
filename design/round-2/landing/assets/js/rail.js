/* Sell Your Soul: the hanging souls rail.
   The section pins while the visitor scrolls; scroll progress drives the rail through a critically
   damped spring; every soul is a damped pendulum hanging from a brass ring, driven by the rail's
   acceleration and speed, a soft breeze and pointer brushes. Runs inside landing.js's single
   requestAnimationFrame loop. Only transform and opacity change per frame; geometry is cached.
   Sign convention: θ > 0 means the bottom of the soul is to the RIGHT of the ring.
   CSS rotate() is clockwise, which moves a hanging bottom to the LEFT, so we write rotate(-θ). */
(() => {
  'use strict';
  const FT = window.FeltTheatre;
  const section = document.getElementById('souls');
  if (!FT || !section) return;
  const stage = section.querySelector('.souls-stage');
  const track = section.querySelector('.track');
  const lis = [...track.querySelectorAll('.soul')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2, DEG = 180 / Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- constants (reported in the final notes) ---------- */
  const K = {
    railPeriod: 0.25,          // s, critically damped spring from scroll target to drawn rail
    lowpass: 0.04,             // s, time constant of the a_rail / v_rail filters
    Tmin: 1.6, Tmax: 2.4,      // s, pendulum period, short thread to long thread
    zeta: 0.12,                // pendulum damping ratio
    ka: 0.06,                  // acceleration coupling (dimensionless): swing on start and stop
    kv: 0.115,                 // air-drag coupling, 1/s: trailing while the rail keeps moving
    refSlot: 230,              // px; couplings are normalised to desktop size and to page-scroll speed
    maxDeg: 28,                // |θ| clamp
    wind: 0.11,                // rad/s², breeze amplitude
    kick: 0.0009,              // rad/s per px/s of pointer speed, when it brushes through a soul
    kickMax: 1.2,              // rad/s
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

  const souls = lis.map((li, i) => {
    const eyes = (li.dataset.eyes || '').split('|').filter(Boolean).map((s) => {
      const [cx, cy, rx, ry, rot] = s.split(' ').map(Number);
      return { cx, cy, rx, ry, rot };
    });
    const r = (k) => Math.sin(i * 12.9898 + k * 78.233) * 43758.5453 % 1;   // stable per-soul pseudo-random
    const rnd = (k) => Math.abs(r(k));
    return {
      li, i, eyes,
      swing: li.querySelector('.swing'), body: li.querySelector('.body'), art: li.querySelector('.art'),
      tag: li.querySelector('.tag'), img: li.querySelector('.art img'), canvas: li.querySelector('.art canvas'),
      eyed: li.querySelector('.art img') ? li.querySelector('.art img').getAttribute('src') : null,
      noeyes: li.dataset.noeyes || null,
      baseTag: i % 2 ? 1.5 : -1.5,
      th: 0, om: 0, d: 0, dv: 0, thAcc: 0,
      wn: TAU / 2, L: 200,
      ph: [rnd(1) * TAU, rnd(2) * TAU, rnd(3) * TAU, rnd(4) * TAU],
      breathT: 3 + rnd(5), breathPh: rnd(6) * TAU,
      rig: null, blink: null, glance: { next: 0, x: 0, y: 0 }, drawn: { gx: 9, gy: 9, b: 9 },
      inside: false, visible: false,
    };
  });
  window.__rail.souls = souls;          // read by tools/rail-film.mjs (closed-eye check)

  /* ---------- geometry (layout reads happen only here) ---------- */
  function measure() {
    G.vw = innerWidth; G.vh = innerHeight;
    const first = lis[0], lastLi = lis[lis.length - 1];
    G.slot = first.offsetWidth;
    const pad = parseFloat(getComputedStyle(track).paddingRight) || 0;
    G.trackW = lastLi.offsetLeft + lastLi.offsetWidth + pad;
    G.travel = Math.max(0, G.trackW - G.vw);
    const pin = Math.min(1.6 * G.vh, G.travel);
    section.style.setProperty('--pin', Math.round(pin) + 'px');
    const sr = section.getBoundingClientRect();
    G.secTop = sr.top + scrollY;
    G.stageH = stage.offsetHeight;
    G.range = Math.max(1, section.offsetHeight - G.stageH);
    G.trackTop = track.getBoundingClientRect().top - stage.getBoundingClientRect().top;
    G.norm = G.travel ? (G.range / G.travel) * (G.slot / K.refSlot) : 1;
    const lens = souls.map((s) => s.li.querySelector('.thread').offsetHeight);
    const lo = Math.min(...lens), hi = Math.max(...lens);
    souls.forEach((s, i) => {
      const len = lens[i];
      const ax = parseFloat(getComputedStyle(s.li).getPropertyValue('--ax')) || 0.4;
      const ay = parseFloat(getComputedStyle(s.li).getPropertyValue('--ay')) || 0.18;
      s.base = s.li.offsetLeft + G.slot / 2;           // ring x in the track
      s.artW = s.art.offsetWidth; s.artH = s.art.offsetHeight;
      s.top = G.trackTop + 18 + len;                   // thread end, stage coordinates
      s.L = 18 + len + s.artH * Math.max(0.15, 0.5 - ay);  // ring to the soul's centre of mass, px
      const T = K.Tmin + (K.Tmax - K.Tmin) * (hi > lo ? (len - lo) / (hi - lo) : 0.5);
      s.wn = TAU / T;
      if (s.eyes.length) {
        const ex = (s.eyes[0].cx + s.eyes[1].cx) / 2, ey = (s.eyes[0].cy + s.eyes[1].cy) / 2;
        s.eyeDX = (ex - ax) * s.artW; s.eyeY = s.top + (ey - ay) * s.artH;
      } else { s.eyeDX = 0; s.eyeY = s.top + s.artH * 0.25; }
      s.hitW = s.artW * 0.22; s.hitH = s.artH * 0.75;
      if (s.rig) s.rig.setSize(s.artW, s.artH), s.drawn.gx = 9;
    });
  }

  /* ---------- eyes: eyeless image + code-drawn beads ---------- */
  function setupEyes(s) {
    if (!s.eyes.length || !s.noeyes || !s.canvas || s.rig) return;
    s.rig = new FT.EyeRig(s.canvas, s.eyes, [s.art.offsetWidth || 280, s.art.offsetHeight || 264]);
    s.blink = new FT.Blinker(1000 + Math.random() * 5000, 40, 3000, 4000);   // every 3 to 7 s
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

  function progress() { return clamp(-(G.secTop - sy) / G.range, 0, 1); }
  function stageTop() { const s = G.secTop - sy; return Math.min(Math.max(s, 0), s + G.range); }

  /* ---------- pointer: gaze target and brush kicks ---------- */
  addEventListener('pointermove', (e) => {
    const now = performance.now();
    const dt = Math.max(8, now - pointer.lastT) / 1000;
    pointer.vx = pointer.vx * 0.5 + ((e.clientX - pointer.lastX) / dt) * 0.5;
    pointer.lastX = e.clientX; pointer.lastT = now;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = now;
    if (!live || !onScreen) return;
    const top = stageTop();
    for (const s of souls) {
      if (!s.visible) continue;
      const cx = s.base + rail.x + s.th * s.L * 0.6;   // rough horizontal position of the body
      const y0 = top + s.top;
      const inside = Math.abs(e.clientX - cx) < s.hitW && e.clientY > y0 && e.clientY < y0 + s.hitH;
      if (inside && !s.inside) s.om = clamp(s.om + clamp(pointer.vx * K.kick, -K.kickMax, K.kickMax), -3, 3);
      s.inside = inside;
    }
  }, { passive: true });

  // Hover or focus: a small happy wiggle of the plush body.
  souls.forEach((s) => {
    const wiggle = () => { if (live) s.dv += (s.i % 2 ? 1 : -1) * 1.9; };
    s.body.addEventListener('pointerenter', wiggle);
    s.body.addEventListener('focus', wiggle);
  });

  // Keyboard: a focused soul is scrolled onto the screen.
  track.addEventListener('focusin', (e) => {
    if (!live) return;
    const li = e.target.closest('.soul');
    const s = souls.find((q) => q.li === li);
    if (!s || !G.travel) return;
    const want = clamp(s.base - G.vw / 2, 0, G.travel);
    const top = G.secTop + (want / G.travel) * G.range;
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
    for (const s of souls) {
      const p = s.ph;
      const gust = 0.75 + 0.25 * Math.sin(t * 0.23 + p[3]);
      const wind = K.wind * gust * (Math.sin(t * 0.9 + p[0]) + 0.7 * Math.sin(t * 1.7 + p[1]) + 0.5 * Math.sin(t * 2.6 + p[2]));
      const acc = -s.wn * s.wn * Math.sin(s.th) - 2 * K.zeta * s.wn * s.om - (drive * Math.cos(s.th)) / s.L + wind;
      s.om += acc * h;
      s.th += s.om * h;
      if (s.th > maxRad) { s.th = maxRad; if (s.om > 0) s.om *= -0.3; }
      else if (s.th < -maxRad) { s.th = -maxRad; if (s.om < 0) s.om *= -0.3; }
      s.thAcc = acc;
      // Plush floppiness: the body lags and overshoots the thread a little.
      const dacc = -wd * wd * s.d - 2 * K.flopZeta * wd * s.dv - K.flopDrive * acc;
      s.dv += dacc * h;
      s.d += s.dv * h;
    }
  }

  /* ---------- per frame ---------- */
  let acc = 0;
  FT.hooks.push((now, dt, calm) => {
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
      s.art.style.transform = `scale(${(br / sy2).toFixed(4)},${(br * sy2).toFixed(4)})`;
      const tagAbs = clamp(-bodyDeg * K.tagShare, -K.tagMaxDeg, K.tagMaxDeg);
      s.tag.style.transform = `rotate(${(tagAbs + bodyDeg).toFixed(2)}deg)`;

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
