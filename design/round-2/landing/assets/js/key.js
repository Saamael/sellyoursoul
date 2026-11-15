/* Your soul: open the door with the soul key file, see what you've earned and say where we pay you.
   Live: the key is checked for its shape here, then sent once to GET /api/soul/earnings in the Authorization
   header. While the door is open it lives only in this page's memory, to save a payout address
   (PUT /api/soul/payout-method) or replace the soul (PUT /api/soul, then publish). It is never shown back,
   never stored, never put in a URL and never logged; closing the door or leaving the page forgets it.
   Demo: ?state=idle|dragging|checking|wrong-key|open|delete|deleted and ?demo=1 use demo numbers and no server. */
(() => {
  'use strict';
  const F = window.Felt, D = window.SoulsData;
  if (!F) return;
  const $ = (id) => document.getElementById(id);
  const STATES = ['idle', 'dragging', 'checking', 'wrong-key', 'open', 'delete', 'deleted'];
  const STATE = STATES.includes(F.params.get('state')) ? F.params.get('state') : '';
  const fixed = Boolean(STATE);

  const door = $('door'), keyFile = $('key-file'), paste = $('paste'), pasteForm = $('paste-form');
  const status = $('key-status'), bannerBox = $('key-banner');
  const closed = $('closed'), opened = $('opened'), deleted = $('deleted');
  const dialog = $('delete-dialog');
  const replace = $('replace'), replaceFile = $('replace-file'), replaceStatus = $('replace-status');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const A = window.SysApi;
  const demo = fixed || F.params.get('demo') === '1' || !A;
  let soulKey = null;                       // only while the door is open, only in this closure
  let earnings = null;

  /* ---------- art and motion ---------- */
  const lk = D && D.bySlug('the-lightkeeper');
  const sellerGhost = F.ghost($('seller-ghost'), { eyes: lk ? lk.eyeList : undefined, float: true, lift: 0.018 });
  const hungKey = $('hung-key'), keyImg = hungKey.querySelector('img');
  const keySwing = F.swing(hungKey, { k: 1.1, period: 2.3, hit: door });
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));
  const garland = $('garland');
  garland.querySelectorAll('li').forEach((li, i) => F.swing(li, { k: 0.7 + i * 0.15, period: 1.5 + i * 0.2 }));

  /* ---------- states ---------- */
  const DOOR = { idle: 'idle', dragging: 'dragging', checking: 'checking', 'wrong-key': 'error', open: 'done', delete: 'done', deleted: 'done' };
  const STATUS = { dragging: 'Let go to try the key.', checking: 'Checking your key…' };
  let state = 'idle';
  function setState(s, why) {
    state = s;
    document.body.dataset.state = s;
    door.dataset.state = DOOR[s];
    const isOpen = ['open', 'delete', 'deleted'].includes(s);
    if (isOpen && !door.classList.contains('has-key')) placeKey(true);   // the review states, and reduced motion
    swingDoor(isOpen);
    closed.hidden = !['idle', 'dragging', 'checking', 'wrong-key'].includes(s);
    opened.hidden = !['open', 'delete'].includes(s);
    deleted.hidden = s !== 'deleted';
    garland.hidden = !['open', 'delete'].includes(s);
    status.textContent = STATUS[s] || '';
    bannerBox.replaceChildren();
    if (s === 'wrong-key') {
      const file = why === 'file', api = why === 'api', net = why && typeof why === 'object';
      const title = net ? 'The door didn’t answer.' : file ? 'That file isn’t a soul key.' : api ? 'That’s an API key, not a soul key.' : 'That key doesn’t fit.';
      const body = net
        ? why.message
        : file
          ? 'Nothing was saved. Choose the .soulkey file the drop page gave you, then try again.'
          : api
            ? 'API keys let agents ask souls. Nothing was changed. Your soul key starts with ssk_ and came in your .soulkey file.'
            : 'It doesn’t open any soul here, and nothing was changed. Check it’s the .soulkey file the drop page gave you, then try again.';
      bannerBox.append(F.el('div', { class: 'banner is-error on-night' },
        F.el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '×' }),
        F.el('div', { class: 'banner-body' }, F.el('p', { class: 'banner-title', text: title }), F.el('p', { text: body }))));
      F.announce(`${title} ${body}`);
    }
  }

  /* ---------- the door swings on its left-hand hinges ----------
     Closed: the single closed render. Opening: the open frame + the leaf, which then swings, with the key
     still in its lock. Shut again, the key locks it and goes back to its thread.
     Reduced motion: the closed render, then the open doorway, with no swing in between. */
  let swingTimer = 0;
  function swingDoor(open) {
    clearTimeout(swingTimer);
    if (open) {
      if (door.classList.contains('is-swung')) return;
      door.classList.add('is-open');
      requestAnimationFrame(() => requestAnimationFrame(() => door.classList.add('is-swung')));
    } else if (door.classList.contains('is-open')) {
      door.classList.remove('is-swung');
      swingTimer = setTimeout(() => { door.classList.remove('is-open'); returnKey(); }, F.still() ? 0 : 1300);
    }
  }

  /* ---------- checking a key ----------
     First its format and checksum (Felt.keys, the same check on every page), so a typo never leaves this
     browser. Then the server: only a key it knows opens the door. The demo opens the demo soul. */
  const soulGet = (path) => A.request('GET', path, { headers: { Authorization: `Bearer ${soulKey}` } });
  async function tryKey(read) {
    if (state === 'checking') return;
    setState('checking');
    const fly = flyToLock();
    const [text] = await Promise.all([read().catch(() => ''), wait(900), fly]);
    if (!F.keys.isSoulKey(text)) { await refuseKey(); setState('wrong-key', F.keys.isApiKey(text) ? 'api' : 'key'); return; }
    if (demo) { earnings = DEMO; await turnKey(); openDoor(); return; }
    soulKey = text;
    try {
      earnings = await soulGet('/api/soul/earnings');
    } catch (e) {
      soulKey = null;
      await refuseKey();
      if (e && e.code === 'wrong_key') setState('wrong-key', 'key');
      else setState('wrong-key', { message: (e && e.message) || 'Nothing was changed. Try again in a moment.' });
      return;
    }
    await turnKey();
    openDoor();
  }

  /* ---------- what you've earned ---------- */
  const DEMO = {
    name: 'The Lightkeeper', slug: 'the-lightkeeper', balance_micro: 0, held_micro: 0, lifetime_micro: 0, paid_out_micro: 0,
    paid_answers: 0, free_answers: 0, payout_address: null, address_active_from: null, tax_form: null, availableMicro: 0, payableMicro: 0,
    blockers: ['payouts_off', 'nothing_available', 'no_payout_address', 'no_tax_form'], hold_days: 30, minimum_micro: 10_000_000,
  };
  const usd = (micro) => {
    const c = Math.floor((Number(micro) || 0) / 10_000);
    return `$${(c / 100).toFixed(2)}`;
  };
  const day = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const BLOCKERS = {
    payouts_off: () => 'Payouts aren’t open yet. Your earnings are counted from your first paid answer and wait for you here.',
    demo_or_test_soul: () => 'This is a demo or test soul, so it isn’t paid out.',
    nothing_available: (e) => `Nothing is ready to pay out yet. Each answer’s earnings wait ${e.hold_days} days first.`,
    below_minimum: (e) => `We pay out from ${usd(e.minimum_micro)}. Smaller amounts roll over to the next month.`,
    no_payout_address: () => 'Add a USDC address on Base below so we know where to pay you.',
    address_waiting: (e) => (e.address_active_from ? `Your new address can be paid from ${day(e.address_active_from)}.` : 'Your new address is in its 7-day wait.'),
    no_tax_form: () => 'Before your first payout we need a tax form: a W-9 in the US, a W-8BEN elsewhere. We’ll explain how to send it once payouts open.',
  };
  function render(e) {
    $('soul-name').textContent = e.name || 'Your soul';
    const slug = $('soul-slug');
    slug.replaceChildren();
    if (e.slug) slug.append(F.el('a', { class: 'link', href: `summon.html?soul=${encodeURIComponent(e.slug)}`, text: 'Ask it a question' }));
    $('e-balance').textContent = usd(e.balance_micro);
    $('e-held').textContent = usd(e.held_micro);
    $('e-available').textContent = usd(e.availableMicro);
    $('e-paid').textContent = usd(e.paid_out_micro);
    $('e-rule').textContent = `70% of every answer is yours. Each answer’s earnings wait ${e.hold_days || 30} days, then go out monthly in USDC on Base, from ${usd(e.minimum_micro)}.`;
    // Free answers are shown, so an owner who sees a question land does not read $0.00 as a fault.
    const free = Number.isSafeInteger(e.free_answers) ? e.free_answers : 0;
    $('e-free').hidden = free === 0;
    if (free) $('e-free').textContent = `${free.toLocaleString('en-GB')} free ${free === 1 ? 'answer' : 'answers'} so far. A free answer is paid from a buyer’s free $1 and earns nothing. Paid answers earn you 70%.`;
    const tags = garland.querySelectorAll('.stat-tag b');
    if (tags.length === 3) {
      tags[0].textContent = String(e.paid_answers || 0);
      tags[1].textContent = usd(e.held_micro);
      tags[2].textContent = usd(e.lifetime_micro);
    }
    $('e-blockers').replaceChildren(...(e.blockers || []).filter((b) => BLOCKERS[b]).map((b) => F.el('li', { text: BLOCKERS[b](e) })));
    const addr = $('payout-address');
    addr.value = e.payout_address || '';
    $('payout-status').textContent = e.payout_address && e.address_active_from > Date.now()
      ? `Saved. This address can be paid from ${day(e.address_active_from)}.` : '';
  }

  /* ---------- where we pay you ---------- */
  const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
  $('payout-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const out = $('payout-status'), input = $('payout-address'), btn = $('payout-save');
    const address = input.value.trim();
    if (!ADDRESS.test(address)) { out.textContent = 'That isn’t a Base address. It starts with 0x and has 40 letters and numbers after it.'; input.focus(); return; }
    if (demo) { out.textContent = 'This is the demo, so nothing was saved.'; return; }
    if (!soulKey) { out.textContent = 'Open the door with your key again first. Nothing was saved.'; return; }
    btn.disabled = true;
    out.textContent = 'Saving…';
    try {
      const r = await A.request('PUT', '/api/soul/payout-method', { body: { address }, headers: { Authorization: `Bearer ${soulKey}` } });
      const said = r.changed ? `${r.message || 'Saved.'} It can be paid from ${day(r.active_from)}.` : 'That address is already saved. Nothing changed.';
      try { earnings = await soulGet('/api/soul/earnings'); render(earnings); } catch { /* the save stands */ }
      out.textContent = said;
    } catch (e) {
      out.textContent = e && e.code === 'invalid_input'
        ? 'That address can’t take payouts. Use a wallet or exchange deposit address of your own on Base. Nothing was saved.'
        : (e && e.message) || 'Nothing was saved. Try again in a moment.';
    } finally {
      btn.disabled = false;
      F.announce(out.textContent);
    }
  });

  /* ---------- the felt key goes into the lock (JAR-AND-DOOR.md, D1) ----------
     The key leaves its thread (.hung-key) and becomes #lock-key, which lives in the leaf's own space, so
     once it is in the lock it rides the leaf when the door swings. It is drawn end-on in the felt way: the
     bow faces us and the shaft goes into the keyhole, so every turn is a rotation about the keyhole.
       fly     off the thread on an arc, turning until its bit points down at the keyhole's slot; it lines
               up just above the hole, a little nearer to us (larger), its shadow well behind it (560 ms);
       insert  slides in along the shaft (.lk-clip hides what has gone in, so only the bow stays out),
               catches for a moment near the end, then seats, its shadow closing up to it (330 ms);
       turn    a quarter turn with a slight overshoot, then the click (360 ms + 110 ms); the tag keeps hanging;
       refuse  tries to turn, is stopped a quarter of the way, springs back, comes out and flies home.
     Every awaited animation is time-limited (play): a tab that draws no frames never settles an
     animation's promise, so after its length plus a margin it is finished by hand, in its end pose.
     Reduced motion: none of this. The key stays on its thread; the open door shows it in the lock. */
  const lockKey = $('lock-key'), lkEl = lockKey.querySelector('.lk');
  const lkTag = lockKey.querySelector('.lk-tag'), lkSlides = [...lockKey.querySelectorAll('.lk-slide')];
  // In the key art (prop-soul-key, 520 x 600 px): NECK is the point on the shaft that ends up in the middle
  // of the keyhole, AXIS the shaft from bow to tip. key.css puts NECK on the keyhole and the tag's PIVOT
  // where its string leaves the bow.
  const ART = { w: 520, h: 600 }, NECK = { x: 324.4, y: 312.3 }, AXIS = { x: 0.361, y: 0.932 };
  const DOWN = 21.2;            // degrees that point the shaft straight down, its bit into the keyhole's slot
  const TURN = 90;              // a quarter turn, clockwise, opens the lock
  const DEPTH = 330;            // art px the key slides in: from its tip just short of the hole to home
  const GAP = 14;               // art px between the tip and the keyhole as the key lines up
  const NEAR = 1.07;            // lined up, the key is a little nearer to us than in the lock
  const SHADOW = {              // the key's shadow on the door: far while it is in the air, tight in the lock
    hang: 'drop-shadow(0px 12px 14px rgba(8, 3, 16, 0.5))',
    near: 'drop-shadow(5px 14px 9px rgba(8, 3, 16, 0.42))',
    in: 'drop-shadow(1px 3px 2px rgba(8, 3, 16, 0.55))',   // = .kd-lock in key.css
  };
  const rad = (deg) => (deg * Math.PI) / 180;
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const at = (x, y, deg, s) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${deg.toFixed(2)}deg) scale(${s.toFixed(4)})`;
  const slid = (d) => `translate(${((-d * AXIS.x * 100) / ART.w).toFixed(3)}%, ${((-d * AXIS.y * 100) / ART.h).toFixed(3)}%)`;
  const hangs = (deg) => `rotate(${deg.toFixed(2)}deg)`;    // the tag in the key's frame; its own swing is deg + the key's turn

  // One Web Animation, settled within its length plus a margin whatever the frame rate, and in a hidden
  // tab at once. It ends in its last frame, written to the element's style, and the animation is removed.
  let keyRun = 0;
  const running = new Set();
  function play(el, frames, timing) {
    const a = el.animate(frames, { fill: 'forwards', ...timing });
    running.add(a);
    const settle = () => {
      running.delete(a);
      if (a.playState === 'idle') return;              // cancelled by stopKey: leave the element alone
      try { a.finish(); } catch { try { a.currentTime = a.effect.getComputedTiming().endTime; } catch { /* gone */ } }
      try { a.commitStyles(); } catch { /* not rendered */ }
      a.cancel();
    };
    if (document.hidden) { settle(); return Promise.resolve(); }
    return new Promise((resolve) => {
      let timer = 0;
      const end = () => { if (!timer) return; clearTimeout(timer); timer = 0; settle(); resolve(); };
      timer = setTimeout(end, (timing.delay || 0) + timing.duration + 200);
      a.finished.then(end, end);
    });
  }
  const all = (list) => Promise.all(list);
  function stopKey() {
    running.forEach((a) => a.cancel());
    running.clear();
    return ++keyRun;
  }

  // Geometry, in the px of the leaf's space (#lock-key is the leaf's box, scaled like it on screen).
  function measure() {
    const L = lockKey.getBoundingClientRect(), f = lkEl.offsetWidth / ART.w;
    return {
      L, f, kx: L.width / lockKey.offsetWidth || 1, ky: L.height / lockKey.offsetHeight || 1,
      O: { x: lkEl.offsetLeft + NECK.x * f, y: lkEl.offsetTop + NECK.y * f },     // the keyhole
    };
  }
  // The middle of the art, turned deg, scaled s and slid out d, sits at c when .lk is translated by this.
  function place(m, c, deg, s, d) {
    const vx = (ART.w / 2 - NECK.x - d * AXIS.x) * m.f * s, vy = (ART.h / 2 - NECK.y - d * AXIS.y) * m.f * s;
    const r = rad(deg), cos = Math.cos(r), sin = Math.sin(r);
    return { x: c.x - m.O.x - (vx * cos - vy * sin), y: c.y - m.O.y - (vx * sin + vy * cos) };
  }
  function middle(m, t, deg, s, d) {
    const p = place(m, { x: 0, y: 0 }, deg, s, d);
    return { x: t.x - p.x, y: t.y - p.y };
  }
  // The key as it hangs on its thread: where, how far turned (the thread's swing and its own tilt), how big.
  function hangPose(m) {
    const r = keyImg.getBoundingClientRect(), tf = getComputedStyle(keyImg).transform;
    const mx = tf && tf !== 'none' ? new DOMMatrixReadOnly(tf) : null;
    return {
      c: { x: ((r.left + r.right) / 2 - m.L.left) / m.kx, y: ((r.top + r.bottom) / 2 - m.L.top) / m.ky },
      deg: (parseFloat(hungKey.style.rotate) || 0) + (mx ? (Math.atan2(mx.b, mx.a) * 180) / Math.PI : 0),
      s: (keyImg.offsetWidth * (mx ? Math.hypot(mx.a, mx.b) : 1)) / lkEl.offsetWidth,
    };
  }
  // Keyframes along a curve from a through ctl to b (the middle of the art), with the turn, size and
  // the tag's own swing as functions of t. The key stays slid out the whole way.
  function arc(m, a, ctl, b, deg, s, swing) {
    const key = [], tag = [], n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t, g = deg(t), k = s(t);
      const p = place(m, { x: u * u * a.x + 2 * u * t * ctl.x + t * t * b.x, y: u * u * a.y + 2 * u * t * ctl.y + t * t * b.y }, g, k, DEPTH);
      key.push({ offset: t, transform: at(p.x, p.y, g, k) });
      tag.push({ offset: t, transform: hangs(swing(t) - g) });
    }
    return { key, tag };
  }
  // A move in place: the key's turn and the tag's swing at the same offsets, each segment with its easing.
  function moves(offsets, turns, swings, easings) {
    return {
      key: offsets.map((o, i) => ({ offset: o, transform: at(0, 0, turns[i], 1), easing: easings[i] || 'linear' })),
      tag: offsets.map((o, i) => ({ offset: o, transform: hangs(swings[i] - turns[i]), easing: easings[i] || 'linear' })),
    };
  }

  function placeKey(turned) {
    stopKey();
    const deg = DOWN + (turned ? TURN : 0);
    lkEl.style.transform = at(0, 0, deg, 1);
    lkTag.style.transform = hangs(-deg);
    lkSlides.forEach((el) => { el.style.transform = ''; });
    lockKey.style.filter = '';
    door.classList.add('has-key');
    hungKey.classList.add('is-away');
    keySwing.calmed = true;
  }
  function snapHome() {
    stopKey();
    [lkEl, lkTag, lockKey, ...lkSlides].forEach((el) => { el.style.transform = ''; el.style.filter = ''; });
    door.classList.remove('has-key');
    hungKey.classList.remove('is-away');
    keySwing.calmed = false;
  }

  async function flyToLock(instant) {
    if (F.still()) return;
    if (instant) { placeKey(false); return; }
    if (door.classList.contains('has-key')) snapHome();        // still on its way back from the last try
    const run = stopKey(), m = measure(), h = hangPose(m);
    const lineUp = { x: 0, y: -GAP * m.f };
    const b = middle(m, lineUp, DOWN, NEAR, DEPTH);
    const ctl = { x: mix(b.x, h.c.x, 0.4), y: Math.min(h.c.y, b.y) - Math.hypot(b.x - h.c.x, b.y - h.c.y) * 0.12 };
    const f = arc(m, h.c, ctl, b,
      (t) => (t < 0.72 ? mix(h.deg, DOWN, ease(t / 0.72)) : DOWN + 3.2 * Math.sin((Math.PI * (t - 0.72)) / 0.28)),   // aims, a touch past, back
      (t) => mix(h.s, NEAR, ease(t)) + 0.07 * Math.sin(Math.PI * t),
      (t) => h.deg * (1 - t) + (t < 0.55 ? -11 * Math.sin((Math.PI * t) / 0.55) : 7 * Math.sin((Math.PI * (t - 0.55)) / 0.45)));
    lkEl.style.transform = f.key[0].transform;
    lkTag.style.transform = f.tag[0].transform;
    lkSlides.forEach((el) => { el.style.transform = slid(DEPTH); });
    lockKey.style.filter = SHADOW.hang;
    door.classList.add('has-key');
    hungKey.classList.add('is-away');
    keySwing.calmed = true;
    const fly = { duration: 560, easing: 'cubic-bezier(.42, 0, .22, 1)' };     // eases in to the keyhole
    await all([play(lkEl, f.key, fly), play(lkTag, f.tag, fly), play(lockKey, [{ filter: SHADOW.hang }, { filter: SHADOW.near }], fly)]);
    if (run !== keyRun) return;
    // In: along the shaft, a catch near the end (it backs off a hair), then it seats.
    const O = [0, 0.5, 0.74, 0.84, 1], D = [DEPTH, 64, 46, 50, 0], S = [NEAR, 1.012, 1.004, 1.006, 1], W = [0, -3, -1, 2, 0];
    const E = ['cubic-bezier(.5, 0, .8, .5)', 'cubic-bezier(.2, .6, .4, 1)', 'ease-in-out', 'cubic-bezier(.4, 0, .2, 1)'];
    const go = { duration: 330 };
    await all([
      play(lkEl, O.map((o, i) => ({ offset: o, transform: at(0, i ? 0 : lineUp.y, DOWN, S[i]), easing: E[i] || 'linear' })), go),
      ...lkSlides.map((el) => play(el, O.map((o, i) => ({ offset: o, transform: slid(D[i]), easing: E[i] || 'linear' })), go)),
      play(lkTag, O.map((o, i) => ({ offset: o, transform: hangs(W[i] - DOWN), easing: E[i] || 'linear' })), go),
      play(lockKey, [{ filter: SHADOW.near }, { filter: SHADOW.in, offset: 0.6 }, { filter: SHADOW.in }], go),
    ]);
    if (run === keyRun) lockKey.style.filter = '';             // back to key.css, which dims it as the leaf swings
  }

  async function turnKey() {
    if (F.still() || !door.classList.contains('has-key')) return;
    const run = keyRun, end = DOWN + TURN;
    const t = moves([0, 0.6, 0.8, 0.9, 1], [0, TURN + 7, TURN - 1.6, TURN + 0.5, TURN].map((g) => DOWN + g), [0, 15, -9, -6, -5],
      ['cubic-bezier(.5, 0, .45, 1)', 'cubic-bezier(.4, 0, .6, 1)', 'ease-in-out', 'ease-out']);
    const go = { duration: 360 };
    await all([play(lkEl, t.key, go), play(lkTag, t.tag, go)]);
    if (run !== keyRun) return;
    // The click: the bolt goes back, the door gives a little; the tag swings on and settles.
    door.classList.remove('is-clunk'); void door.offsetWidth; door.classList.add('is-clunk');
    setTimeout(() => door.classList.remove('is-clunk'), 340);
    play(lkTag, [{ transform: hangs(-5 - end) }, { transform: hangs(2.5 - end), offset: 0.45 }, { transform: hangs(-end) }], { duration: 480, easing: 'ease-in-out' });
    await wait(110);
  }

  async function refuseKey() {
    if (F.still() || !door.classList.contains('has-key')) return;
    const run = keyRun;
    // It tries to turn and is stopped a quarter of the way; it springs back.
    const stop = moves([0, 0.58, 0.72, 0.86, 1], [0, 25, 20, 23, 22].map((g) => DOWN + g), [0, 6, -4, -2, -1],
      ['cubic-bezier(.5, 0, .9, .6)', 'ease-out', 'ease-in-out', 'ease-out']);
    await all([play(lkEl, stop.key, { duration: 300 }), play(lkTag, stop.tag, { duration: 300 })]);
    if (run !== keyRun) return;
    await wait(120);
    if (run !== keyRun) return;
    const back = moves([0, 0.5, 0.78, 1], [22, -6, 2.5, 0].map((g) => DOWN + g), [-1, 9, -4, 0], ['cubic-bezier(.3, 0, .2, 1)', 'ease-in-out', 'ease-out']);
    await all([play(lkEl, back.key, { duration: 280 }), play(lkTag, back.tag, { duration: 280 })]);
    if (run !== keyRun) return;
    goHome(run);                                               // out and home while the page says why
  }

  // Out of the lock (a tug, then it slides free) and back on its thread.
  async function goHome(run) {
    const m = measure(), lineUp = { x: 0, y: -GAP * m.f };
    const O = [0, 0.16, 0.3, 1], D = [0, 16, 11, DEPTH], E = ['ease-out', 'ease-in-out', 'cubic-bezier(.3, 0, .3, 1)'];
    const out = { duration: 280 };
    await all([
      play(lkEl, O.map((o, i) => ({ offset: o, transform: at(0, i === 3 ? lineUp.y : 0, DOWN, i === 3 ? NEAR : 1), easing: E[i] || 'linear' })), out),
      ...lkSlides.map((el) => play(el, O.map((o, i) => ({ offset: o, transform: slid(D[i]), easing: E[i] || 'linear' })), out)),
      play(lkTag, [{ transform: hangs(-DOWN) }, { transform: hangs(4 - DOWN), offset: 0.5 }, { transform: hangs(-DOWN) }], out),
      play(lockKey, [{ filter: SHADOW.in }, { filter: SHADOW.near }], out),
    ]);
    if (run !== keyRun) return;
    const h = hangPose(m), a = middle(m, lineUp, DOWN, NEAR, DEPTH);
    const ctl = { x: mix(a.x, h.c.x, 0.6), y: Math.min(a.y, h.c.y) - Math.hypot(a.x - h.c.x, a.y - h.c.y) * 0.12 };
    const f = arc(m, a, ctl, h.c,
      (t) => mix(DOWN, h.deg, ease(Math.min(1, t / 0.8))),
      (t) => mix(NEAR, h.s, ease(t)) + 0.06 * Math.sin(Math.PI * t),
      (t) => h.deg * t + (t < 0.5 ? 9 * Math.sin((Math.PI * t) / 0.5) : -5 * Math.sin((Math.PI * (t - 0.5)) / 0.5)));
    const fly = { duration: 520, easing: 'cubic-bezier(.4, 0, .3, 1)' };
    await all([play(lkEl, f.key, fly), play(lkTag, f.tag, fly), play(lockKey, [{ filter: SHADOW.near }, { filter: SHADOW.hang }], fly)]);
    if (run !== keyRun) return;
    snapHome();                                                // the hanging key takes over where this one ends
    keySwing.kick && keySwing.kick(40);
  }

  // The door has swung shut: the key turns back to lock it, then goes home.
  async function returnKey() {
    if (!door.classList.contains('has-key')) return;
    if (F.still()) { snapHome(); return; }
    const run = stopKey(), from = DOWN + TURN;
    const t = moves([0, 0.75, 1], [from, DOWN - 4, DOWN], [0, -8, 0], ['ease-in-out', 'ease-out']);
    await all([play(lkEl, t.key, { duration: 340 }), play(lkTag, t.tag, { duration: 340 })]);
    if (run === keyRun) goHome(run);
  }
  // A .soulkey file: only its `soul_key:` line is read (01 §3.2). Comments and other lines are ignored.
  const fromFile = (txt) => { const m = /^\s*soul_key:\s*(\S+)\s*$/m.exec(txt); return m ? m[1] : ''; };
  function tryFile(file) {
    if (!file) return;
    if (!/\.soulkey$/i.test(file.name) || file.size > 4096) { setState('wrong-key', 'file'); keyFile.value = ''; return; }
    tryKey(async () => fromFile(await file.text())).finally(() => { keyFile.value = ''; });
  }
  keyFile.addEventListener('change', () => tryFile(keyFile.files[0]));
  pasteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = paste.value;
    paste.value = '';                       // forget it at once
    if (!v.trim()) { status.textContent = 'Paste your key first, or choose the key file.'; paste.focus(); return; }
    tryKey(async () => v);
  });
  door.addEventListener('click', () => { if (!closed.hidden && state !== 'checking') keyFile.click(); });

  function openDoor() {
    setState('open');
    // The soul's ghost leans out to say hello as the light reaches it, then settles.
    if (!F.still()) { setTimeout(() => { sellerGhost.leanTo = -12; }, 900); setTimeout(() => { sellerGhost.leanTo = 0; }, 1900); }
    render(earnings || DEMO);
    $('open-title').focus({ preventScroll: true });
    const e = earnings || DEMO;
    F.announce(`The door is open. ${e.name || 'Your soul'}: ${e.paid_answers || 0} paid answers, ${usd(e.lifetime_micro)} earned so far, ${usd(e.availableMicro)} ready to pay out.`);
  }

  /* ---------- drag and drop anywhere on the page ---------- */
  let depth = 0;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    depth++;
    if (!closed.hidden && state !== 'checking') setState('dragging');
    else if (!opened.hidden) { replace.dataset.state = 'dragging'; replaceStatus.textContent = 'Let go to replace your soul.'; }
  });
  addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth) return;
    if (state === 'dragging') setState('idle');
    if (replace.dataset.state === 'dragging') { replace.dataset.state = 'idle'; replaceStatus.textContent = ''; }
  });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    const file = e.dataTransfer.files[0];
    if (!closed.hidden) tryFile(file);
    else if (!opened.hidden) replaceSoul(file);
  });

  /* ---------- replace ---------- */
  async function replaceSoul(file) {
    if (!file) return;
    if (!/\.md$/i.test(file.name) || file.size > 750_000) {
      replace.dataset.state = 'error';
      replaceStatus.textContent = 'That isn’t a soul.md file. Nothing was changed. Choose a .md file and try again.';
      replaceFile.value = '';
      return;
    }
    replace.dataset.state = 'checking';
    replaceStatus.textContent = 'Sending your new soul through the scan…';
    replaceFile.value = '';
    const fail = (msg) => { replace.dataset.state = 'error'; replaceStatus.textContent = msg; F.announce(msg); };
    if (demo) {
      await wait(1200);
      replace.dataset.state = 'done';
      replaceStatus.textContent = 'This is the demo, so nothing was sent. Live, your old soul keeps answering until the new one passes.';
      return;
    }
    if (!soulKey) return fail('Open the door with your key again first. Nothing was changed.');
    const key = soulKey;
    let res;
    try {
      res = await fetch('/api/soul', { method: 'PUT', body: file, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'text/markdown; charset=utf-8', Accept: 'application/x-ndjson' }, cache: 'no-store', credentials: 'omit' });
    } catch { return fail('The connection dropped before the scan was done. Nothing was changed. Try again.'); }
    if (!(res.headers.get('content-type') || '').includes('ndjson')) {
      let body = null;
      try { body = await res.json(); } catch { /* not JSON */ }
      const e = (body && body.error) || {};
      return fail(e.message || 'The scan could not finish. Nothing was changed. Try again in a minute.');
    }
    // The scan streams one JSON line per stage; only its last word matters here.
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = '', last = null;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (value) buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          try { const ev = JSON.parse(line); if (ev.type === 'done' || ev.type === 'error') last = ev; } catch { /* skip */ }
        }
        if (done) break;
      }
    } catch { return fail('The connection dropped before the scan was done. Nothing was changed. Try again.'); }
    if (!last) return fail('The scan could not finish. Nothing was changed. Try again in a minute.');
    if (last.type === 'error') return fail((last.error && last.error.message) || 'The scan stopped. Nothing was changed.');
    replaceStatus.textContent = 'It passed the scan. Making it live…';
    try {
      await A.request('POST', `/api/soul/versions/${encodeURIComponent(last.version)}/publish`, { headers: { Authorization: `Bearer ${key}` } });
    } catch (e) {
      return fail(`It passed the scan and is saved as a draft, but it isn’t live yet: ${(e && e.message) || 'try again in a moment.'}`);
    }
    replace.dataset.state = 'done';
    replaceStatus.textContent = 'Done. Your new soul is live, and your answers and earnings stay.';
    F.announce(replaceStatus.textContent);
  }
  replaceFile.addEventListener('change', () => replaceSoul(replaceFile.files[0]));

  /* ---------- delete ---------- */
  // DELETE /api/soul with the soul key (design 5.6). The demo states call nothing.
  const deleteStatus = $('delete-status');
  $('delete-open').addEventListener('click', () => {
    if (!demo && !soulKey) return;
    const e = earnings || {};
    $('dlg-name').textContent = e.name || 'your soul';
    // The key goes with the soul, so an unpaid balance can no longer be claimed. The owner reads the amount first.
    $('dlg-balance').textContent = (e.balance_micro || 0) > 0
      ? `Its balance of ${usd(e.balance_micro)} goes too: payouts are not live yet, and a deleted soul’s key opens nothing.`
      : 'Its balance goes too, because payouts are not live yet.';
    deleteStatus.textContent = '';
    setState('delete'); dialog.showModal(); $('keep').focus();
  });
  $('keep').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (state === 'delete') { setState('open'); $('delete-open').focus(); }
  });
  $('delete-go').addEventListener('click', async () => {
    const done = () => {
      state = 'deleted';
      dialog.close();
      setState('deleted');
      soulKey = null;
      earnings = null;
      $('deleted-title').focus({ preventScroll: true });
      F.announce('Your soul is deleted. The soul file and its place in soul search are gone.');
    };
    if (demo) return done();
    if (!soulKey) return;
    const go = $('delete-go'), keep = $('keep');
    go.disabled = true; keep.disabled = true;
    deleteStatus.textContent = 'Deleting your soul…';
    try {
      await A.request('DELETE', '/api/soul', { headers: { Authorization: `Bearer ${soulKey}` } });
      done();
    } catch (e) {
      // A dropped connection may have reached the server, so the copy does not promise the soul is still there.
      deleteStatus.textContent = e && e.code === 'network'
        ? 'The connection dropped, so we can’t tell whether your soul was deleted. Close the door and open it again with your key to check.'
        : e && e.code === 'wrong_key'
          ? 'This key no longer opens a soul, so there is nothing left to delete. Close the door.'
          : 'We couldn’t delete it just now. Your soul is still here. Try again in a moment.';
      F.announce(deleteStatus.textContent);
    } finally { go.disabled = false; keep.disabled = false; }
  });
  $('close-door').addEventListener('click', () => {
    soulKey = null;
    earnings = null;
    $('payout-address').value = '';
    $('payout-status').textContent = '';
    setState('idle');
    F.announce('The door is closed.');
    keyFile.focus();
  });

  /* ---------- the claim link: key.html#<soul key> ----------
     Browsers never send the part after '#'. Read it once, clear it from the address bar, then check it. */
  const readHash = () => {
    if (location.hash.length < 2) return '';
    let v = '';
    try { v = decodeURIComponent(location.hash.slice(1)); } catch { v = ''; }
    history.replaceState(null, '', location.pathname + location.search);
    return v;
  };
  const claimed = readHash();
  addEventListener('hashchange', () => { const v = readHash(); if (v && !closed.hidden) tryKey(async () => v); });

  /* ---------- fixed states for review ---------- */
  if (claimed && !fixed) { setState('idle'); tryKey(async () => claimed); }
  else if (fixed) {
    setState(STATE === 'delete' ? 'open' : STATE, 'key');
    if (STATE === 'delete') { setState('delete'); dialog.showModal(); }
    if (STATE === 'checking') flyToLock(true);       // the frozen frame: the key in the lock
  } else {
    setState('idle');
    // ?demo=1: open the door by itself with a key minted here at runtime (the film for the demo video).
    if (F.params.get('demo') === '1') setTimeout(() => tryKey(async () => F.keys.mint('soul')), 1200);
  }
})();
