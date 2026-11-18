/* Your soul: open the door with the soul key file, see what you've earned and say where we pay you.
   Live: the key is checked for its shape here, then sent once to GET /api/soul/earnings in the Authorization
   header. While the door is open it lives only in this page's memory, to save a payout address
   (PUT /api/soul/payout-method), to set up a US bank payout (POST /api/soul/payout-method/stripe, which opens
   Stripe's own form in a new tab, on Stripe's host and no other) or to replace the soul (PUT /api/soul, then
   publish). It is never shown back,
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
    no_payout_address: (e) => (e.bank_payouts && e.bank_payouts.open
      ? 'Tell us below where to pay you: a USDC address on Base, or a US bank account.'
      : 'Add a USDC address on Base below so we know where to pay you.'),
    address_waiting: (e) => {
      const what = e.payout_method === 'stripe_connect' ? 'Bank payouts for this soul' : 'Your new address';
      return e.address_active_from ? `${what} can be paid from ${day(e.address_active_from)}.` : `${what} ${e.payout_method === 'stripe_connect' ? 'are' : 'is'} in the 7-day wait.`;
    },
    stripe_not_ready: () => 'Stripe still needs a few details from you before it can pay your bank. Use the button below to finish.',
    no_tax_form: (e) => (e.bank_payouts && e.bank_payouts.open
      ? 'Payouts in USDC aren’t open yet. If you are in the United States, you can be paid to a bank account instead: see below.'
      : 'Before your first payout we need a tax form: a W-9 in the US, a W-8BEN elsewhere. We’ll explain how to send it once payouts open.'),
    under_review: () => 'Payouts for this soul are on hold while we review its recent answers. Your earnings are still counted, and nothing has been taken. Write to us if this goes on for more than a few days.',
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
    const byBank = e.payout_method === 'stripe_connect';
    $('e-rule').textContent = `70% of every answer is yours. Each answer’s earnings wait ${e.hold_days || 30} days, then go out monthly ${byBank ? 'to your bank account through Stripe' : 'in USDC on Base'}, from ${usd(e.minimum_micro)}.`;
    // Free answers are shown, so an owner who sees a question land does not read $0.00 as a fault.
    const free = Number.isSafeInteger(e.free_answers) ? e.free_answers : 0;
    $('e-free').hidden = free === 0;
    if (free) $('e-free').textContent = `${free.toLocaleString('en-GB')} free ${free === 1 ? 'answer' : 'answers'} so far. A free answer comes off a buyer’s free candle and earns nothing. Paid answers earn you 70%.`;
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
    renderBank(e);
  }

  /* ---------- a US bank account, through Stripe ----------
     Shown only when the server says bank payouts are open. Who the seller is and where their bank is are typed on
     Stripe's own page, in a new tab, so this page keeps the open door. We are told only "ready" or "not yet". */
  const bankFee = (b, micro) => b.fee_fixed_micro + Math.ceil((micro * b.fee_bps) / 10_000);
  function renderBank(e) {
    const b = e.bank_payouts;
    const box = $('bank-payout');
    box.hidden = !(b && b.open);
    if (box.hidden) return;
    const example = e.minimum_micro || 10_000_000;
    const pct = (b.fee_bps / 100).toLocaleString('en-GB', { maximumFractionDigits: 2 });
    $('bank-note').textContent = `For sellers in the United States. Stripe asks who you are and where to pay you; we never see those details. Stripe’s fee comes out of each payout: ${usd(b.fee_fixed_micro)} plus ${pct}%. A ${usd(example)} payout arrives as ${usd(Math.max(0, example - bankFee(b, example)))}. USDC has no fee.`;
    $('bank-setup-label').textContent = b.status === 'ready' ? 'Open Stripe' : b.status === 'pending' ? 'Finish on Stripe' : 'Set up bank payouts';
    $('bank-status').textContent = b.status === 'ready'
      ? (e.address_active_from > Date.now() ? `Stripe is ready. Bank payouts for this soul start from ${day(e.address_active_from)}.` : 'Stripe is ready to pay your bank.')
      : b.status === 'pending' ? 'Stripe still needs a few details from you.' : '';
  }
  const connectUrl = (u) => { try { const x = new URL(String(u)); return x.origin === 'https://connect.stripe.com' ? x.href : null; } catch { return null; } };
  $('bank-setup').addEventListener('click', async () => {
    const out = $('bank-status'), btn = $('bank-setup');
    if (demo) { out.textContent = 'This is the demo, so nothing was set up.'; return; }
    if (!soulKey) { out.textContent = 'Open the door with your key again first. Nothing was changed.'; return; }
    // The tab is opened inside the click, or the browser blocks it; it gets its address once Stripe answers.
    const tab = window.open('', '_blank');
    btn.disabled = true;
    out.textContent = 'Asking Stripe…';
    try {
      const r = await A.request('POST', '/api/soul/payout-method/stripe', { headers: { Authorization: `Bearer ${soulKey}` } });
      const url = connectUrl(r.onboarding_url);
      if (!url) throw new Error('We didn’t get a Stripe page we recognise. Nothing was changed.');
      if (tab) {
        try { tab.opener = null; } catch { /* fine */ }
        tab.location.replace(url);
        out.textContent = 'Stripe’s form is open in a new tab. Come back to this page when you’re done.';
      } else {
        out.replaceChildren('Your browser blocked the new tab. ', F.el('a', { class: 'link', href: url, target: '_blank', rel: 'noopener noreferrer', text: 'Open Stripe’s form' }), '.');
      }
      try { earnings = await soulGet('/api/soul/earnings'); const said = out.cloneNode(true); render(earnings); out.replaceChildren(...said.childNodes); } catch { /* the choice stands */ }
    } catch (e) {
      if (tab) tab.close();
      out.textContent = (e && e.message) || 'Nothing was changed. Try again in a moment.';
    } finally {
      btn.disabled = false;
      F.announce(out.textContent);
    }
  });
  // Back from Stripe's tab: ask once whether Stripe is ready now.
  let bankAsked = 0;
  addEventListener('focus', async () => {
    if (demo || !soulKey || !earnings || !earnings.bank_payouts || earnings.bank_payouts.status !== 'pending' || Date.now() - bankAsked < 5000) return;
    bankAsked = Date.now();
    try { earnings = await soulGet('/api/soul/earnings'); render(earnings); } catch { /* the page keeps what it had */ }
  });
  // Stripe sends its own tab back to /key?stripe=return (or refresh, when its link had expired). That tab has no key.
  const stripeBack = F.params.get('stripe');
  if (stripeBack === 'return' || stripeBack === 'refresh') {
    try { history.replaceState(null, '', location.pathname); } catch { /* fine */ }
    const note = $('stripe-back');
    note.hidden = false;
    note.textContent = stripeBack === 'return'
      ? 'You’re back from Stripe. Close this tab and return to your soul’s page, or open the door here with your key file to see where things stand.'
      : 'That Stripe link had expired. Go back to your soul’s page and press the Stripe button again for a fresh one.';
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
     A solid key in the door's own 3D space. #lock-key is the leaf's box and turns with the leaf, so the key
     rides the door when it swings. .lk is an anchor on the keyhole at the door's surface and carries the
     key's pose: in its frame y runs along the shaft into the door and z is the normal of the key's plate.
     The key is the felt art cut out seven times, a felt's thickness deep, the inner six darker (key.css),
     so its edge shows whenever it is seen at an angle; the art slides along the shaft inside boxes that end
     at the door's surface, so what has gone in is not drawn.
     A real key goes in at right angles to the door, which seen straight on is end-on: so the lock's axis is
     drawn 31 degrees off our line of sight (as if we stood a little left of the door and above it) and the
     key is seen at three quarters: its shaft foreshortened, its bow showing its face and its edge.
       fly     off the thread, turning in 3D until its shaft points into the keyhole, bit down; it comes a
               little toward us, then away along the lock's axis to just short of the hole (620 ms);
       insert  along its own axis into the door, a catch near the end, then it seats (340 ms);
       turn    a quarter turn about its own axis: the bow plate goes from upright to lying flat, a slight
               overshoot, then the click (380 ms + 110 ms);
       refuse  the turn stops a quarter of the way and springs back; it comes straight out along the axis,
               turns away and flies home.
     Its shadow is its own outline thrown onto the door, tighter and darker as the bow nears it. The paper
     tag hangs from the bow on its string, a damped pendulum driven by the bow's motion.
     Every awaited animation is time-limited (play): a tab that draws no frames never settles an
     animation's promise, so after its length plus a margin it is finished by hand, in its end pose.
     Reduced motion: none of this. The key stays on its thread; the open door shows it in the lock. */
  const lockKey = $('lock-key'), lkEl = lockKey.querySelector('.lk'), lkShade = lockKey.querySelector('.lk-shade');
  const lkTag = lockKey.querySelector('.lk-tag'), lkArt = [...lockKey.querySelectorAll('.lk-c img')];
  // In the key art (prop-soul-key, 520 x 600 px): NECK is the point on the shaft that ends at the door's
  // surface (a finger's width of shaft stays out), MID the middle of the art, BOW the middle of the bow
  // (RING its outer radius), PIVOT where the tag's string leaves the bow as the key hangs on its thread.
  const ART = { w: 520, h: 600 }, NECK = { x: 346.1, y: 368.2 }, MID = { x: 260, y: 300 }, BOW = { x: 263, y: 137 }, PIVOT = { x: 180, y: 238 };
  const SIZE = 0.34;            // the art's width as a share of the door's
  const DOWN = 21.2;            // degrees that turn the art's shaft onto the key's axis (key.css)
  const THICK = 22;             // art px of felt between the key's faces (key.css: 6 gaps of 3.667)
  const RING = 128;             // art px, the bow's outer radius
  const DEPTH = 285;            // art px the key slides in: its tip is 225 past NECK
  const REST = -32.5;           // the tag's turn at which its string hangs straight down
  const AIM = { pitch: -14, yaw: 28 };   // the lock's axis as drawn, 31 degrees off our line of sight
  const UP = -90, FLAT = -180;  // the key's roll about its axis: bit down to go in, and a quarter turned
  const LIGHT = { x: 0.22, y: 0.36 };    // the shadow moves this far across the door per px the key stands off it

  const rad = (deg) => (deg * Math.PI) / 180;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
  const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
  const bezier = (x1, y1, x2, y2) => (t) => {     // cubic-bezier() as a function of time
    let lo = 0, hi = 1, s = t;
    for (let i = 0; i < 24; i++) { s = (lo + hi) / 2; if (3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s < t) lo = s; else hi = s; }
    return 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
  };
  // A value through stops [t, value, easing into it], t from 0 to 1.
  const through = (stops) => (t) => {
    for (let i = 1; i < stops.length; i++) {
      const [t0, v0] = stops[i - 1], [t1, v1, e] = stops[i];
      if (t <= t1 || i === stops.length - 1) return mix(v0, v1, (e || smooth)(clamp01((t - t0) / (t1 - t0))));
    }
    return stops[0][1];
  };
  const Q = {                                     // turns as quaternions [x, y, z, w], the way CSS rotate3d() turns
    axis(x, y, z, deg) { const h = rad(deg) / 2, s = Math.sin(h); return [x * s, y * s, z * s, Math.cos(h)]; },
    mul([ax, ay, az, aw], [bx, by, bz, bw]) {
      return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
    },
    slerp(a, b, t) {
      let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
      if (d < 0) { b = b.map((v) => -v); d = -d; }
      if (d > 0.9995) { const r = a.map((v, i) => v + (b[i] - v) * t), n = Math.hypot(...r); return r.map((v) => v / n); }
      const th = Math.acos(d), s = Math.sin(th);
      return a.map((v, i) => (v * Math.sin((1 - t) * th) + b[i] * Math.sin(t * th)) / s);
    },
    mat([x, y, z, w]) {
      return [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
    },
  };
  const flat = (deg) => Q.axis(0, 0, 1, deg - DOWN);           // the art facing us, turned deg as it hangs
  const inLock = (roll) => [Q.axis(1, 0, 0, AIM.pitch), Q.axis(0, 1, 0, AIM.yaw), Q.axis(1, 0, 0, -90), Q.axis(0, 1, 0, roll)].reduce(Q.mul);

  // Geometry in the leaf's px. u: one art px; H: the keyhole; sc: this door against the 409 px desktop one.
  let u = 1, H = [0, 0, 0], sc = 1, keyPose = '';
  function measure() {
    const w = lockKey.offsetWidth, h = lockKey.offsetHeight, L = lockKey.getBoundingClientRect();
    u = (SIZE * w) / ART.w;
    sc = w / 409;
    H = [0.453 * w, 0.4421 * h, 0];
    lockKey.style.setProperty('--u', `${u.toFixed(4)}px`);
    return { L, kx: L.width / w || 1, ky: L.height / h || 1 };
  }
  const R21 = rad(DOWN), C21 = Math.cos(R21), S21 = Math.sin(R21);
  // An art point in the key's frame, the key slid out s art px along its shaft, z px behind its front face.
  const model = (p, s, z) => {
    const dx = p.x - NECK.x, dy = p.y - NECK.y;
    return [(dx * C21 - dy * S21) * u, (dx * S21 + dy * C21 - s) * u, z];
  };
  // A pose: T (px from the keyhole), q (turn), k (size), s (slid out, art px), air (px off the door, for the
  // shadow), hang (where the tag hangs from: 0 its knot as the key hangs on its thread, 1 the bow's lowest point).
  const place = (pose, p, z = 0, R = Q.mat(pose.q)) => {
    const m = model(p, pose.s, z);
    return [0, 1, 2].map((i) => H[i] + pose.T[i] + pose.k * (R[i][0] * m[0] + R[i][1] * m[1] + R[i][2] * m[2]));
  };
  // Where the tag's string meets the key: the lowest point of the bow's rim (softly, so it slides round
  // as the key turns), or the knot in the art while the key still hangs as it did on its thread.
  const RIM = Array.from({ length: 16 }, (_, i) => ({ x: BOW.x + RING * Math.cos((i * Math.PI) / 8), y: BOW.y + RING * Math.sin((i * Math.PI) / 8) }));
  function knot(pose) {
    const R = Q.mat(pose.q), mid = (-THICK * u) / 2, art = place(pose, PIVOT, mid, R);
    const hang = pose.hang === undefined ? 1 : pose.hang;
    if (hang <= 0) return art;
    const pts = RIM.map((p) => place(pose, p, mid, R)), low = Math.max(...pts.map((p) => p[1]));
    let wsum = 0; const at = [0, 0, 0];
    pts.forEach((p) => { const w = Math.exp((p[1] - low) / (3 * sc)); wsum += w; at.forEach((_, i) => { at[i] += p[i] * w; }); });
    return at.map((v, i) => mix(art[i], v / wsum, hang));
  }
  // The pose that puts the middle of the art at C.
  const toward = (C, q, k, s, air = 0) => {
    const c = place({ T: [0, 0, 0], q, k, s }, MID);
    return { T: [C[0] - c[0], C[1] - c[1], C[2] - c[2]], q, k, s, air };
  };
  const seated = (roll, s = 0) => ({ T: [0, 0, 0], q: inLock(roll), k: 1, s, air: 0 });
  const bezier3 = (a, b, c, d, t) => a.map((_, i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]);
  const outOfDoor = (q) => Q.mat(q).map((row) => -row[1]);    // the lock's axis, pointing out of the door

  const n5 = (v) => +v.toFixed(5);
  const matrix = (R, k, T) => `matrix3d(${[R[0][0] * k, R[1][0] * k, R[2][0] * k, 0, R[0][1] * k, R[1][1] * k, R[2][1] * k, 0,
    R[0][2] * k, R[1][2] * k, R[2][2] * k, 0, T[0], T[1], T[2], 1].map(n5).join(', ')})`;
  // Every part of the key for a pose: the key, its art slid along the shaft, its shadow, the tag.
  function parts(pose, swing) {
    const R = Q.mat(pose.q), T = pose.T, air = pose.air || 0, mid = (-THICK * u) / 2;
    const lift = Math.max(0, place(pose, BOW, mid)[2]) + air, far = smooth(lift / (260 * sc));
    // The shadow is the key thrown onto the door: x and y move with how far each point stands off it.
    const Rs = [R[0].map((v, j) => v + LIGHT.x * R[2][j]), R[1].map((v, j) => v + LIGHT.y * R[2][j]), R[2].map((v) => v * 0.05)];   // nearly flat: Chrome will not draw a matrix it cannot invert
    const Ts = [T[0] + LIGHT.x * (T[2] + air), T[1] + LIGHT.y * (T[2] + air), 0.6];
    return {
      key: matrix(R, pose.k, T),
      shade: matrix(Rs, pose.k, Ts), opacity: n5(mix(0.58, 0.16, far)), filter: `brightness(0) blur(${mix(1.2, 7, far).toFixed(2)}px)`,
      tag: `translate3d(${knot(pose).map((v) => v.toFixed(2)).join('px, ')}px) rotate(${swing.toFixed(2)}deg) scale(${pose.k.toFixed(4)})`,
      slide: `translateY(${(-pose.s * u).toFixed(2)}px) rotate(${DOWN}deg)`,
    };
  }
  // The paper tag: a damped pendulum (about 0.8 s a swing) whose knot goes where the bow takes it. Its
  // angle is the art's turn; it hangs straight at REST.
  const tag = { a: 0, v: 0 };                     // its turn (degrees) and speed (degrees a second)
  function swings(f, ms, n, settle) {
    const steps = Math.max(12, Math.round(ms / 4)), dt = ms / 1000 / steps;
    const at = []; for (let i = -1; i <= steps + 1; i++) at.push(knot(f(clamp01(i / steps))));
    const L = 176 * u, w0 = (2 * Math.PI) / 0.8, g = w0 * w0 * L, damp = 0.4 * w0, rest = rad(REST);
    let a = rad(tag.a), v = rad(tag.v);
    const seen = [];
    for (let i = 0; i <= steps; i++) {
      seen.push(a);
      const p0 = at[i], p1 = at[i + 1], p2 = at[i + 2], th = a - rest;
      const ax = (0.6 * (p2[0] - 2 * p1[0] + p0[0])) / (dt * dt), ay = (0.6 * (p2[1] - 2 * p1[1] + p0[1])) / (dt * dt);
      v += ((ax * Math.cos(th) - (g - ay) * Math.sin(th)) / L - damp * v) * dt;
      a = rest + Math.max(-0.9, Math.min(0.9, th + v * dt));
    }
    tag.a = (a * 180) / Math.PI; tag.v = (v * 180) / Math.PI;
    const out = [];
    for (let j = 0; j <= n; j++) out.push((seen[Math.round((j * steps) / n)] * 180) / Math.PI);
    if (settle !== undefined) {
      out.forEach((d, j) => { out[j] = mix(d, settle, smooth((j / n - 0.6) / 0.4)); });
      tag.a = settle; tag.v = 0;
    }
    return out;
  }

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
  // One move: f(t) is the key's pose at t from 0 to 1; every part is sampled from it, n + 1 times.
  // Resolves false if another move took over meanwhile.
  async function move(ms, n, f, settle) {
    const run = keyRun, sw = swings(f, ms, n, settle);
    const fr = { key: [], shade: [], tag: [], slide: [] };
    for (let i = 0; i <= n; i++) {
      const offset = i / n, p = parts(f(offset), sw[i]);
      fr.key.push({ offset, transform: p.key });
      fr.shade.push({ offset, transform: p.shade, opacity: p.opacity, filter: p.filter });
      fr.tag.push({ offset, transform: p.tag });
      fr.slide.push({ offset, transform: p.slide });
    }
    const go = { duration: ms, easing: 'linear' };
    await all([play(lkEl, fr.key, go), play(lkShade, fr.shade, go), play(lkTag, fr.tag, go), ...lkArt.map((el) => play(el, fr.slide, go))]);
    return run === keyRun;
  }
  function show(pose, swing) {
    const p = parts(pose, swing);
    lkEl.style.transform = p.key;
    Object.assign(lkShade.style, { transform: p.shade, opacity: p.opacity, filter: p.filter });
    lkTag.style.transform = p.tag;
    lkArt.forEach((el) => { el.style.transform = p.slide; });
  }
  // The key as it hangs on its thread: where (the middle of the art), turned how far, how big.
  function hangPose(m) {
    const r = keyImg.getBoundingClientRect(), tf = getComputedStyle(keyImg).transform;
    const mx = tf && tf !== 'none' ? new DOMMatrixReadOnly(tf) : null;
    const deg = (parseFloat(hungKey.style.rotate) || 0) + (mx ? (Math.atan2(mx.b, mx.a) * 180) / Math.PI : 0);
    const k = (keyImg.offsetWidth * (mx ? Math.hypot(mx.a, mx.b) : 1)) / m.kx / (ART.w * u);
    const C = [((r.left + r.right) / 2 - m.L.left) / m.kx, ((r.top + r.bottom) / 2 - m.L.top) / m.ky, 0];
    return { ...toward(C, flat(deg), k, DEPTH, 34), deg, hang: 0 };
  }

  function placeKey(isTurned) {
    stopKey();
    measure();
    keyPose = isTurned ? 'turned' : 'in';
    tag.a = REST; tag.v = 0;
    show(seated(isTurned ? FLAT : UP), REST);
    door.classList.add('has-key');
    hungKey.classList.add('is-away');
    keySwing.calmed = true;
  }
  function snapHome() {
    stopKey();
    keyPose = '';
    [lkEl, lkShade, lkTag, ...lkArt].forEach((el) => { el.style.transform = ''; el.style.filter = ''; el.style.opacity = ''; });
    door.classList.remove('has-key');
    hungKey.classList.remove('is-away');
    keySwing.calmed = false;
  }
  addEventListener('resize', () => { if (keyPose && !running.size) placeKey(keyPose === 'turned'); });

  async function flyToLock(instant) {
    if (F.still()) return;
    if (instant) { placeKey(false); return; }
    if (door.classList.contains('has-key')) snapHome();        // still on its way back from the last try
    stopKey();
    const m = measure(), from = hangPose(m), to = seated(UP, DEPTH);
    const C0 = place(from, MID), C3 = place(to, MID), out = outOfDoor(to.q);
    // Lifted off the thread and a little toward us, then in along the lock's axis to the keyhole.
    const C1 = [mix(C0[0], C3[0], 0.2), C0[1] - 40 * sc, 160 * sc], C2 = C3.map((v, i) => v + out[i] * 230 * sc);
    const warp = bezier(0.42, 0, 0.3, 1);
    const f = (t) => {
      const w = warp(t);
      return { ...toward(bezier3(C0, C1, C2, C3, w), Q.slerp(from.q, to.q, smooth(w / 0.7)), mix(from.k, 1, smooth(w / 0.8)), DEPTH, from.air * (1 - w)), hang: smooth(w / 0.6) };
    };
    tag.a = from.deg; tag.v = 0;
    show(f(0), from.deg);
    door.classList.add('has-key');
    hungKey.classList.add('is-away');
    keySwing.calmed = true;
    if (!(await move(620, 18, f))) return;
    // In along its own axis: it catches near the end, backs off a hair, then seats.
    const s = through([[0, DEPTH], [0.5, 62, bezier(0.5, 0, 0.8, 0.5)], [0.7, 50, bezier(0.2, 0.6, 0.4, 1)], [0.78, 56], [1, 0, bezier(0.4, 0, 0.2, 1)]]);
    if (await move(340, 16, (t) => seated(UP, s(t)))) keyPose = 'in';
  }

  async function turnKey() {
    if (F.still() || !door.classList.contains('has-key')) return;
    const roll = through([[0, UP], [0.62, FLAT - 7, bezier(0.5, 0, 0.45, 1)], [0.82, FLAT + 1.5], [1, FLAT, bezier(0.3, 0, 0.3, 1)]]);
    if (!(await move(380, 18, (t) => seated(roll(t))))) return;
    keyPose = 'turned';
    // The click: the bolt goes back, the door gives a little; the tag swings on and settles.
    door.classList.remove('is-clunk'); void door.offsetWidth; door.classList.add('is-clunk');
    setTimeout(() => door.classList.remove('is-clunk'), 340);
    move(600, 12, () => seated(FLAT));
    await wait(110);
  }

  async function refuseKey() {
    if (F.still() || !door.classList.contains('has-key')) return;
    const run = keyRun;
    // The turn is stopped a quarter of the way; it springs back.
    const stop = through([[0, UP], [0.58, UP - 25, bezier(0.5, 0, 0.9, 0.6)], [0.72, UP - 20], [0.86, UP - 23], [1, UP - 22]]);
    if (!(await move(300, 14, (t) => seated(stop(t))))) return;
    await wait(120);
    if (run !== keyRun) return;
    const back = through([[0, UP - 22], [0.5, UP + 6, bezier(0.3, 0, 0.2, 1)], [0.78, UP - 2.5], [1, UP]]);
    if (!(await move(280, 14, (t) => seated(back(t))))) return;
    goHome(run);                                               // out and home while the page says why
  }

  // Straight out along the lock's axis (a tug, then it slides free), turns away and flies back to its thread.
  async function goHome(run) {
    const m = measure();
    const s = through([[0, 0], [0.16, 16], [0.3, 11], [1, DEPTH, bezier(0.3, 0, 0.3, 1)]]);
    if (!(await move(280, 14, (t) => seated(UP, s(t))))) return;
    const from = seated(UP, DEPTH), to = hangPose(m);
    const C0 = place(from, MID), C3 = place(to, MID), out = outOfDoor(from.q);
    const C1 = C0.map((v, i) => v + out[i] * 200 * sc), C2 = [mix(C3[0], C0[0], 0.2), C3[1] - 40 * sc, 160 * sc];
    const warp = bezier(0.4, 0, 0.3, 1);
    const f = (t) => {
      const w = warp(t);
      return { ...toward(bezier3(C0, C1, C2, C3, w), Q.slerp(from.q, to.q, smooth((w - 0.15) / 0.7)), mix(1, to.k, smooth(w)), DEPTH, to.air * w), hang: 1 - smooth((w - 0.45) / 0.45) };
    };
    if (!(await move(560, 18, f, to.deg)) || run !== keyRun) return;
    snapHome();                                                // the hanging key takes over where this one ends
    keySwing.kick && keySwing.kick(40);
  }

  // The door has swung shut: the key turns back to lock it, then goes home.
  async function returnKey() {
    if (!door.classList.contains('has-key')) return;
    if (F.still()) { snapHome(); return; }
    const run = stopKey();
    measure();
    const back = through([[0, FLAT], [0.75, UP - 4, bezier(0.45, 0, 0.4, 1)], [1, UP]]);
    if (await move(340, 14, (t) => seated(back(t)))) goHome(run);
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
      ? `Its unpaid balance of ${usd(e.balance_micro)} goes too: a deleted soul’s key opens nothing, so nothing can be paid out afterwards.`
      : 'Its unpaid balance goes too.';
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
