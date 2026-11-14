/* Your soul: open the door with the soul key file.
   Demo only. The key is checked for its shape in this browser and then forgotten:
   it is never shown back, never stored, never put in a URL and never logged.
   States by URL: key.html?state=idle|dragging|checking|wrong-key|open|delete|deleted */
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
      const file = why === 'file', api = why === 'api';
      const title = file ? 'That file isn’t a soul key.' : api ? 'That’s an API key, not a soul key.' : 'That key doesn’t fit.';
      const body = file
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

  /* ---------- checking a key: format and checksum (Felt.keys, the same check on every page) ----------
     The demo has no server, so a well-formed soul key with a good checksum opens the demo soul. */
  async function tryKey(read) {
    if (state === 'checking') return;
    setState('checking');
    const fly = flyToLock();
    const [text] = await Promise.all([read().catch(() => ''), wait(900), fly]);
    const ok = F.keys.isSoulKey(text);
    if (ok) { await turnKey(); openDoor(); }
    else { await refuseKey(); setState('wrong-key', F.keys.isApiKey(text) ? 'api' : 'key'); }
  }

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
    $('open-title').focus({ preventScroll: true });
    F.announce('The door is open. The Lightkeeper, unverified. No paid answers or ratings yet, $0.00 earned. Payouts are not live yet.');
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
    if (!/\.md$/i.test(file.name) || file.size > 400_000) {
      replace.dataset.state = 'error';
      replaceStatus.textContent = 'That isn’t a soul.md file. Nothing was changed. Choose a .md file and try again.';
      replaceFile.value = '';
      return;
    }
    replace.dataset.state = 'checking';
    replaceStatus.textContent = 'Sending your new soul…';
    await wait(1200);
    replace.dataset.state = 'done';
    replaceStatus.textContent = 'Got it. The scan runs now. Your old soul keeps answering until the new one passes.';
    replaceFile.value = '';
  }
  replaceFile.addEventListener('change', () => replaceSoul(replaceFile.files[0]));

  /* ---------- delete ---------- */
  $('delete-open').addEventListener('click', () => { setState('delete'); dialog.showModal(); $('keep').focus(); });
  $('keep').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (state === 'delete') { setState('open'); $('delete-open').focus(); }
  });
  $('delete-go').addEventListener('click', () => {
    state = 'deleted';
    dialog.close();
    setState('deleted');
    $('deleted-title').focus({ preventScroll: true });
    F.announce('Your soul is deleted. The soul file and its place in soul search are gone.');
  });
  $('close-door').addEventListener('click', () => {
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
