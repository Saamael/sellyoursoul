/* Sell Your Soul: The Felt Theatre. Landing motion and small interactions.
   Built on felt.js (window.Felt): the house ghost is Felt.ghost, the peeking ghost uses Felt.EyeRig and
   Felt.Blinker, everything runs in the one Felt.loop, and felt.js handles copy buttons and patch squish.
   This file keeps only what is the landing's own: the hanging props, the lantern flicker, the peeker,
   the demo cursor, the prompt fold and the ledger. Everything pauses off-screen or in a hidden tab. */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const { clamp, lerp, still } = F;
  const demo = F.params.has('demo');
  if (demo) document.documentElement.classList.add('is-demo');

  /* ---------- demo mode: a simulated cursor sweeps the stage (registered first, so the ghost reads it) ---------- */
  const hero = document.querySelector('.hero');
  const fig = document.getElementById('ghost');
  const dc = document.querySelector('.demo-cursor');
  if (demo) {
    F.loop.add((now, dt, calm, t) => {
      const r = (fig || hero).getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height * 0.4;
      const x = cx + Math.sin(t * 1.3 - 1.4) * Math.min(innerWidth * 0.42, 560);
      const y = cy + Math.sin(t * 2.1) * Math.min(innerHeight * 0.3, 240);
      F.pointer.x = x; F.pointer.y = y;
      if (dc) dc.style.transform = `translate(${x}px, ${y}px)`;
    });
  }

  /* ---------- the house ghost: the shared felt ghost ---------- */
  const ghost = fig ? F.ghost(fig, { lift: 0.028, firstBlink: demo ? 1e9 : 1800 }) : null;
  if (ghost && demo) {   // in ?demo=1 the first blink comes at 1.5 s and holds 650 ms, so a screenshot can catch it
    setTimeout(() => { ghost.eyesClosed = true; }, 1500);
    setTimeout(() => { ghost.eyesClosed = false; ghost.blink = new F.Blinker(3000); }, 1500 + 125 + 650);
  }

  /* ---------- the ghost peeking over the spellbook ---------- */
  const peek = document.querySelector('.peeker canvas');
  if (peek) {
    const book = peek.closest('.spellbook');
    const rig = new F.EyeRig(peek);
    const blink = new F.Blinker(2600);
    let on = true;
    new IntersectionObserver(([en]) => { on = en.isIntersecting; }, { rootMargin: '80px' }).observe(book);
    const img = peek.parentElement.querySelector('img');
    if (img && !img.complete) img.addEventListener('load', () => rig.resize(), { once: true });
    addEventListener('resize', () => rig.resize());
    F.loop.add((now, dt, calm) => {
      if (!on) return;
      if (calm) { rig.gx = 0.05; rig.gy = 0.15; rig.blink = 0; }
      else {
        const r = peek.getBoundingClientRect();
        const ex = r.left + r.width * 0.405, ey = r.top + r.height * 0.325;   // between the eyes
        let dx = F.pointer.x - ex, dy = F.pointer.y - ey;
        const len = Math.hypot(dx, dy) || 1, reach = clamp(len / (r.width * 1.1), 0, 1);
        dx = (dx / len) * reach; dy = (dy / len) * reach;
        const k = 1 - Math.pow(0.0009, dt);
        rig.gx = lerp(rig.gx, dx, k); rig.gy = lerp(rig.gy, dy, k);
        rig.blink = blink.value(now);
      }
      rig.draw();
    });
  }

  /* ---------- lantern flicker: layered slow sines plus a little noise, never a strobe ---------- */
  let flame = 0.85, heroOn = true;
  if (hero) new IntersectionObserver(([en]) => { heroOn = en.isIntersecting; }).observe(hero);
  F.loop.add((now, dt, calm, t) => {
    if (calm || !hero || !heroOn) return;
    const f = 0.8 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 13.1 + 1) * 0.04 + Math.sin(t * 2.2) * 0.05 + (Math.random() - 0.5) * 0.05;
    flame = lerp(flame, clamp(f, 0.55, 1), 0.35);
    hero.style.setProperty('--flame', flame.toFixed(3));
  });

  /* ---------- hanging props: idle sway + scroll push (a damped spring per prop) ---------- */
  const props = [...document.querySelectorAll('.prop[data-sway]')].map((el, i) => ({
    el, k: parseFloat(el.dataset.sway || '1.1'), a: 0, v: 0, phase: i * 1.7, on: true,
  }));
  const pio = new IntersectionObserver((list) => list.forEach((en) => { const p = props.find((q) => q.el === en.target); if (p) p.on = en.isIntersecting; }));
  props.forEach((p) => pio.observe(p.el));
  let lastY = scrollY, scrollV = 0;
  addEventListener('scroll', () => { const y = scrollY; scrollV += y - lastY; lastY = y; }, { passive: true });
  F.loop.add((now, dt, calm, t) => {
    const push = clamp(scrollV, -80, 80);
    scrollV = 0;
    for (const p of props) {
      if (!p.on) continue;
      if (calm) { if (p.a) { p.a = 0; p.el.style.transform = ''; } continue; }
      const idle = Math.sin(t * (0.7 + p.k * 0.12) + p.phase) * 1.4 * p.k;
      p.v += (-(p.a - idle) * 26 - p.v * 3.2) * dt + push * 0.05 * p.k;
      p.a = clamp(p.a + p.v * dt, -14, 14);
      p.el.style.transform = `rotate(${p.a.toFixed(2)}deg)`;
    }
  });

  /* ---------- after first paint and load, fetch the rest of the cast quietly ---------- */
  addEventListener('load', () => {
    setTimeout(() => document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; }), 600);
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
  const money = window.SoulsData && window.SoulsData.money;
  const agoText = (s) => (s === 0 ? 'just now' : s === 1 ? '1 second ago' : `${s} seconds ago`);
  const RECENT = [
    ['The Lightkeeper', 'dusk lighting'], ['Bevel', 'game prop topology'], ['The Funnel Keeper', 'onboarding emails'],
    ['Quiet Ledger', 'EU cross-border VAT'], ['Easing', 'UI timing'], ['The Lightkeeper', 'rush-job pricing'],
  ];
  const state = { answers: 1906, paid: 66_710_000, souls: 37, ago: 12, i: 0 };
  const PER_ANSWER_TO_SOUL = money ? money.split().soul : 35_000;   // 3.5¢ of a 5¢ answer
  const NF = new Intl.NumberFormat('en-GB');   // made once: toLocaleString('en-GB') builds a new formatter each call
  const fmtInt = (n) => NF.format(n);
  const fmtUsd = money ? money.usd : (micro) => '$' + (Math.floor(micro / 10_000) / 100).toFixed(2);
  // The number pops (Web Animations, so no forced layout: restarting a CSS class cost a whole-page reflow
  // that held the clips' frames at 4x CPU). Each step eases like the felt squish.
  const SQUISH = 'cubic-bezier(.3, 1.6, .5, 1)';
  const POP = [{ transform: 'scale(1)', easing: SQUISH }, { transform: 'scale(1.14) rotate(-3deg)', offset: 0.4, easing: SQUISH }, { transform: 'scale(1)' }];
  const pop = (el) => { if (!still()) el.animate(POP, { duration: 500 }); };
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
