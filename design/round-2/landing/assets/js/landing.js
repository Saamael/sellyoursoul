/* Sell Your Soul: The Felt Theatre. Landing motion and small interactions.
   No libraries. Everything pauses when off-screen or when the tab is hidden. */
(() => {
  'use strict';

  const doc = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const demo = new URLSearchParams(location.search).has('demo');
  if (demo) doc.classList.add('is-demo');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const still = () => reduced.matches;

  /* ---------- where the ghost should look ---------- */
  const target = { x: innerWidth * 0.5, y: innerHeight * 0.62, set: false };
  const aim = (x, y) => { target.x = x; target.y = y; target.set = true; };
  addEventListener('pointermove', (e) => { if (!demo) aim(e.clientX, e.clientY); }, { passive: true });
  addEventListener('pointerdown', (e) => aim(e.clientX, e.clientY), { passive: true });
  // Keyboard users: the ghost looks at whatever has focus.
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!(el instanceof Element) || !el.matches(':focus-visible')) return;
    const r = el.getBoundingClientRect();
    aim(r.left + r.width / 2, r.top + r.height / 2);
  });

  /* ---------- eyes drawn in code on the eyeless felt ghost ----------
     Positions measured on cutout/house-ghost-b-felt.png (same framing as the eyeless image),
     as fractions of the cropped web image. rot in degrees (the left eye leans a little). */
  const EYES = [
    { cx: 0.291, cy: 0.3235, rx: 0.0345, ry: 0.066, rot: 9 },
    { cx: 0.518, cy: 0.326, rx: 0.0525, ry: 0.067, rot: 4 },
  ];

  class EyeRig {
    constructor(canvas, eyes = EYES, size = null) {
      this.c = canvas;
      this.eyes = eyes;
      this.x = canvas.getContext('2d');
      this.gx = 0; this.gy = 0; // smoothed gaze, -1..1
      this.blink = 0;
      if (size) this.setSize(size[0], size[1]); else this.resize();
    }
    setSize(cssW, cssH) { // no layout read: the caller knows the size
      const dpr = Math.min(2, devicePixelRatio || 1);
      this.w = Math.max(1, Math.round(cssW * dpr));
      this.h = Math.max(1, Math.round(cssH * dpr));
      this.c.width = this.w; this.c.height = this.h;
    }
    resize() {
      const r = this.c.getBoundingClientRect();
      const dpr = Math.min(2, devicePixelRatio || 1);
      this.w = Math.max(1, Math.round(r.width * dpr));
      this.h = Math.max(1, Math.round(r.height * dpr));
      this.c.width = this.w; this.c.height = this.h;
    }
    look(dt) {
      const r = this.c.getBoundingClientRect();
      const ex = r.left + r.width * 0.405, ey = r.top + r.height * 0.325; // between the eyes
      let dx = target.x - ex, dy = target.y - ey;
      const len = Math.hypot(dx, dy) || 1;
      const reach = clamp(len / (r.width * 1.1), 0, 1); // close to the face: small eye movement
      dx = (dx / len) * reach; dy = (dy / len) * reach;
      const k = 1 - Math.pow(0.0009, dt); // ~ fast but soft follow
      this.gx = lerp(this.gx, dx, k); this.gy = lerp(this.gy, dy, k);
    }
    draw() {
      const { x, w, h } = this;
      x.clearRect(0, 0, w, h);
      for (const e of this.eyes) {
        const rx = e.rx * w, ry = e.ry * h;
        const ox = this.gx * rx * 0.24, oy = this.gy * ry * 0.18;
        const b = this.blink;
        const lid = clamp((b - 0.55) / 0.45, 0, 1); // how much the closed-eye curve shows
        x.save();
        x.translate(e.cx * w, e.cy * h);
        x.rotate((e.rot * Math.PI) / 180);

        // Soft sunk-in shadow where the bead is stitched on; mostly gone while the eye is shut.
        // (The felt under it is plain: the eyeless images have the old stitch ring painted out.)
        x.save();
        x.globalAlpha = 1 - 0.85 * lid;
        x.translate(ox * 0.5 + rx * 0.06, oy * 0.5 + ry * 0.08);
        const sh = x.createRadialGradient(0, 0, rx * 0.5, 0, 0, rx * 1.35);
        sh.addColorStop(0, 'rgba(70,40,25,.42)'); sh.addColorStop(1, 'rgba(70,40,25,0)');
        x.scale(1, ry / rx);
        x.fillStyle = sh;
        x.beginPath(); x.arc(0, 0, rx * 1.35, 0, Math.PI * 2); x.fill();
        x.restore();

        if (lid < 1) {
          x.save();
          x.globalAlpha = 1 - lid;
          x.translate(ox, oy + ry * 0.3 * b);
          x.scale(1, Math.max(0.06, 1 - b));
          // Bead: a glossy black ellipse with a warm brown rim.
          const g = x.createRadialGradient(-rx * 0.25, -ry * 0.3, rx * 0.1, 0, 0, Math.max(rx, ry) * 1.02);
          g.addColorStop(0, '#3d2c2c'); g.addColorStop(0.55, '#0e080a'); g.addColorStop(0.86, '#120a0a'); g.addColorStop(1, '#4a2f1e');
          x.fillStyle = g;
          x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); x.fill();
          // Main highlight: a soft window reflection, upper left, sliding a little against the gaze.
          const hx = -rx * 0.34 - this.gx * rx * 0.1, hy = -ry * 0.48 - this.gy * ry * 0.06;
          const hg = x.createRadialGradient(hx, hy, 0, hx, hy, rx * 0.36);
          hg.addColorStop(0, 'rgba(255,250,240,.95)'); hg.addColorStop(0.6, 'rgba(255,245,230,.55)'); hg.addColorStop(1, 'rgba(255,245,230,0)');
          x.fillStyle = hg;
          x.beginPath(); x.ellipse(hx, hy, rx * 0.2, ry * 0.2, -0.5, 0, Math.PI * 2); x.fill();
          // Little warm glint from the lantern, lower left.
          x.fillStyle = 'rgba(255,190,110,.75)';
          x.beginPath(); x.ellipse(-rx * 0.42, ry * 0.62, rx * 0.09, ry * 0.05, -0.6, 0, Math.PI * 2); x.fill();
          x.restore();
        }
        if (lid > 0) {
          // Closed eye: the bead squashed down to a stitched-looking curve.
          x.globalAlpha = lid;
          x.strokeStyle = '#1a0f12'; x.lineCap = 'round'; x.lineWidth = rx * 0.3;
          x.beginPath();
          x.moveTo(-rx * 1.0 + ox, ry * 0.28 + oy);
          x.quadraticCurveTo(ox, ry * 0.62 + oy, rx * 1.0 + ox, ry * 0.28 + oy);
          x.stroke();
          x.globalAlpha = 1;
        }
        x.restore();
      }
    }
  }

  /* ---------- blink timing ---------- */
  class Blinker {
    constructor(firstIn, firstHold = 40, min = 3000, span = 3000) { this.next = performance.now() + firstIn; this.start = -1; this.double = false; this.hold = firstHold; this.min = min; this.span = span; }
    value(now) {
      if (this.start < 0 && now >= this.next) { this.start = now; }
      if (this.start < 0) return 0;
      const t = now - this.start;
      const H = this.hold, D = 150 + H; // close 70 ms, hold (40 ms), open 80 ms
      if (t >= D) {
        this.start = -1; this.hold = 40;
        if (!this.double && Math.random() < 0.18) { this.double = true; this.next = now + 120; }
        else { this.double = false; this.next = now + this.min + Math.random() * this.span; }
        return 0;
      }
      if (t < 70) return t / 70;
      if (t < 70 + H) return 1;
      return 1 - (t - 70 - H) / 80;
    }
  }

  /* ---------- hero ghost ---------- */
  const hero = document.querySelector('.hero');
  const ghost = document.getElementById('ghost');
  const body = ghost && ghost.querySelector('.ghost-body');
  const shadow = ghost && ghost.querySelector('.ghost-shadow');
  const rigs = [];
  if (ghost) rigs.push({ rig: new EyeRig(ghost.querySelector('.ghost-eyes')), blink: new Blinker(demo ? 1500 : 1800, demo ? 650 : 40), el: ghost });
  const peek = document.querySelector('.peeker canvas');
  if (peek) rigs.push({ rig: new EyeRig(peek), blink: new Blinker(2600), el: peek.closest('.spellbook') });

  const visible = new Map();
  const io = new IntersectionObserver((list) => list.forEach((en) => visible.set(en.target, en.isIntersecting)), { rootMargin: '80px' });
  rigs.forEach((r) => { visible.set(r.el, true); io.observe(r.el); });
  if (hero) { visible.set(hero, true); io.observe(hero); }

  addEventListener('resize', () => rigs.forEach((r) => r.rig.resize()));
  // Images settle their size after decoding.
  document.querySelectorAll('.ghost-body img, .peeker img').forEach((img) => {
    if (!img.complete) img.addEventListener('load', () => rigs.forEach((r) => r.rig.resize()), { once: true });
  });

  /* ---------- hanging props: idle sway + scroll push (a damped spring per prop) ---------- */
  const props = [...document.querySelectorAll('.prop[data-sway]')].map((el, i) => ({
    el, k: parseFloat(el.dataset.sway || '1.1'), a: 0, v: 0, phase: i * 1.7, on: true,
  }));
  const pio = new IntersectionObserver((list) => list.forEach((en) => { const p = props.find((q) => q.el === en.target); if (p) p.on = en.isIntersecting; }));
  props.forEach((p) => pio.observe(p.el));
  let lastY = scrollY, scrollV = 0;
  addEventListener('scroll', () => { const y = scrollY; scrollV += y - lastY; lastY = y; }, { passive: true });

  /* ---------- demo mode: a simulated cursor sweeps the stage ---------- */
  const dc = document.querySelector('.demo-cursor');
  function demoCursor(t) {
    const r = (ghost || hero).getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height * 0.4;
    const s = t / 1000;
    const x = cx + Math.sin(s * 1.3 - 1.4) * Math.min(innerWidth * 0.42, 560);
    const y = cy + Math.sin(s * 2.1) * Math.min(innerHeight * 0.3, 240);
    aim(x, y);
    if (dc) dc.style.transform = `translate(${x}px, ${y}px)`;
  }

  /* ---------- shared with rail.js ---------- */
  const hooks = [];
  window.FeltTheatre = { EyeRig, Blinker, hooks, pointer: target, demo };

  /* ---------- the loop ---------- */
  let last = performance.now();
  const t0 = last;
  let flame = 0.85;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    const calm = still();

    if (demo) demoCursor(now - t0);

    // Lantern flicker: layered slow sines plus a little noise, never a strobe.
    if (!calm) {
      const f = 0.8 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 13.1 + 1) * 0.04 + Math.sin(t * 2.2) * 0.05 + (Math.random() - 0.5) * 0.05;
      flame = lerp(flame, clamp(f, 0.55, 1), 0.35);
      hero && hero.style.setProperty('--flame', flame.toFixed(3));
    }

    for (const r of rigs) {
      if (!visible.get(r.el)) continue;
      if (calm) { r.rig.gx = 0.05; r.rig.gy = 0.15; r.rig.blink = 0; }
      else { r.rig.look(dt); r.rig.blink = r.blink.value(now); }
      r.rig.draw();
    }

    if (body && visible.get(hero)) {
      if (calm) {
        body.style.transform = '';
        shadow.style.transform = '';
      } else {
        const g = rigs[0].rig;
        const w = ghost.offsetWidth;
        const lift = Math.sin((t * Math.PI * 2) / 4.4) * w * 0.028; // a soft sine
        const tilt = g.gx * 6 + Math.sin(t * 0.9) * 1.2;
        body.style.transform =
          `perspective(1000px) translate3d(${(g.gx * w * 0.03).toFixed(2)}px, ${lift.toFixed(2)}px, 0) ` +
          `rotateY(${(g.gx * 12).toFixed(2)}deg) rotateX(${(-g.gy * 7).toFixed(2)}deg) rotate(${tilt.toFixed(2)}deg)`;
        const up = (1 - lift / (w * 0.028)) / 2; // 0 = lowest, 1 = highest
        shadow.style.transform = `translateX(${(g.gx * w * 0.04).toFixed(2)}px) scale(${(1.04 - up * 0.2).toFixed(3)})`;
        shadow.style.opacity = (0.95 - up * 0.4).toFixed(3);
      }
    }

    // Sway: scroll velocity kicks each prop; a spring brings it home.
    const push = clamp(scrollV, -80, 80);
    scrollV = 0;
    for (const p of props) {
      if (!p.on) continue;
      if (calm) { if (p.a) { p.a = 0; p.el.style.transform = ''; } continue; }
      const idle = Math.sin(t * (0.7 + p.k * 0.12) + p.phase) * 1.4 * p.k;
      p.v += (-(p.a - idle) * 26 - p.v * 3.2) * dt + push * 0.05 * p.k;
      p.a += p.v * dt;
      p.a = clamp(p.a, -14, 14);
      p.el.style.transform = `rotate(${p.a.toFixed(2)}deg)`;
    }
    // Other parts of the page (the souls rail) run in this same loop, after the reads above.
    for (const h of hooks) h(now, dt, calm);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------- after first paint and load, fetch the rest of the cast quietly ---------- */
  addEventListener('load', () => {
    const later = () => document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
    setTimeout(later, 600);
  });

  /* ---------- felt buttons squish for keyboard too ---------- */
  document.addEventListener('keydown', (e) => {
    const el = e.target;
    if (el instanceof Element && el.classList.contains('patch') && (e.key === 'Enter' || e.key === ' ')) {
      el.classList.add('is-pressed');
      setTimeout(() => el.classList.remove('is-pressed'), 140);
    }
  });

  /* ---------- copy buttons ---------- */
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
  const MSG = {
    prompt: ['Copied!', 'Prompt copied. Paste it into your agent and press Enter.'],
    'mcp-url': ['Copied!', 'MCP address copied. Add it to your agent as a server.'],
  };
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    const label = btn.querySelector('span');
    const original = label.textContent;
    const status = document.getElementById(btn.getAttribute('aria-describedby'));
    btn.addEventListener('click', async () => {
      const id = btn.dataset.copy;
      const ok = await copyText(document.getElementById(id).textContent.trim());
      const [short, long] = MSG[id] || ['Copied!', 'Copied.'];
      label.textContent = ok ? short : 'Select and copy';
      btn.classList.toggle('is-done', ok);
      if (status) status.textContent = ok ? long : 'Copy did not work here. Select the text and copy it by hand.';
      clearTimeout(btn._t);
      btn._t = setTimeout(() => { label.textContent = original; btn.classList.remove('is-done'); if (status) status.textContent = ''; }, 2600);
    });
  });

  /* ---------- show the whole prompt ---------- */
  const more = document.querySelector('.more');
  const prompt = document.getElementById('prompt');
  if (more && prompt) more.addEventListener('click', () => {
    const open = prompt.classList.toggle('is-open');
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'Fold it back up' : 'Show the whole prompt';
  });

  /* ---------- the ledger ticks (demo numbers, integer micro-dollars) ---------- */
  const nAnswers = document.querySelector('[data-count="answers"]');
  const nPaid = document.querySelector('[data-count="paid"]');
  const nSouls = document.querySelector('[data-count="souls"]');
  const ago = document.querySelector('[data-last-ago]');
  const who = document.querySelector('[data-who]');
  const what = document.querySelector('[data-what]');
  const agoText = (s) => (s === 0 ? 'just now' : s === 1 ? '1 second ago' : `${s} seconds ago`);
  const RECENT = [
    ['The Lightkeeper', 'dusk lighting'], ['Bevel', 'game prop topology'], ['The Funnel Keeper', 'onboarding emails'],
    ['Quiet Ledger', 'EU cross-border VAT'], ['Easing', 'UI timing'], ['The Lightkeeper', 'rush-job pricing'],
  ];
  const state = { answers: 1906, paid: 66_710_000, souls: 37, ago: 12, i: 0 };
  const PER_ANSWER_TO_SOUL = 35_000; // 3.5¢ of a 5¢ answer, in micro-dollars
  const fmtInt = (n) => n.toLocaleString('en-GB');
  const fmtUsd = (micro) => '$' + (Math.floor(micro / 10_000) / 100).toFixed(2);
  const pop = (el) => { if (still()) return; el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); };
  function tick() {
    state.answers += 1;
    state.paid += PER_ANSWER_TO_SOUL;
    nAnswers.textContent = fmtInt(state.answers); pop(nAnswers);
    nPaid.textContent = fmtUsd(state.paid); pop(nPaid);
    if (Math.random() < 0.08) { state.souls += 1; nSouls.textContent = fmtInt(state.souls); pop(nSouls); }
    state.i = (state.i + 1) % RECENT.length;
    who.textContent = RECENT[state.i][0];
    what.textContent = RECENT[state.i][1];
    state.ago = 0;
    ago.textContent = agoText(0);
    schedule();
  }
  function schedule() { setTimeout(tick, demo ? 1500 + Math.random() * 1000 : 4000 + Math.random() * 5000); }
  if (nAnswers && nPaid && ago && who && what) {
    schedule();
    setInterval(() => { state.ago += 1; ago.textContent = agoText(state.ago); }, 1000);
  }
})();
