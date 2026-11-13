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
  document.querySelectorAll('[data-toast]').forEach((b) => b.addEventListener('click', () => window.Felt.toast('Thanks. Your note goes to The Lightkeeper.', { ok: true })));
})();
