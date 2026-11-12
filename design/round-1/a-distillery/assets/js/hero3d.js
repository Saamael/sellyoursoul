/* Landing hero in 3D. Loaded as a module after first paint; the SVG still life covers until then. */
import { createStill } from './still3d.js';

const S = window.SYS;
const root = document.documentElement;
const hero = document.querySelector('.hero');
const canvas = document.getElementById('scene');

let pulse = 0;
const demoStart = performance.now();

const still = (() => {
  try {
    return createStill(canvas, {
      startTime: 5,
      holdPointer: S.demo,
      still: S.reduced,
      level: 1.6,
      stopper: false,
      frame: (w, h, mobile) => mobile
        ? { fx: 0.62, fyBase: 0.8, dist: 18.5, lookY: 2.0 }
        : { fx: 0.665, fyBase: 0.86, dist: 13.2, lookY: 2.0 },
      beforeRender(api, dt) {
        const cond = S.cond || 0;
        api.state.cond = cond;
        api.setLevel(1.6 + cond * 0.6);
        pulse = Math.max(0, pulse - dt * 0.8);
        api.plumeMat.uniforms.uGain.value = 1 + pulse * 0.9;
        api.caustic.material.opacity = 0.6 + cond * 0.25 + pulse * 0.4;
        if (S.demo) {
          const s = (performance.now() - demoStart) / 1000;
          const r = canvas.getBoundingClientRect();
          const mouth = api.mouthScreen();
          const x = mouth.x + Math.sin(s * 1.1 - 1.5) * Math.min(r.width * 0.26, 380);
          const y = mouth.y - r.height * (0.22 + 0.08 * Math.sin(s * 0.8));
          if (s > 0.2) api.pointer(r.left + x, r.top + y);
        }
      }
    });
  } catch (e) { console.warn(e); return null; }
})();

if (!still) {
  root.classList.add('no-gl');
} else {
  if (S.reduced) still.state.breathe = false;
  // first frame, then reveal the canvas over the SVG still life
  still.render(0.016);
  requestAnimationFrame(() => { root.classList.add('gl3d'); });
  if (!S.reduced) {
    S.watchVisible(hero, (v) => still.setVisible(v));
    still.start();
    const move = (x, y) => { if (!S.demo) still.pointer(x, y); };
    hero.addEventListener('pointermove', (e) => move(e.clientX, e.clientY));
    hero.addEventListener('pointerdown', (e) => move(e.clientX, e.clientY));
    hero.addEventListener('touchmove', (e) => { if (e.touches[0]) move(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    hero.addEventListener('pointerleave', () => { if (!S.demo) still.leave(); });
    S.onDose = () => { pulse = 1; };   // each answer in the register makes the soul draw a breath of light
  } else {
    window.addEventListener('scroll', () => requestAnimationFrame(() => still.render(0)), { passive: true });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { still.paintLabel(); if (S.reduced) still.render(0); });
}
