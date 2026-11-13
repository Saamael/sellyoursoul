/* Sell Your Soul: a shared player for 12 fps stop-motion clips (the peeking skeleton, and later the
   crystal ball). Each element with data-anim="…/anim.json" is one clip, made by tools/make-anim.mjs:
   a static plate, overlays drawn at one fixed box over it, frame lists "enter", "hold" and "exit", and
   stories ("view", "poke") that join those lists into one performance.
   - A performance is time-based at 12 fps. It never follows the scroll and never restarts halfway.
   - "view" plays when the clip is at least 60% on screen, once, and re-arms after it fully leaves.
   - "poke" (hover, tap, focus, Enter or Space) plays only at rest, 2 s after the last performance.
   - A story starts only where the clip rests (its first frame is the frame shown), so nothing jumps.
   - It starts once its first 12 frames are decoded and keeps 16 decoded ahead. If a frame is still
     late it holds the current one (never skips) and counts a stall.
   - At most one frame advance and one draw per animation frame, in the shared loop (Felt.loop).
   - Frames are fetched when the clip is within 1.5 screens. Reduced motion and no JS: the still <img>.
   Measurements for tools/anim-film.mjs are in window.__anim. */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const STEP = 1000 / 12, START = 12, AHEAD = 16, BEHIND = 2, REST_MS = 2000, PARALLEL = 3;
  const clips = [...document.querySelectorAll('[data-anim]')].map(clip);
  window.__anim = { clips: clips.map((c) => c.stats) };
  if (!clips.length) return;
  F.loop.add((now, dt, calm) => { for (const c of clips) c.tick(now, calm); });

  function clip(el) {
    const url = el.dataset.anim, dir = url.slice(0, url.lastIndexOf('/') + 1);
    const img = el.querySelector('img'), canvas = el.querySelector('canvas');
    const label = el.dataset.animLabel || 'Play the animation';
    const stats = {
      name: url, bytes: 0, decoded: 0, peak: 0, n: 0, sum: 0, max: 0, stalls: 0, maxBeyond: 0,
      started: 0, perfs: [], maxPump: 0, maxDraw: 0, pokes: 0, pokesIgnored: 0, views: 0,
    };
    let M = null, ctx = null, ready = false, near = false, in60 = false, armed = true;
    const blobs = new Map(), bmp = new Map(), busy = new Set();
    let shown = 0, drawn = null, play = null, pending = null, lastEnd = -1e9;

    const key = (n) => (n === M.plateFrame ? 'plate' : M.files[n]);
    const planOf = (story) => M.play[story].flatMap((s) => M.seq[s]);
    const recount = () => {
      let s = canvas.width * canvas.height * 4;
      for (const b of bmp.values()) s += b.width * b.height * 4;
      stats.decoded = s; if (s > stats.peak) stats.peak = s;
    };

    async function load() {
      M = await (await fetch(url)).json();
      const keys = ['plate', ...new Set(Object.values(M.files))];
      const got = await Promise.all(keys.map((k) => fetch(dir + (k === 'plate' ? M.plate : k)).then((r) => {
        if (!r.ok) throw new Error(`clip frame ${k}: ${r.status}`);
        return r.blob();
      })));
      keys.forEach((k, i) => blobs.set(k, got[i]));
      stats.bytes = got.reduce((s, b) => s + b.size, 0);
      canvas.width = M.w; canvas.height = M.h;
      ctx = canvas.getContext('2d');
      bmp.set('plate', await createImageBitmap(blobs.get('plate')));   // the plate stays decoded
      shown = M.seq.enter[0];
      ready = true;
      interactive(true);
      recount();
    }
    function interactive(on) {
      if (on) { el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', label); }
      else { el.classList.remove('is-anim'); el.removeAttribute('role'); el.removeAttribute('tabindex'); el.removeAttribute('aria-label'); }
    }

    // Which frames should be decoded: the shown one, and a window of the performance ahead.
    function wanted() {
      const w = new Set(['plate', key(shown)]);
      const plan = play ? play.plan : pending ? planOf(pending) : null;
      const i = play ? play.i : 0;
      if (plan) for (let k = Math.max(0, i - BEHIND); k < Math.min(plan.length, i + AHEAD + 1); k++) w.add(key(plan[k]));
      return w;
    }
    function pump() {
      const w = wanted();
      for (const [k, b] of bmp) if (!w.has(k)) { b.close(); bmp.delete(k); break; }   // one release per frame
      let started = 0;                         // at most one new decode per animation frame: keeps each frame cheap
      for (const k of w) {
        if (started || bmp.has(k) || busy.has(k) || busy.size >= PARALLEL) continue;
        started++;
        busy.add(k);
        createImageBitmap(blobs.get(k)).then((b) => {
          busy.delete(k);
          if (wanted().has(k)) bmp.set(k, b); else b.close();
          recount();
        }, () => busy.delete(k));
      }
      recount();
    }

    function trigger(story, why) {
      if (!ready || F.still() || play || pending) return false;
      if (why === 'poke' && performance.now() - lastEnd < REST_MS) return false;
      if (planOf(story)[0] !== shown) return false;
      pending = story;
      return true;
    }
    const poke = () => { stats.pokes++; if (!trigger('poke', 'poke')) stats.pokesIgnored++; };
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') poke(); });
    el.addEventListener('click', poke);
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) poke(); });
    el.addEventListener('keydown', (e) => { if (ready && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); poke(); } });

    new IntersectionObserver(([en]) => {
      if (en.isIntersecting && !near) { near = true; if (!F.still()) load().catch(() => interactive(false)); }
    }, { rootMargin: '150% 0px' }).observe(el);
    new IntersectionObserver(([en]) => {
      in60 = en.intersectionRatio >= 0.6;
      if (!en.isIntersecting) armed = true;      // fully off screen: the next view plays again
    }, { threshold: [0, 0.6] }).observe(el);
    F.reduced.addEventListener('change', () => {
      if (F.still()) { play = pending = null; interactive(false); }
      else if (near && !ready) load().catch(() => interactive(false));
      else if (ready) { interactive(true); drawn = null; }
    });

    function tick(now, calm) {
      if (!ready || calm) return;
      const c0 = performance.now();
      if (armed && in60 && trigger('view', 'view')) { armed = false; stats.views++; }
      if (play || pending || drawn === null) { const t = performance.now(); pump(); if (stats.n > 30) stats.maxPump = Math.max(stats.maxPump, performance.now() - t); }
      if (pending && !play) {
        const plan = planOf(pending);
        let ok = true;
        for (let k = 0; k < Math.min(START, plan.length); k++) if (!bmp.has(key(plan[k]))) { ok = false; break; }
        if (ok) {
          play = { story: pending, plan, i: 0, due: now + STEP, shownAt: now, t0: now, late: false, stalls: 0, maxBeyond: 0, seq: [0] };
          pending = null; stats.started++;
        }
      }
      if (play && now >= play.due) {
        const p = play, next = p.i + 1;
        const beyond = now - p.shownAt - STEP;
        if (next >= p.plan.length) {
          if (beyond > p.maxBeyond) p.maxBeyond = beyond;
          stats.perfs.push({ story: p.story, plan: p.plan, seq: p.seq, stalls: p.stalls, maxBeyondMs: +p.maxBeyond.toFixed(1), ms: +(now - p.t0).toFixed(0), plannedMs: +(p.plan.length * STEP).toFixed(0) });
          if (stats.perfs.length > 50) stats.perfs.shift();
          if (p.maxBeyond > stats.maxBeyond) stats.maxBeyond = p.maxBeyond;
          play = null; lastEnd = now;
        } else if (bmp.has(key(p.plan[next]))) {
          if (beyond > p.maxBeyond) p.maxBeyond = beyond;
          p.i = next; p.seq.push(next); p.shownAt = now; p.late = false;
          p.due = now - p.due < STEP ? p.due + STEP : now + STEP;   // keep to time; drop a debt longer than a frame
          shown = p.plan[next];
        } else if (!p.late) { p.late = true; p.stalls++; stats.stalls++; }   // hold this frame; never skip
      }
      const k = key(shown);
      if (k !== drawn && bmp.has(k)) {
        const t = performance.now(), b = M.box, plate = bmp.get('plate');
        if (drawn === null) { ctx.clearRect(0, 0, M.w, M.h); ctx.drawImage(plate, 0, 0); }   // outside the box the plate never changes
        else { ctx.clearRect(b.x, b.y, b.w, b.h); ctx.drawImage(plate, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h); }
        if (k !== 'plate') ctx.drawImage(bmp.get(k), b.x, b.y);
        drawn = k;
        el.classList.add('is-anim');           // the still stays until the first frame is drawn
        if (stats.n > 30) stats.maxDraw = Math.max(stats.maxDraw, performance.now() - t);
      }
      const cost = performance.now() - c0;
      stats.n++; stats.sum += cost; if (cost > stats.max && stats.n > 30) stats.max = cost;
      if (cost > 2) stats.over2 = (stats.over2 || 0) + 1;
    }
    return { tick, stats };
  }
})();
