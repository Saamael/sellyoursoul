/* Sell Your Soul: a shared player for 12 fps stop-motion clips (the skeleton's closet, the ghost in the
   crystal ball). Each element with data-anim="…/anim.json" is one clip, made by tools/make-anim.mjs:
   a static plate, overlays drawn at one fixed box over it through one soft mask, frame lists (such as
   "enter", "hold", "exit") and stories ("view", "poke") that join those lists into one performance.
   - A performance is time-based at 12 fps. It never follows the scroll and never restarts halfway.
   - "view" plays when the clip is at least 60% on screen, once, and re-arms after it fully leaves.
   - "poke" (hover, tap, focus, Enter or Space) plays only at rest, 2 s after the last performance.
   - A story starts only where the clip rests (its first frame is the frame shown), so nothing jumps.
     A clip rests where its last performance ended. Before the first one it rests on "rest", swapped in
     for the still while the clip is off screen. If it is already on screen, it keeps the still and
     waits on "restSeen"; then its first view plays whichever story starts there.
   - It starts once its first 12 frames are decoded and keeps 16 decoded ahead. If a frame is still
     late it holds the current one (never skips) and counts a stall.
   - Drawing: the plate is cut by the mask (destination-out) and the overlay added (lighter), so inside
     the mask the frame replaces the plate exactly, alpha included; outside it nothing is redrawn.
   - At most one frame advance and one draw per animation frame, in the shared loop (Felt.loop).
   - Frames are fetched when the clip is within 1.5 screens, and never while another clip performs.
     Reduced motion and no JS: the still <img>, and nothing of the clip is fetched.
   - The label comes from data-anim-label, or the clip's own label. If the element has no <canvas>,
     one is made over the <img>, with the img's filter, z-index and float, so a page needs only the hook.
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
    const img = el.querySelector('img');
    let canvas = el.querySelector('canvas');
    const own = !canvas;                       // made here, styled inline
    const hidden = el.getAttribute('aria-hidden');
    const stats = {
      name: url, bytes: 0, decoded: 0, peak: 0, n: 0, sum: 0, max: 0, stalls: 0, maxBeyond: 0,
      started: 0, perfs: [], maxPump: 0, maxDraw: 0, pokes: 0, pokesIgnored: 0, views: 0,
      shown: null, drawnFirstAt: null, firstDrawOnScreen: null, requests: 0,
    };
    let M = null, ctx = null, ready = false, near = false, in60 = false, onScreen = false, armed = true;
    const blobs = new Map(), bmp = new Map(), busy = new Set();
    let shown = 0, drawn = null, play = null, pending = null, lastEnd = -1e9;

    const key = (n) => (n === M.plateFrame ? 'plate' : M.files[n]);
    const planOf = (story) => M.play[story].flatMap((s) => M.seq[s]);
    const recount = () => {
      let s = canvas.width * canvas.height * 4;
      for (const b of bmp.values()) s += b.width * b.height * 4;
      stats.decoded = s; if (s > stats.peak) stats.peak = s;
    };
    const get = (u) => { stats.requests++; return fetch(u); };

    function makeCanvas() {
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      const cs = getComputedStyle(img);
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      Object.assign(canvas.style, {
        position: 'absolute', left: '0', top: '0', width: '100%', height: 'auto',   // the img sits top-left, full width
        aspectRatio: `${M.w} / ${M.h}`, display: 'none', filter: cs.filter, zIndex: cs.zIndex, pointerEvents: 'none',
        animation: cs.animation,
      });
      img.after(canvas);
      const a = img.getAnimations()[0], b = canvas.getAnimations()[0];
      if (a && b) b.currentTime = a.currentTime;   // the same float as the still, in step
    }
    function showCanvas(on) {
      if (on) el.classList.add('is-anim'); else el.classList.remove('is-anim');
      if (own) { canvas.style.display = on ? 'block' : 'none'; img.style.visibility = on ? 'hidden' : ''; }
    }

    async function load() {
      // Never load while another clip performs or is on screen waiting for its first view: reading the
      // manifest and ~60 fetches cost about 10 to 15 ms of main thread, enough to hold the other clip's
      // frame on a slow phone.
      while (clips.some((c) => c.stats !== stats && c.busy())) await new Promise((r) => setTimeout(r, 250));
      stats.loadAt = Math.round(performance.now());
      M = await (await get(url)).json();
      const keys = ['plate', 'mask', ...new Set(Object.values(M.files))];
      const got = await Promise.all(keys.map((k) => get(dir + (k === 'plate' ? M.plate : k === 'mask' ? M.mask : k)).then((r) => {
        if (!r.ok) throw new Error(`clip frame ${k}: ${r.status}`);
        return r.blob();
      })));
      keys.forEach((k, i) => blobs.set(k, got[i]));
      stats.bytes = got.reduce((s, b) => s + b.size, 0);
      if (own) makeCanvas();
      canvas.width = M.w; canvas.height = M.h;
      ctx = canvas.getContext('2d');
      bmp.set('plate', await createImageBitmap(blobs.get('plate')));   // the plate and the mask stay decoded
      bmp.set('mask', await createImageBitmap(blobs.get('mask')));
      if (M.live) await setupLive();
      shown = onScreen ? M.restSeen : M.rest;
      ready = true; stats.readyAt = Math.round(performance.now());
      interactive(true);
      recount();
    }
    function interactive(on) {
      if (on) {
        el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', el.dataset.animLabel || M.label || 'Play the animation');
        if (hidden != null) el.removeAttribute('aria-hidden');
      } else {
        if (canvas) showCanvas(false);
        if (live) live.on = false;
        el.removeAttribute('role'); el.removeAttribute('tabindex'); el.removeAttribute('aria-label');
        if (hidden != null) el.setAttribute('aria-hidden', hidden);
      }
    }

    /* ---------- live eyes at rest (the ball: "live" in anim.json) ----------
       At the rest frame the painted eyes are replaced by code eyes that follow the pointer and blink.
       The rig is a Felt.EyeRig whose canvas is the eye box at the clip's own pixel size (setSize, no
       layout read); its draw() lays the eyeless patch (the still with its eyes filled from the face's
       felt) and then the painted eyes themselves (the still's pixels under a feathered mask), moved for
       the gaze and squashed for a blink. It is copied into the clip canvas, so at gaze 0 the picture is
       the still to within a level, and the eyes keep the dome's haze. Drawn only when the eyes move. */
    let live = null;
    class BallRig extends F.EyeRig {
      // EyeRig sizes the canvas it is given, so it gets a spare one; it then draws straight into the clip
      // canvas, offset to the eye box (bitmaps into the clip's own canvas: no extra canvas to upload).
      constructor(L, patch, sprite, target) { super(document.createElement('canvas'), L.eyes); this.L = L; this.patch = patch; this.sprite = sprite; this.x = target; }
      setSize(w, h) { this.w = w; this.h = h; this.cssW = w; }   // clip px, not CSS px; nothing to resize
      draw() {
        const { x, w, h, L } = this;
        x.save();
        x.translate(L.box.x, L.box.y);
        x.clearRect(0, 0, w, h);
        x.drawImage(this.patch, 0, 0);
        const b = this.blink, lid = Math.min(1, Math.max(0, (b - 0.55) / 0.45));
        L.eyes.forEach((e, i) => {
          const sx = i ? L.split : 0, sw = i ? w - L.split : L.split;
          const rx = e.rx * M.w, ry = e.ry * M.h, cy = e.cy * M.h - L.box.y;
          const ox = this.gx * rx * 0.45, oy = this.gy * ry * 0.3;
          x.save();
          x.beginPath(); x.rect(sx, 0, sw, h); x.clip();
          if (lid < 1) {
            x.globalAlpha = 1 - lid;
            x.save();
            x.translate(ox, cy + oy); x.scale(1, Math.max(0.06, 1 - b)); x.translate(0, -cy);
            x.drawImage(this.sprite, sx, 0, sw, h, sx, 0, sw, h);
            x.restore();
          }
          if (lid > 0) {          // a closed lid: a soft dark curve, the colour of the painted bead
            const cx = e.cx * M.w - L.box.x + ox;
            x.globalAlpha = lid * 0.85;
            x.strokeStyle = '#2a1b22'; x.lineCap = 'round'; x.lineWidth = Math.max(1.2, rx * 0.28);
            x.beginPath();
            x.moveTo(cx - rx * 0.95, cy + oy + ry * 0.15);
            x.quadraticCurveTo(cx, cy + oy + ry * 0.55, cx + rx * 0.95, cy + oy + ry * 0.15);
            x.stroke();
          }
          x.restore();
        });
        x.restore();
      }
    }
    async function setupLive() {
      const L = M.live;
      const [patch, sprite] = await Promise.all([L.patch, L.sprite].map((f) => get(dir + f).then((r) => {
        if (!r.ok) throw new Error(`live eyes ${f}: ${r.status}`);
        return r.blob();
      }).then((b) => createImageBitmap(b))));
      const rig = new BallRig(L, patch, sprite, ctx);
      rig.setSize(L.box.w, L.box.h);
      live = { L, rig, on: false, blink: new F.Blinker(800 + Math.random() * 2400, 2500, 3000), drawn: {}, last: 0,
        glance: { next: 0, x: 0, y: 0 } };
      stats.live = { on: false, onAt: null, blinks: 0, firstBlinkAt: null, draws: 0, gx: 0, gy: 0, maxMs: 0 };
    }
    const redo = () => { if (live) live.dirty = true; };
    addEventListener('scroll', redo, { passive: true });
    addEventListener('resize', redo);
    let ptype = 'mouse';                       // touch: look at the last touch for 4 s, then glance, like the rail ghosts
    addEventListener('pointermove', (e) => { ptype = e.pointerType; }, { passive: true });
    addEventListener('pointerdown', (e) => { ptype = e.pointerType; }, { passive: true });
    function liveEyes(now) {
      // Live after a performance has ended on the rest frame; they stay on while a poke is pending and
      // through its first frame (the rest frame), and go when the ghost starts down.
      const want = !!live && drawn !== null && shown === live.L.frame && stats.perfs.length > 0 &&
        (live.on ? !play || play.i === 0 : !play && !pending);
      const S = stats.live;
      if (!want) { if (live && live.on) { live.on = false; S.on = false; } return; }   // the next frame draw covers them
      const t0 = performance.now(), rig = live.rig;
      const dt = Math.min(0.05, live.last ? (now - live.last) / 1000 : 0); live.last = now;
      if (!live.on) {                          // the hand-over: the code eyes start exactly where the painted ones are
        live.on = true; S.on = true; S.onAt = S.onAt ?? Math.round(now);
        rig.gx = rig.gy = 0; rig.blink = 0; live.drawn = {};
        live.blink = new F.Blinker(800 + Math.random() * 2400, 2500, 3000);
      }
      if (!onScreen) return;
      if (!live.rect || live.dirty) { live.rect = el.getBoundingClientRect(); live.dirty = false; }   // read again only after a scroll or resize
      const r = live.rect;
      const ex = r.left + ((live.L.eyes[0].cx + live.L.eyes[1].cx) / 2) * r.width, ey = r.top + live.L.eyes[0].cy * r.height;
      const P = F.pointer;
      let tx, ty;
      if (P.t > 0 && (ptype === 'mouse' || ptype === 'pen' || now - P.t < 4000)) {
        const dx = P.x - ex, dy = P.y - ey, len = Math.hypot(dx, dy) || 1, reach = Math.min(1, len / (r.width * 1.1));
        tx = (dx / len) * reach; ty = (dy / len) * reach;
      } else {
        const g = live.glance;
        if (now > g.next) {
          const q = Math.random();
          g.x = q < 0.3 ? 0 : (Math.random() * 2 - 1) * 0.8; g.y = q < 0.3 ? 0.1 : (Math.random() * 2 - 1) * 0.5;
          g.next = now + 4000 + Math.random() * 5000;
        }
        tx = g.x; ty = g.y;
      }
      const kk = 1 - Math.pow(0.0009, dt);
      rig.gx += (tx - rig.gx) * kk; rig.gy += (ty - rig.gy) * kk;
      const b = live.blink.value(now);
      if (b > 0 && !(rig.blink > 0)) { S.blinks++; if (S.firstBlinkAt == null) S.firstBlinkAt = Math.round(now - S.onAt); }
      rig.blink = b;
      const d = live.drawn;
      if (d.gx === undefined || Math.abs(d.gx - rig.gx) > 0.003 || Math.abs(d.gy - rig.gy) > 0.003 || d.b !== rig.blink) {
        rig.draw();
        d.gx = rig.gx; d.gy = rig.gy; d.b = rig.blink; S.draws++;
      }
      S.gx = +rig.gx.toFixed(3); S.gy = +rig.gy.toFixed(3); S.blink = rig.blink;
      const ms = performance.now() - t0; if (ms > S.maxMs && stats.n > 30) S.maxMs = +ms.toFixed(2);
      S.n = (S.n || 0) + 1; S.sumMs = (S.sumMs || 0) + ms; if (ms > 2) S.over2 = (S.over2 || 0) + 1;
    }

    // Which frames should be decoded: the shown one, and a window of the performance ahead.
    function wanted() {
      const w = new Set(['plate', 'mask', key(shown)]);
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
      if (planOf(story)[0] !== shown) {
        // The first view of a clip that waited on screen: play the story that starts where it waits.
        const alt = why === 'view' && !stats.views && Object.keys(M.play).find((s) => planOf(s)[0] === shown);
        if (!alt) return false;
        story = alt;
      }
      pending = story;
      return true;
    }
    const poke = () => { stats.pokes++; if (!trigger('poke', 'poke')) stats.pokesIgnored++; };
    // Hover and focus poke only clips without live eyes ("hover": false): for those, the eyes are the
    // hover reaction, and a click, a tap, Enter or Space plays the poke.
    const hoverPokes = () => !M || M.hover !== false;
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && hoverPokes()) poke(); });
    el.addEventListener('click', poke);
    el.addEventListener('focus', () => { if (el.matches(':focus-visible') && hoverPokes()) poke(); });
    el.addEventListener('keydown', (e) => { if (ready && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); poke(); } });

    new IntersectionObserver(([en]) => {
      if (en.isIntersecting && !near) { near = true; if (!F.still()) load().catch(() => interactive(false)); }
    }, { rootMargin: '150% 0px' }).observe(el);
    new IntersectionObserver(([en]) => {
      in60 = en.intersectionRatio >= 0.6;
      onScreen = en.isIntersecting;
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
          stats.perfs.push({ story: p.story, plan: p.plan, seq: p.seq, stalls: p.stalls, maxBeyondMs: +p.maxBeyond.toFixed(1), maxAt: p.maxAt ?? null, at: Math.round(p.t0), ms: +(now - p.t0).toFixed(0), plannedMs: +(p.plan.length * STEP).toFixed(0) });
          if (stats.perfs.length > 50) stats.perfs.shift();
          if (p.maxBeyond > stats.maxBeyond) stats.maxBeyond = p.maxBeyond;
          play = null; lastEnd = now;
        } else if (bmp.has(key(p.plan[next]))) {
          if (beyond > p.maxBeyond) { p.maxBeyond = beyond; p.maxAt = p.i; }
          p.i = next; p.seq.push(next); p.shownAt = now; p.late = false;
          p.due = now - p.due < STEP ? p.due + STEP : now + STEP;   // keep to time; drop a debt longer than a frame
          shown = p.plan[next];
        } else if (!p.late) { p.late = true; p.stalls++; stats.stalls++; }   // hold this frame; never skip
      }
      const k = key(shown);
      // The first draw swaps the still for the clip: off screen, or when a performance starts.
      if (k !== drawn && bmp.has(k) && (drawn !== null || play || !onScreen)) {
        const t = performance.now(), b = M.box, plate = bmp.get('plate');
        if (drawn === null) { ctx.clearRect(0, 0, M.w, M.h); ctx.drawImage(plate, 0, 0); }   // outside the box the plate never changes
        else { ctx.clearRect(b.x, b.y, b.w, b.h); ctx.drawImage(plate, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h); }
        if (k !== 'plate') {
          ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(bmp.get('mask'), b.x, b.y);
          ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(bmp.get(k), b.x, b.y);
          ctx.globalCompositeOperation = 'source-over';
        }
        if (drawn === null) { stats.drawnFirstAt = Math.round(now); stats.firstDrawOnScreen = onScreen; }
        drawn = k;
        showCanvas(true);                      // the still stays until the first frame is drawn
        if (stats.n > 30) stats.maxDraw = Math.max(stats.maxDraw, performance.now() - t);
      }
      if (live) liveEyes(now);
      stats.shown = shown;
      const cost = performance.now() - c0;
      stats.n++; stats.sum += cost; if (cost > stats.max && stats.n > 30) stats.max = cost;
      if (cost > 2) stats.over2 = (stats.over2 || 0) + 1;
    }
    return { tick, stats, busy: () => !!(play || pending) || (ready && onScreen && armed && !stats.views && !F.still()) };
  }
})();
