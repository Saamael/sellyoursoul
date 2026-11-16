/* The key door for agents (design 8.5, src/mcp/door.ts). claude.ai, Claude Desktop and ChatGPT can't send a key,
   so their connect step opens this page at /authorize. The person picks a key and lets the agent in, or turns it away.

   Live: the Worker checks the agent's request and writes its facts into <body data-door="{…}">: a one-use handle,
   the client's name, the host it sends you back to, and whether that host is this computer. Deciding is one request,
   POST /oauth/approve with { handle, decision }; the key goes in the Authorization header and nowhere else. The reply
   holds the address to go back to. A free key comes from POST /api/keys/demo after Cloudflare Turnstile (api.js).
   Everything that came from the agent is set as text, never as markup.

   With no data-door the page was opened by hand: it says nobody is at the door.

   Review states (design only, nothing is sent): authorize.html?state=idle-browser-key|idle-no-key|minting|
   key-shown-once|wrong-key|approved|denied|expired-request|rate-limited&client=<name>&redirect=<url>.
   A real request also has a `state` in its address (OAuth's own); the review states are read only when there is no request. */
(() => {
  'use strict';
  const F = window.Felt;
  const A = window.SysApi;
  if (!F) return;
  const { el } = F;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- the request, as the server read it ---------- */
  let door = null;
  try { door = JSON.parse(document.body.dataset.door || 'null'); } catch { door = null; }
  const live = Boolean(door && typeof door.handle === 'string' && door.handle);
  const unread = Boolean(door && !live);                       // a request the server could not check

  const STATES = ['idle-browser-key', 'idle-no-key', 'minting', 'key-shown-once', 'wrong-key', 'approved', 'denied', 'expired-request', 'rate-limited'];
  const STATE = !door && STATES.includes(F.params.get('state')) ? F.params.get('state') : '';
  const fixed = Boolean(STATE);
  const nobody = !door && !fixed;                               // opened by hand

  /* ---------- who is asking, and where it sends you back ---------- */
  const clean = (s, max) => String(s || '').replace(/[\p{Cc}<>]/gu, '').trim().slice(0, max);
  let client = 'Your agent', host = '', loop = false;
  if (live) {
    client = clean(door.client, 60) || 'Your agent';
    host = clean(door.host, 120);
    loop = door.loopback === true;
  } else if (fixed) {
    client = clean(F.params.get('client') || 'Claude', 40) || 'Your agent';
    let back = null;
    try { const u = new URL(F.params.get('redirect') || 'https://claude.ai/api/mcp/auth_callback'); if (/^https?:$/.test(u.protocol)) back = u; } catch { back = null; }
    host = back ? back.host : '';
    loop = Boolean(back && /^(127\.\d+\.\d+\.\d+|localhost|\[::1\])$/i.test(back.hostname));
  }
  $('req-client').textContent = client;
  $('req-host').textContent = host || 'an address we can’t read';
  $('visitor-tag').textContent = client.length > 16 ? `${client.slice(0, 15)}…` : client;   // the tag hangs on a thread: a long name is cut
  if (loop) { $('loopback').hidden = false; $('loop-host').textContent = host; }
  if (live) {
    const domain = clean(door.domain, 120);
    $('req-note').textContent = domain ? `Published by ${domain}.` : 'That name is what the agent calls itself. We can’t check it.';
    $('req-note').hidden = false;
  }

  /* ---------- the key in this browser ---------- */
  const DEMO = 'demo';
  let browserKey = fixed ? (STATE === 'idle-no-key' || STATE === 'minting' || STATE === 'key-shown-once' ? null : DEMO) : (A ? A.key.get() : null);
  let answersLeft = fixed ? 17 : null;
  const answers = (n) => `${n} ${n === 1 ? 'answer' : 'answers'}`;
  function label() {
    $('browser-label').textContent = answersLeft === null ? 'Use the key in this browser' : `Use this key (${answers(answersLeft)} left)`;
  }
  label();

  /* ---------- art ---------- */
  const doorEl = $('door');
  const house = F.ghost($('house-ghost'), { float: true, lift: 0.02 });
  F.swing(document.querySelector('.visitor'), { k: 1.1, period: 2.3, hit: doorEl });
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));
  function swingDoor(open) {
    if (open) { doorEl.classList.add('is-open'); requestAnimationFrame(() => requestAnimationFrame(() => doorEl.classList.add('is-swung'))); }
    else doorEl.classList.remove('is-open', 'is-swung');
  }

  /* ---------- states ---------- */
  const ask = $('ask'), minted = $('minted'), done = $('done');
  const status = $('auth-status'), banner = $('auth-banner'), paste = $('paste');
  const ENDINGS = ['approved', 'denied', 'expired-request', 'nobody', 'unread'];
  let state = '';
  let leaving = false;                                           // true once the page is on its way back to the agent
  function pick() {
    const usePaste = !browserKey || $('k-paste').checked;
    $('choice-browser').hidden = !browserKey;
    if (!browserKey) $('k-paste').checked = true;
    $('choices').hidden = !browserKey;
    $('paste-box').hidden = !usePaste;
  }
  document.querySelectorAll('input[name="k"]').forEach((r) => r.addEventListener('change', () => { pick(); if ($('k-paste').checked) paste.focus(); }));

  function err(title, body) {
    banner.replaceChildren(el('div', { class: 'banner is-error on-night' },
      el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '×' }),
      el('div', { class: 'banner-body' }, el('p', { class: 'banner-title', text: title }), el('p', { text: body }))));
    F.announce(`${title} ${body}`);
  }

  function busy(on) {
    for (const id of ['let-in', 'turn-away', 'get-key', 'minted-let-in', 'minted-turn-away']) $(id).disabled = on;
  }

  function setState(s) {
    state = s;
    document.body.dataset.state = s;
    const end = ENDINGS.includes(s);
    ask.hidden = end || s === 'key-shown-once';
    minted.hidden = s !== 'key-shown-once';
    done.hidden = !end;
    doorEl.dataset.state = { approved: 'done', denied: 'error', 'expired-request': 'error', unread: 'error', 'wrong-key': 'error', minting: 'checking' }[s] || 'idle';
    swingDoor(s === 'approved');
    banner.replaceChildren();
    status.textContent = '';
    busy(s === 'minting');
    $('check-box').hidden = s !== 'minting';
    if (s === 'wrong-key') { $('paste-box').hidden = false; paste.closest('.felt-input').classList.add('is-error'); err('We couldn’t find that API key.', 'Nothing was charged or shared. Check it and paste it again.'); }
    else paste.closest('.felt-input').classList.remove('is-error');
    if (s === 'rate-limited') err('That’s a lot of tries in one minute.', 'Nothing was charged or shared. Wait a minute, then try again.');
    if (s === 'minting') { status.textContent = 'Checking this browser, then making your free key…'; $('check-box').classList.add('is-busy'); }
    else $('check-box').classList.remove('is-busy');
    if (end) ending(s);
  }

  function ending(s) {
    const title = $('done-title'), lede = $('done-lede'), next = $('done-next'), links = $('done-links');
    links.replaceChildren();
    const back = host ? `Sending you back to ${host}…` : 'Sending you back to your agent…';
    if (s === 'approved') {
      title.replaceChildren(`${client} is `, el('em', { text: 'through the door' }), '.');
      lede.textContent = 'Your agent can ask souls now, at 5¢ an answer from your credit.';
      next.textContent = fixed ? 'This is a review page, so it stays here.' : back;
      house.gaze = null;
    } else if (s === 'denied') {
      title.replaceChildren('Turned away ', el('em', { text: 'at the door' }), '.');
      lede.textContent = `${client} didn’t get a key, and nothing was shared.`;
      next.textContent = leaving ? back : `You can close this tab. Changed your mind? Go back to ${client} and connect again.`;
    } else if (s === 'nobody') {
      title.replaceChildren('Nobody is ', el('em', { text: 'at the door' }), '.');
      lede.textContent = 'This page opens when an agent such as Claude or ChatGPT asks to use your key. Nothing is asking now.';
      next.textContent = 'To connect an agent, start from its own settings.';
      links.append(el('a', { class: 'patch patch-cream patch-sm', href: 'connect.html' }, el('span', { text: 'How to connect an agent' })));
    } else if (s === 'unread') {
      title.replaceChildren('We couldn’t read ', el('em', { text: 'this request' }), '.');
      lede.textContent = 'The agent sent a request we can’t check, so the door stays shut. Nothing was shared.';
      next.textContent = 'Go back to your agent and choose Connect again.';
    } else {
      title.replaceChildren('This request has ', el('em', { text: 'faded away' }), '.');
      lede.textContent = 'It is more than 10 minutes old, or it was already used, so the door won’t open for it. Nothing was shared.';
      next.textContent = `Go back to ${client} and choose Connect again. A fresh request opens this page.`;
    }
    F.announce(`${title.textContent} ${lede.textContent}`);
    requestAnimationFrame(() => title.focus({ preventScroll: true }));
  }

  /* ---------- the one request that decides ---------- */
  const NETWORK = 'The connection dropped before the server answered. Nothing was charged or shared. Check your connection and try again.';
  const OURS = 'Something went wrong on our side. Nothing was charged or shared. Try again in a moment.';
  async function send(decision, key) {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    let res;
    try {
      // Same-origin with cookies: the handle works only together with the cookie this page was served with.
      res = await fetch('/oauth/approve', { method: 'POST', headers, body: JSON.stringify({ handle: door.handle, decision }), cache: 'no-store', credentials: 'same-origin' });
    } catch { return { ok: false, code: 'network', message: NETWORK }; }
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (res.ok && data && typeof data.redirect_to === 'string') return { ok: true, to: data.redirect_to };
    const e = (data && data.error) || {};
    return { ok: false, code: typeof e.code === 'string' ? e.code : 'server_error', message: typeof e.message === 'string' ? e.message : OURS };
  }
  /** Back to the agent, after the door has had a moment to swing. */
  function leave(to) {
    leaving = true;
    setTimeout(() => { window.location.assign(to); }, 900);
  }

  async function letIn(key) {
    if (fixed) return setState('approved');
    if (!live || leaving) return;
    busy(true);
    status.textContent = 'Opening the door…';
    const r = await send('approve', key);
    busy(false);
    if (r.ok) { leaving = true; setState('approved'); return leave(r.to); }
    if (r.code === 'door_expired') return setState('expired-request');
    if (r.code === 'rate_limited') return setState('rate-limited');
    if (r.code === 'wrong_key') {
      if (key === browserKey) {
        // The key this browser holds opens nothing any more. Forget it, so a new one can be made.
        if (A) A.key.clear();
        browserKey = null; answersLeft = null;
        setState('idle'); pick();
        return err('The key in this browser no longer opens anything.', 'Nothing was charged or shared. Paste a key you have, or get a free one.');
      }
      return setState('wrong-key');
    }
    setState('idle'); pick();
    err('We couldn’t open the door.', r.message);
  }

  async function turnAway() {
    if (fixed) return setState('denied');
    if (leaving) return;
    if (!live) return setState('denied');
    busy(true);
    const r = await send('deny', null);
    busy(false);
    if (r.ok) { leaving = true; setState('denied'); return leave(r.to); }
    // The request is gone or the server did not answer: the agent got nothing either way.
    setState(r.code === 'door_expired' ? 'expired-request' : 'denied');
  }

  /* ---------- deciding ---------- */
  $('choose').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state === 'minting' || leaving) return;
    const usePaste = !browserKey || $('k-paste').checked;
    if (!usePaste) return letIn(browserKey);
    const v = paste.value.trim();
    paste.value = '';                                   // forget it at once
    if (!v) { status.textContent = 'Paste your API key first, or get a free one.'; paste.focus(); return; }
    if (F.keys.isSoulKey(v)) { setState('wrong-key'); return err('That’s a soul key, not an API key.', 'Nothing was charged or shared. A soul key opens your own soul on Your soul. For agents, use an API key: get a free one here.'); }
    if (!F.keys.isApiKey(v)) return setState('wrong-key');
    if (fixed) { status.textContent = 'Checking your key…'; await wait(700); return setState('approved'); }
    return letIn(v);
  });
  $('turn-away').addEventListener('click', turnAway);
  $('minted-turn-away').addEventListener('click', turnAway);
  $('minted-let-in').addEventListener('click', () => letIn(mintedKey));

  /* ---------- a free key: Cloudflare Turnstile, then POST /api/keys/demo ---------- */
  let mintedKey = '';
  async function mint() {
    if (fixed || !A) return;
    setState('minting');
    try {
      const reply = await A.mintFree($('ts-box'), (step) => {
        // Where the page asks before reading this browser (api.js), the question stands alone until it is answered.
        if (step === 'ask') { status.textContent = ''; $('turnstile-text').textContent = 'One question first.'; }
        if (step === 'check') { status.textContent = 'Checking this browser…'; $('turnstile-text').textContent = 'Checking this browser…'; }
        if (step === 'mint') { $('turnstile-text').textContent = 'Browser checked.'; status.textContent = 'Making your free key…'; }
      });
      mintedKey = A.key.get() || '';
      browserKey = mintedKey || null;
      answersLeft = Number.isInteger(reply.answers_left) ? reply.answers_left : null;
      label();
      if (!mintedKey) throw new Error('no key');
      showMinted();
    } catch (e) {
      setState('idle'); pick();
      const code = e && e.code;
      const title = code === 'free_limit' || code === 'quota_full' || code === 'rate_limited' ? 'This network has had its free keys for today.' : code === 'free_keys_off' ? 'Free keys aren’t on here yet.' : 'We couldn’t make a key.';
      err(title, (e && e.message && code) ? e.message : 'Nothing was created. Try again in a moment.');
    }
  }
  function showMinted() {
    setState('key-shown-once');
    $('minted-key').textContent = mintedKey;
    $('minted-lede').textContent = answersLeft === null
      ? 'Save it now if you want to use it in other agents. We show it once.'
      : `It is worth ${answers(answersLeft)}. Save it now if you want to use it in other agents. We show it once.`;
    F.announce('Here is your new API key, shown once. Use Copy to save it.');
    requestAnimationFrame(() => $('minted-title').focus({ preventScroll: true }));
  }
  $('get-key').addEventListener('click', mint);
  $('minted-copy').addEventListener('click', async () => {
    const ok = await F.copyText(mintedKey);
    $('minted-status').textContent = ok ? 'Copied your API key. Keep it somewhere only you can read.' : 'Copy did not work here. Select the key and copy it by hand.';
  });

  /* ---------- first paint ---------- */
  pick();
  if (nobody) setState('nobody');
  else if (unread) setState('unread');
  else if (STATE === 'key-shown-once') { mintedKey = F.keys.mint('api'); showMinted(); }
  else if (live || STATE === 'idle-browser-key' || STATE === 'idle-no-key') setState('idle');
  else setState(STATE);
  if (STATE === 'wrong-key' || STATE === 'minting') { $('k-paste').checked = true; pick(); }

  // Live: what the browser's key has left, from the server. A key the server no longer knows is dropped.
  if (live && A && browserKey) {
    A.balance().then((b) => { if (b && Number.isInteger(b.answers_left)) { answersLeft = b.answers_left; label(); } })
      .catch((e) => { if (e && e.code === 'wrong_key') { browserKey = null; answersLeft = null; pick(); } });
  }
})();
