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
    if (['idle', 'dragging', 'wrong-key'].includes(s) && hungKey.classList.contains('is-flying')) homeKey();
    swingDoor(['open', 'delete', 'deleted'].includes(s));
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
     Closed: the single closed render. Opening: the open frame + the leaf, which then swings.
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
      swingTimer = setTimeout(() => door.classList.remove('is-open'), F.still() ? 0 : 1300);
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

  /* ---------- the felt key flies into the keyhole (JAR-AND-DOOR.md, D1) ----------
     The key leaves its thread, flies to the lock and jiggles while the key is checked. A good key
     turns a quarter turn and the lock clunks; a wrong one rattles and springs back to its thread.
     Reduced motion: none of this; the door simply opens, or the error shows. */
  const HOLE = { x: 0.462, y: 0.478 };          // the keyhole in prop-soul-door, as a share of the door box
  const TIP = { x: 0.9, y: 0.83 };               // the blade's tip in prop-soul-key
  let jiggle = null;
  function lockPose() {
    keyImg.getAnimations().forEach((a) => a.cancel());
    keyImg.style.transformOrigin = `${TIP.x * 100}% ${TIP.y * 100}%`;
    const k = keyImg.getBoundingClientRect(), d = door.getBoundingClientRect();
    const dx = d.left + d.width * HOLE.x - (k.left + k.width * TIP.x), dy = d.top + d.height * HOLE.y - (k.top + k.height * TIP.y);
    const s = Math.min(0.62, (d.width * 0.2) / k.width);
    return { dx, dy, s, at: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(3)})` };
  }
  async function flyToLock(instant) {
    if (F.still()) return;
    keySwing.calmed = true;
    hungKey.classList.add('is-flying');
    const p = lockPose();
    if (instant) { keyImg.animate([{ transform: p.at }], { duration: 1, fill: 'forwards' }); return; }
    await keyImg.animate([
      { transform: 'none' },
      { transform: `translate(${(p.dx * 0.5).toFixed(1)}px, ${(p.dy * 0.5 - 70).toFixed(1)}px) scale(${((1 + p.s) / 2).toFixed(3)}) rotate(-14deg)`, offset: 0.55 },
      { transform: `${p.at} scale(1.12)`, offset: 0.85 },
      { transform: p.at },
    ], { duration: 620, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' }).finished.catch(() => {});
    jiggle = keyImg.animate([{ transform: p.at }, { transform: `${p.at} rotate(-5deg)` }, { transform: `${p.at} rotate(4deg)` }, { transform: p.at }],
      { duration: 420, iterations: Infinity, composite: 'replace' });
  }
  async function turnKey() {
    if (F.still()) return;
    const p = lockPose();
    jiggle = null;
    await keyImg.animate([{ transform: p.at }, { transform: `${p.at} scale(.94) rotate(90deg)` }], { duration: 340, easing: 'cubic-bezier(.5,0,.4,1.4)', fill: 'forwards' }).finished.catch(() => {});
    door.classList.remove('is-clunk'); void door.offsetWidth; door.classList.add('is-clunk');
    setTimeout(() => door.classList.remove('is-clunk'), 340);
    await wait(260);
  }
  async function refuseKey() {
    if (F.still()) return;
    const p = lockPose();
    jiggle = null;
    await keyImg.animate([{ transform: p.at }, { transform: `${p.at} rotate(-24deg)`, offset: 0.25 }, { transform: `${p.at} rotate(8deg)`, offset: 0.5 }, { transform: `${p.at} rotate(-14deg)`, offset: 0.75 }, { transform: p.at }],
      { duration: 480, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
    await keyImg.animate([{ transform: p.at }, { transform: 'translate(0, -16px) scale(1.04) rotate(8deg)', offset: 0.7 }, { transform: 'none' }],
      { duration: 520, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'forwards' }).finished.catch(() => {});
    homeKey();
    keySwing.kick && keySwing.kick(60);
  }
  function homeKey() {
    keyImg.getAnimations().forEach((a) => a.cancel());
    hungKey.classList.remove('is-flying');
    keySwing.calmed = false;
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
