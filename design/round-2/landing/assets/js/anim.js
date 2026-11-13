/* Sell Your Soul: the peeking skeleton in the trust section, a 12 fps stop-motion clip.
   Frames come from tools/make-anim.mjs: one sharp base ("shh", also the still <img>) and, for every
   other frame, only the box that differs, over it. The shown frame steps one frame at a time toward a
   target, at 12 fps: it never skips and never tweens.
   - Scroll: as the closet comes on screen the target runs from closed to "shh"; scrolling back closes it.
   - Hover, focus, tap or Enter when open: a peekaboo, back to frame 14 and forward to the end. 1.5 s rest.
   - At rest on "shh": the blink frame now and then, with the ghosts' blink timing (Felt.Blinker).
   - Frames are fetched when the closet is within 1.5 screens. Decoding happens in a small window of
     ImageBitmaps around the shown frame, off the draw path. Drawing happens only on a frame change,
     in the one shared loop (Felt.loop).
   - Reduced motion and no JS: the still <img> only. */
(() => {
  'use strict';
  const F = window.Felt;
  const box = document.querySelector('.closet[data-anim]');
  if (!F || !box) return;
  const still = box.querySelector('img');
  const canvas = box.querySelector('canvas');
  const url = box.dataset.anim;
  const dir = url.slice(0, url.lastIndexOf('/') + 1);
  const STEP = 1 / 12, WIN = 5, KEEP = 9, REST = 1.5;

  const stats = { bytes: 0, decoded: 0, peak: 0, n: 0, sum: 0, max: 0, shown: [], steps: [], draws: 0 };
  window.__anim = { stats };
  let M = null, frames = [], ix = {}, blobs = [], bmp = [], baseBmp = null, ctx = null;
  let cur = 0, shownIdx = -1, acc = 0, mode = 'scroll', phase = 0, restUntil = 0, scrollGoal = 0;
  let near = false, ready = false, onScreen = false, docTop = 0, h = 0;
  let blinker = null, blinkTicks = 0, wasBlink = false;

  const bytesOf = (b) => (b ? b.width * b.height * 4 : 0);
  const recount = () => {
    stats.decoded = bytesOf(baseBmp) + (canvas ? canvas.width * canvas.height * 4 : 0) + bmp.reduce((s, b) => s + bytesOf(b), 0);
    if (stats.decoded > stats.peak) stats.peak = stats.decoded;
  };

  async function load() {
    M = await (await fetch(url)).json();
    frames = M.frames;
    frames.forEach((f, i) => { ix[f.n] = i; });
    canvas.width = M.w; canvas.height = M.h;
    ctx = canvas.getContext('2d');
    still.loading = 'eager';
    if (!still.complete || !still.naturalWidth) await new Promise((r, j) => { still.addEventListener('load', r, { once: true }); still.addEventListener('error', j, { once: true }); });
    baseBmp = await createImageBitmap(still);
    const got = await Promise.all(frames.map((f) => (f.file ? fetch(dir + f.file).then((r) => r.blob()) : null)));
    blobs = got;
    stats.bytes = got.reduce((s, b) => s + (b ? b.size : 0), 0);
    measure();
    cur = scrollTarget();
    ready = true;
    blinker = new F.Blinker(4000 + Math.random() * 3000, 4000, 3000);
    feed();
    box.setAttribute('role', 'button');
    box.tabIndex = 0;
    box.setAttribute('aria-label', 'Knock on the closet');
    recount();
  }

  // Decode a window of frames around the shown one, plus the blink frame; drop the rest.
  let decoding = false;
  async function feed() {
    if (decoding || !ready) return;
    decoding = true;
    const want = new Set();
    const goal = goalIdx();
    const lo = Math.min(cur, goal), hi = Math.max(cur, goal);
    for (let i = Math.max(0, cur - WIN); i <= Math.min(frames.length - 1, cur + WIN); i++) {
      if (i >= lo - 2 && i <= hi + 2) want.add(i);
    }
    if (ix[M.blink] !== undefined) want.add(ix[M.blink]);
    for (const i of want) {
      if (!bmp[i] && blobs[i]) { bmp[i] = await createImageBitmap(blobs[i]); recount(); }
    }
    for (let i = 0; i < bmp.length; i++) {
      if (bmp[i] && Math.abs(i - cur) > KEEP && i !== ix[M.blink]) { bmp[i].close(); bmp[i] = null; }
    }
    recount();
    decoding = false;
  }
  const have = (i) => !frames[i].file || !!bmp[i];

  function measure() {
    const r = box.getBoundingClientRect();
    docTop = r.top + scrollY; h = r.height;
  }
  // Closed while the closet's middle is at the bottom of the screen; "shh" once it reaches 45% height.
  function scrollTarget() {
    if (!M) return 0;
    const cy = docTop + h / 2 - scrollY, vh = innerHeight;
    const p = F.clamp((vh - cy) / (vh * 0.55), 0, 1);
    const n = 1 + Math.round(p * (M.scrollEnd - 1));
    let i = 0;
    while (i + 1 < frames.length && frames[i + 1].n <= n) i++;
    return i;
  }
  function goalIdx() {
    const end = ix[M.scrollEnd];
    if (mode === 'peek') return phase === 0 ? ix[M.peekFrom] : frames.length - 1;
    // After a peekaboo it stays at the end until the scroll closes the door again.
    if (scrollGoal >= end && cur >= end) return cur;
    return scrollGoal;
  }

  function peek() {
    if (!ready || F.still() || mode === 'peek') return;
    if (performance.now() < restUntil || cur < ix[M.scrollEnd] - 3) return;
    mode = 'peek'; phase = 0; feed();
  }
  box.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') peek(); });
  box.addEventListener('click', peek);
  box.addEventListener('focus', () => { if (box.matches(':focus-visible')) peek(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); peek(); } });

  function draw(i) {
    const f = frames[i];
    ctx.clearRect(0, 0, M.w, M.h);
    ctx.drawImage(baseBmp, 0, 0);
    if (f.file) { ctx.clearRect(f.x, f.y, f.w, f.h); ctx.drawImage(bmp[i], f.x, f.y, f.w, f.h); }
    if (shownIdx < 0) box.classList.add('is-anim');   // the still stays until the first frame is drawn
    shownIdx = i; stats.draws++;
    stats.shown.push(f.n);
    if (stats.shown.length > 2000) stats.shown.splice(0, 1000);
  }

  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !near) { near = true; if (!F.still()) load().catch(() => box.classList.remove('is-anim')); }
  }, { rootMargin: '150% 0px' }).observe(box);
  new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; }, { rootMargin: '40px' }).observe(box);
  addEventListener('resize', () => ready && measure());
  new ResizeObserver(() => ready && measure()).observe(document.body);
  F.reduced.addEventListener('change', () => {
    if (F.still()) { box.classList.remove('is-anim'); box.removeAttribute('role'); box.removeAttribute('tabindex'); box.removeAttribute('aria-label'); }
    else if (near && !ready) load();
    else if (ready) { box.tabIndex = 0; box.setAttribute('role', 'button'); box.setAttribute('aria-label', 'Knock on the closet'); shownIdx = -1; }
  });

  F.loop.add((now, dt, calm) => {
    if (!ready || calm || !onScreen) return;
    const c0 = performance.now();
    scrollGoal = scrollTarget();
    acc = Math.min(acc + dt, STEP * 2);
    let show = cur;
    if (acc >= STEP) {
      acc -= STEP;
      const goal = goalIdx();
      if (cur !== goal) {
        const next = cur + Math.sign(goal - cur);
        if (have(next)) { cur = next; stats.steps.push(frames[cur].n); }   // wait for a frame rather than skip it
      }
      if (cur !== goalIdx() || !have(cur) || !have(ix[M.blink])) feed();
      if (mode === 'peek' && cur === goalIdx()) {
        if (phase === 0) phase = 1;
        else { mode = 'scroll'; restUntil = now + REST * 1000; }
      }
      // Blink: only at rest in the "shh" hold.
      const atRest = mode === 'scroll' && cur === goalIdx() && cur >= ix[M.scrollEnd];
      const b = blinker.value(now) > 0;
      if (atRest && b && !wasBlink) blinkTicks = 2;           // two frames of the blink, like a puppet
      wasBlink = b;
      if (blinkTicks > 0) { blinkTicks--; if (atRest && have(ix[M.blink])) show = ix[M.blink]; }
      if (show !== shownIdx && have(show)) draw(show);
    } else if (shownIdx < 0 && have(cur)) draw(cur);
    const cost = performance.now() - c0;
    stats.n++; stats.sum += cost; if (cost > stats.max && stats.n > 30) stats.max = cost;
  });
})();
