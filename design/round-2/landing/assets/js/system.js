/* system.html only: show each component on cream as well as on night, fill the footlights,
   and wire the "Lower a toast" sample. */
(() => {
  'use strict';
  // Each .duo is written once on night; the cream half is a copy with fresh ids.
  document.querySelectorAll('[data-duo]').forEach((duo, n) => {
    const night = duo.querySelector('.on-night');
    const cream = night.cloneNode(true);
    cream.className = 'on-cream';
    cream.querySelector('.duo-label').textContent = 'On cream';
    const map = {};
    cream.querySelectorAll('[id]').forEach((el) => { map[el.id] = `${el.id}-c${n}`; el.id = map[el.id]; });
    cream.querySelectorAll('[for],[aria-describedby],[aria-controls],[aria-labelledby],[data-copy]').forEach((el) => {
      for (const a of ['for', 'aria-describedby', 'aria-controls', 'aria-labelledby', 'data-copy']) {
        const v = el.getAttribute(a);
        if (v) el.setAttribute(a, v.split(' ').map((id) => map[id] || id).join(' '));
      }
    });
    duo.append(cream);
  });
  document.querySelectorAll('ol.lights[data-lights]').forEach((ol) => {
    const on = Number(ol.dataset.lights);
    for (let i = 0; i < 20; i++) { const li = document.createElement('li'); if (i < on) li.className = 'on'; ol.append(li); }
  });
  // EyeRig.setSize: the art is rotated, so size the canvas from its CSS box, not the bounding box.
  const tilt = document.getElementById('sys-tilt-eyes');
  if (tilt && window.Felt) {
    const box = tilt.parentElement, img = box.querySelector('img');
    const rig = new window.Felt.EyeRig(tilt);
    const draw = () => { rig.setSize(box.offsetWidth, img.offsetHeight || box.offsetWidth * 1184 / 1100); rig.draw(); };
    if (img.complete) draw(); else img.addEventListener('load', draw, { once: true });
    addEventListener('resize', draw);
  }
  // The summoning candle: every cell is fed fake server data { candle: { level, percent }, edition, ... }.
  if (window.Candle) {
    document.querySelectorAll('[data-candle]').forEach((n) => {
      const h = window.Candle.mount(n, JSON.parse(n.dataset.fake || '{}'), { topups: n.hasAttribute('data-topups'), wallets: n.hasAttribute('data-wallets'), claimed: n.hasAttribute('data-claimed'), intro: n.hasAttribute('data-intro') });
      n.addEventListener('candle:open', () => { const m = document.getElementById('candle-live'); m.scrollIntoView({ block: 'center' }); window.Felt.toast('The candle panel opens here.'); });
      n.addEventListener('candle:topup', () => window.Felt.toast('Top-ups are coming soon.'));
      if (n.id === 'candle-live') {
        // A stand-in for the server (src/keys/edition.ts decides the level there); the page only shows its reply.
        let bal = 1_000_000;
        const reply = () => {
          const pct = Math.round((bal / 1_000_000) * 100);
          return { paid_micro_usd: 0, free_micro_usd: bal, answers_left: Math.floor(bal / 50_000), edition: 88, candle: { level: pct > 60 ? 'full' : pct >= 20 ? 'half' : 'stub', percent: pct } };
        };
        document.getElementById('candle-spend').addEventListener('click', () => { if (bal >= 50_000) { bal -= 50_000; h.update(reply()); } });
        document.getElementById('candle-refill').addEventListener('click', () => { bal = 1_000_000; h.update(reply()); });
      }
    });
  }
  document.querySelectorAll('[data-toast]').forEach((b) => b.addEventListener('click', () => window.Felt.toast('Thanks. Your note goes to The Lightkeeper.', { ok: true })));
})();
