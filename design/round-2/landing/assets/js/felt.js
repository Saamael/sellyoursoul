/* Sell Your Soul: The Felt Theatre. Shared behaviour for the app pages.
   Copied from landing.js (not imported) and generalised:
   - EyeRig + Blinker: code-drawn bead eyes on the eyeless felt renders.
   - Felt.ghost(): a felt ghost that floats, blinks, follows the cursor and can lean.
   - Felt.swing(): a damped pendulum for anything hanging on a thread.
   - Felt.lower(): a damped spring that lowers something from the fly loft.
   - One requestAnimationFrame loop for the page (Felt.loop.add), copy buttons, patch squish,
     tabs, a polite live region (Felt.announce) and a toast (Felt.toast).
   Everything respects prefers-reduced-motion: no float, no swing, no lowering. */
(() => {
  'use strict';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const TAU = Math.PI * 2;

  /* ---------- where the ghosts should look ---------- */
  const pointer = { x: innerWidth * 0.5, y: innerHeight * 0.6, t: -1e9 };
  const aim = (x, y) => { pointer.x = x; pointer.y = y; pointer.t = performance.now(); };
  addEventListener('pointermove', (e) => aim(e.clientX, e.clientY), { passive: true });
  addEventListener('pointerdown', (e) => aim(e.clientX, e.clientY), { passive: true });
  document.addEventListener('focusin', (e) => {        // keyboard users: ghosts look at what has focus
    const el = e.target;
    if (!(el instanceof Element) || !el.matches(':focus-visible')) return;
    const r = el.getBoundingClientRect();
    aim(r.left + r.width / 2, r.top + r.height / 2);
  });

  /* ---------- eyes drawn in code ---------- */
  const HOUSE_EYES = [
    { cx: 0.291, cy: 0.3235, rx: 0.0345, ry: 0.066, rot: 9 },
    { cx: 0.518, cy: 0.326, rx: 0.0525, ry: 0.067, rot: 4 },
  ];
  const parseEyes = (s) => (s || '').split('|').filter(Boolean).map((e) => {
    const [cx, cy, rx, ry, rot] = e.trim().split(/\s+/).map(Number);
    return { cx, cy, rx, ry, rot };
  });

  class EyeRig {
    constructor(canvas, eyes = HOUSE_EYES) {
      this.c = canvas; this.eyes = eyes; this.x = canvas.getContext('2d');
      this.gx = 0; this.gy = 0; this.blink = 0; this.w = 1; this.h = 1;
      this.resize();
    }
    resize() {
      const r = this.c.getBoundingClientRect();
      const dpr = Math.min(2, devicePixelRatio || 1);
      this.w = Math.max(1, Math.round(r.width * dpr)); this.h = Math.max(1, Math.round(r.height * dpr));
      this.c.width = this.w; this.c.height = this.h;
      this.cssW = r.width;
    }
    // Size the canvas from known CSS pixels, with no layout read. Use it when the art is
    // rotated or transformed, because then the bounding box is the wrong size.
    setSize(cssW, cssH) {
      const dpr = Math.min(2, devicePixelRatio || 1);
      this.w = Math.max(1, Math.round(cssW * dpr)); this.h = Math.max(1, Math.round(cssH * dpr));
      this.c.width = this.w; this.c.height = this.h;
      this.cssW = cssW;
    }
    draw() {
      const { x, w, h } = this;
      x.clearRect(0, 0, w, h);
      for (const e of this.eyes) {
        const rx = e.rx * w, ry = e.ry * h;
        const ox = this.gx * rx * 0.24, oy = this.gy * ry * 0.18;
        const b = this.blink;
        const lid = clamp((b - 0.55) / 0.45, 0, 1);
        x.save();
        x.translate(e.cx * w, e.cy * h);
        x.rotate((e.rot * Math.PI) / 180);
        x.save();
        x.globalAlpha = 1 - 0.85 * lid;
        x.translate(ox * 0.5 + rx * 0.06, oy * 0.5 + ry * 0.08);
        const sh = x.createRadialGradient(0, 0, rx * 0.5, 0, 0, rx * 1.35);
        sh.addColorStop(0, 'rgba(70,40,25,.42)'); sh.addColorStop(1, 'rgba(70,40,25,0)');
        x.scale(1, ry / rx);
        x.fillStyle = sh;
        x.beginPath(); x.arc(0, 0, rx * 1.35, 0, TAU); x.fill();
        x.restore();
        if (lid < 1) {
          x.save();
          x.globalAlpha = 1 - lid;
          x.translate(ox, oy + ry * 0.3 * b);
          x.scale(1, Math.max(0.06, 1 - b));
          const g = x.createRadialGradient(-rx * 0.25, -ry * 0.3, rx * 0.1, 0, 0, Math.max(rx, ry) * 1.02);
          g.addColorStop(0, '#3d2c2c'); g.addColorStop(0.55, '#0e080a'); g.addColorStop(0.86, '#120a0a'); g.addColorStop(1, '#4a2f1e');
          x.fillStyle = g;
          x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, TAU); x.fill();
          const hx = -rx * 0.34 - this.gx * rx * 0.1, hy = -ry * 0.48 - this.gy * ry * 0.06;
          const hg = x.createRadialGradient(hx, hy, 0, hx, hy, rx * 0.36);
          hg.addColorStop(0, 'rgba(255,250,240,.95)'); hg.addColorStop(0.6, 'rgba(255,245,230,.55)'); hg.addColorStop(1, 'rgba(255,245,230,0)');
          x.fillStyle = hg;
          x.beginPath(); x.ellipse(hx, hy, rx * 0.2, ry * 0.2, -0.5, 0, TAU); x.fill();
          x.fillStyle = 'rgba(255,190,110,.75)';
          x.beginPath(); x.ellipse(-rx * 0.42, ry * 0.62, rx * 0.09, ry * 0.05, -0.6, 0, TAU); x.fill();
          x.restore();
        }
        if (lid > 0) {
          x.globalAlpha = lid;
          x.strokeStyle = '#1a0f12'; x.lineCap = 'round'; x.lineWidth = rx * 0.3;
          x.beginPath();
          x.moveTo(-rx + ox, ry * 0.28 + oy);
          x.quadraticCurveTo(ox, ry * 0.62 + oy, rx + ox, ry * 0.28 + oy);
          x.stroke();
          x.globalAlpha = 1;
        }
        x.restore();
      }
    }
  }

  class Blinker {
    constructor(firstIn = 1800, min = 3000, span = 3000) { this.next = performance.now() + firstIn; this.start = -1; this.double = false; this.min = min; this.span = span; }
    value(now) {
      if (this.start < 0 && now >= this.next) this.start = now;
      if (this.start < 0) return 0;
      const t = now - this.start, H = 40, D = 150 + H;
      if (t >= D) {
        this.start = -1;
        if (!this.double && Math.random() < 0.18) { this.double = true; this.next = now + 120; }
        else { this.double = false; this.next = now + this.min + Math.random() * this.span; }
        return 0;
      }
      if (t < 70) return t / 70;
      if (t < 70 + H) return 1;
      return 1 - (t - 70 - H) / 80;
    }
  }

  /* ---------- the one loop ---------- */
  const hooks = new Set();
  const loop = { add: (fn) => { hooks.add(fn); return () => hooks.delete(fn); } };
  let last = performance.now();
  const t0 = last;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const calm = still();
    for (const fn of hooks) fn(now, dt, calm, (now - t0) / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const visible = new WeakMap();
  const io = new IntersectionObserver((list) => list.forEach((en) => visible.set(en.target, en.isIntersecting)), { rootMargin: '80px' });
  const watch = (el) => { visible.set(el, true); io.observe(el); };

  /* ---------- a felt ghost ----------
     markup: <figure class="felt-ghost" data-eyes="…" data-noeyes="…">
               <div class="fg-shadow"></div><div class="fg-body"><img src="(eyed)"><canvas class="fg-eyes"></canvas></div>
             </figure>
     The eyed render shows until the eyeless one has loaded; then the eyes are drawn in code. */
  function ghost(fig, opts = {}) {
    const body = fig.querySelector('.fg-body');
    const shadow = fig.querySelector('.fg-shadow');
    const img = fig.querySelector('img');
    const canvas = fig.querySelector('.fg-eyes');
    const eyes = opts.eyes || (fig.dataset.eyes ? parseEyes(fig.dataset.eyes) : HOUSE_EYES);
    const g = {
      fig, rig: canvas ? new EyeRig(canvas, eyes) : null, blink: new Blinker(opts.firstBlink || 1400 + Math.random() * 1500),
      float: opts.float !== false, lift: opts.lift ?? 0.026,
      lean: 0, leanTo: 0,            // degrees, set by the page (the soul leans in)
      gaze: null,                    // {x, y} in client px overrides the pointer (reading along)
      shake: 0,                      // seconds left of a polite head shake
      eyesClosed: false, drawn: {},
      destroy() { off(); },
    };
    const swap = () => {
      const noeyes = fig.dataset.noeyes;
      if (!noeyes || !g.rig) return;
      const eyed = img.getAttribute('src');
      const ready = () => { fig.classList.add('has-eyes'); g.rig.resize(); g.drawn = {}; };
      img.addEventListener('load', function onload() { if (img.getAttribute('src') === noeyes) { img.removeEventListener('load', onload); ready(); } });
      img.addEventListener('error', () => { img.src = eyed; fig.classList.remove('has-eyes'); }, { once: true });
      img.src = noeyes;
      if (img.complete && img.naturalWidth && img.getAttribute('src') === noeyes) ready();
    };
    swap();
    addEventListener('resize', () => { if (g.rig) { g.rig.resize(); g.drawn = {}; } });
    watch(fig);

    const off = loop.add((now, dt, calm, t) => {
      if (!visible.get(fig)) return;
      const rig = g.rig;
      const r = fig.getBoundingClientRect();
      if (rig && fig.classList.contains('has-eyes')) {
        if (Math.abs(rig.cssW - r.width) > 1) { rig.resize(); g.drawn = {}; }
        let tx = 0.05, ty = 0.15;
        if (!calm || g.gaze) {
          const ex = r.left + r.width * ((eyes[0].cx + eyes[1].cx) / 2), ey = r.top + r.height * eyes[0].cy;
          const tgt = g.gaze || pointer;
          let dx = tgt.x - ex, dy = tgt.y - ey;
          const len = Math.hypot(dx, dy) || 1, reach = clamp(len / (r.width * 1.1), 0, 1);
          tx = (dx / len) * reach; ty = (dy / len) * reach;
        }
        const k = calm ? 1 : 1 - Math.pow(g.gaze ? 0.00002 : 0.0009, dt);
        rig.gx = lerp(rig.gx, tx, k); rig.gy = lerp(rig.gy, ty, k);
        rig.blink = calm ? 0 : g.eyesClosed ? Math.min(1, rig.blink + dt * 8) : g.blink.value(now);
        const d = g.drawn;
        if (d.gx === undefined || Math.abs(d.gx - rig.gx) > 0.003 || Math.abs(d.gy - rig.gy) > 0.003 || d.b !== rig.blink) {
          rig.draw(); d.gx = rig.gx; d.gy = rig.gy; d.b = rig.blink;
        }
      }
      if (calm) { body.style.transform = ''; if (shadow) shadow.style.transform = shadow.style.opacity = ''; return; }
      g.lean = lerp(g.lean, g.leanTo, 1 - Math.pow(0.02, dt));
      const w = r.width;
      const lift = g.float ? Math.sin((t * TAU) / 4.4) * w * g.lift : 0;
      const gx = rig ? rig.gx : 0, gy = rig ? rig.gy : 0;
      let shake = 0;
      if (g.shake > 0) { g.shake = Math.max(0, g.shake - dt); shake = Math.sin(g.shake * 22) * 5 * Math.min(1, g.shake * 2.5); }
      const tilt = gx * 5 + Math.sin(t * 0.9) * 1.1 + g.lean + shake;
      body.style.transform =
        `perspective(1000px) translate3d(${(gx * w * 0.025 + g.lean * w * 0.006).toFixed(2)}px, ${lift.toFixed(2)}px, 0) ` +
        `rotateY(${(gx * 10).toFixed(2)}deg) rotateX(${(-gy * 6).toFixed(2)}deg) rotate(${tilt.toFixed(2)}deg)`;
      if (shadow && g.float) {
        const up = g.lift ? (1 - lift / (w * g.lift)) / 2 : 0.5;
        shadow.style.transform = `translateX(${(gx * w * 0.04).toFixed(2)}px) scale(${(1.04 - up * 0.2).toFixed(3)})`;
        shadow.style.opacity = (0.95 - up * 0.4).toFixed(3);
      }
    });
    return g;
  }

  /* ---------- a damped pendulum for things on threads ----------
     el rotates around its own transform-origin (set it to the top of the thread).
     opts.hit: the still hit area; while it is hovered the pendulum settles instead of shaking. */
  function swing(el, opts = {}) {
    const s = { a: 0, v: 0, k: opts.k ?? 1, phase: opts.phase ?? Math.random() * TAU, period: opts.period ?? 2.2, calmed: false };
    const w = TAU / s.period;
    if (opts.hit) {
      opts.hit.addEventListener('pointerenter', () => { s.calmed = true; });
      opts.hit.addEventListener('pointerleave', () => { s.calmed = false; });
      opts.hit.addEventListener('focusin', () => { s.calmed = true; });
      opts.hit.addEventListener('focusout', () => { s.calmed = false; });
    }
    s.kick = (dv) => { if (!still()) s.v += dv; };
    watch(el);
    s.off = loop.add((now, dt, calm, t) => {
      if (calm) { if (s.a) { s.a = s.v = 0; el.style.rotate = ''; } return; }
      if (!visible.get(el)) return;
      const idle = s.calmed ? 0 : Math.sin(t * (0.7 + s.k * 0.12) + s.phase) * 1.3 * s.k;
      const zeta = s.calmed ? 0.9 : 0.16;
      s.v += (-(s.a - idle) * w * w - 2 * zeta * w * s.v) * dt;
      s.a = clamp(s.a + s.v * dt, -16, 16);
      el.style.rotate = `${s.a.toFixed(2)}deg`;
    });
    return s;
  }

  /* ---------- lower something from the fly loft ----------
     Moves el from `from` px above to 0 with a damped spring (a sign settling on its lines).
     Calls onSettle once it is calm. Reduced motion: it is simply there. */
  function lower(el, { from = 600, period = 0.95, zeta = 0.55, onSettle } = {}) {
    if (still()) { el.style.translate = ''; onSettle && onSettle(); return () => {}; }
    let y = -from, v = 0, done = false;
    const w = TAU / period;
    el.style.translate = `0 ${y}px`;
    const off = loop.add((now, dt) => {
      const h = Math.min(dt, 1 / 60);
      v += (-w * w * y - 2 * zeta * w * v) * h;
      y += v * h;
      el.style.translate = `0 ${y.toFixed(2)}px`;
      if (!done && Math.abs(y) < 0.6 && Math.abs(v) < 8) {
        done = true; el.style.translate = ''; off(); onSettle && onSettle();
      }
    });
    return off;
  }

  /* ---------- polite live region ---------- */
  let live = document.getElementById('felt-live');
  if (!live) {
    live = document.createElement('div');
    live.id = 'felt-live'; live.className = 'sr-only';
    live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
    document.body.appendChild(live);
  }
  function announce(msg) {
    live.textContent = '';
    setTimeout(() => { live.textContent = msg; }, 60);   // re-announce the same text too
  }

  /* ---------- toast: a tag lowered on a thread ---------- */
  let toastWrap = null, toastTimer = 0;
  function toast(msg, { ok = false, ms = 3200 } = {}) {
    if (!toastWrap) {
      toastWrap = document.createElement('div');
      toastWrap.className = 'toast-wrap';
      toastWrap.innerHTML = '<p class="toast"></p>';
      document.body.appendChild(toastWrap);
    }
    const t = toastWrap.firstElementChild;
    t.textContent = msg;
    t.classList.toggle('toast-ok', ok);
    t.classList.remove('is-in');
    void t.offsetWidth;
    t.classList.add('is-in');
    announce(msg);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-in'), ms);
  }

  /* ---------- felt buttons squish for keyboard too ---------- */
  document.addEventListener('keydown', (e) => {
    const el = e.target instanceof Element ? e.target.closest('.patch') : null;
    if (el && (e.key === 'Enter' || e.key === ' ')) {
      el.classList.add('is-pressed');
      setTimeout(() => el.classList.remove('is-pressed'), 140);
    }
  });

  /* ---------- copy buttons: <button data-copy="id-of-text" data-copied="Long message"> ---------- */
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
  document.addEventListener('click', async (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-copy]') : null;
    if (!btn) return;
    const src = document.getElementById(btn.dataset.copy);
    if (!src) return;
    const label = btn.querySelector('span');
    if (!btn.dataset.label) btn.dataset.label = label.textContent;
    const ok = await copyText(src.textContent.trim());
    label.textContent = ok ? 'Copied' : 'Select and copy';
    btn.classList.toggle('is-done', ok);
    const status = document.getElementById(btn.getAttribute('aria-describedby') || '');
    const msg = ok ? (btn.dataset.copied || 'Copied.') : 'Copy did not work here. Select the text and copy it by hand.';
    if (status) status.textContent = msg; else announce(msg);
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { label.textContent = btn.dataset.label; btn.classList.remove('is-done'); if (status) status.textContent = ''; }, 2600);
  });

  /* ---------- tabs: arrow keys, Home and End ---------- */
  function tabs(list) {
    const all = [...list.querySelectorAll('[role="tab"]')];
    const select = (tab, focus) => {
      all.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const p = document.getElementById(t.getAttribute('aria-controls'));
        if (p) p.hidden = !on;
      });
      if (focus) tab.focus();
    };
    all.forEach((t) => {
      t.addEventListener('click', () => select(t, false));
      t.addEventListener('keydown', (e) => {
        const i = all.indexOf(t);
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(all[(to + all.length) % all.length], true);
      });
    });
    select(all.find((t) => t.getAttribute('aria-selected') === 'true') || all[0], false);
  }
  document.querySelectorAll('[role="tablist"]').forEach(tabs);

  /* ---------- small helpers for pages ---------- */
  const params = new URLSearchParams(location.search);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return n;
  };

  /* ---------- keys: one check for every page (01 §3.2) ----------
     ssk_ (soul key) or sak_ (API key), then 32 random + 6 checksum Crockford base32 characters.
     The checksum is the low 30 bits of CRC-32 over prefix + body, as the server's src/keys/codec.ts. Before checking: strip spaces
     and hyphens, ignore case. Demo keys are minted here at runtime; none is ever written to a file.
     Nothing here logs, stores or echoes a key. */
  const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (s) => { let c = 0xffffffff; for (let i = 0; i < s.length; i++) c = CRC[(c ^ s.charCodeAt(i)) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const sum6 = (prefix, body) => { const low = crc32(prefix + body) & 0x3fffffff; let out = ''; for (let i = 5; i >= 0; i--) out += B32[(low >>> (i * 5)) & 31]; return out; };   // as src/keys/codec.ts
  const keys = {
    normalise(raw) {
      const s = String(raw || '').replace(/[\s-]+/g, '');
      const m = /^(ssk|sak)_(.*)$/i.exec(s);
      return m ? `${m[1].toLowerCase()}_${m[2].toUpperCase()}` : s.toUpperCase();
    },
    kind(raw) {        // 'soul' | 'api' | null: format, then checksum
      const k = keys.normalise(raw);
      const m = /^(ssk|sak)_([0-9A-HJKMNP-TV-Z]{32})([0-9A-HJKMNP-TV-Z]{6})$/.exec(k);
      if (!m || sum6(`${m[1]}_`, m[2]) !== m[3]) return null;
      return m[1] === 'ssk' ? 'soul' : 'api';
    },
    isSoulKey: (raw) => keys.kind(raw) === 'soul',
    isApiKey: (raw) => keys.kind(raw) === 'api',
    mint(kind = 'api') {
      const prefix = kind === 'soul' ? 'ssk_' : 'sak_';
      const bytes = crypto.getRandomValues(new Uint8Array(20));
      let bits = 0, acc = 0, body = '';
      for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { body += B32[(acc >>> (bits - 5)) & 31]; bits -= 5; } acc &= (1 << bits) - 1; }
      return prefix + body + sum6(prefix, body);
    },
  };

  /* ---------- the API key kept in this browser (01 §3.5: one key per browser) ----------
     The key itself is minted by the server (POST /api/keys/demo, through assets/js/api.js) and kept under
     the same name api.js uses. Nothing here mints a key that the server would accept. */
  const BKEY = 'sys-api-key-v2';
  const browserKey = {
    get() { try { const k = localStorage.getItem(BKEY); return k && keys.isApiKey(k) ? k : null; } catch { return null; } },
    set(k) { if (!keys.isApiKey(k)) return; try { localStorage.setItem(BKEY, k); } catch { /* private mode: the key lasts for this visit */ } },
    credit() { return 0; },
    ensure() { return browserKey.get(); },
  };
  const usd = (micro) => `$${(Math.round(micro / 10_000) / 100).toFixed(2)}`;

  window.Felt = { EyeRig, Blinker, HOUSE_EYES, parseEyes, pointer, still, reduced, clamp, lerp, loop, ghost, swing, lower, announce, toast, copyText, tabs, params, el, keys, browserKey, usd };
})();
