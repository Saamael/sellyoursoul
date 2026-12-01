/* Kotsu Lab's sign-in door (src/mcp/door.ts, the Kotsu Lab door on mcp.kotsulab.org). The same flow as
   Sell Your Soul's /authorize, on a plain page.

   Live: the Worker checks the agent's request and writes its facts into <body data-door="{…}">: a one-use handle,
   the client's name, the host it sends you back to, and whether that host is this computer. Deciding is one request,
   POST /oauth/approve with { handle, decision }; the key goes in the Authorization header and nowhere else. The reply
   holds the address to go back to. A free key comes from POST /api/keys/demo after Cloudflare Turnstile (api.js).
   Everything that came from the agent is set as text, never as markup.

   With no data-door the page was opened by hand: it says nobody is asking. */
(() => {
  'use strict';
  const A = window.SysApi;
  const $ = (id) => document.getElementById(id);

  /* ---------- the request, as the server read it ---------- */
  let door = null;
  try { door = JSON.parse(document.body.dataset.door || 'null'); } catch { door = null; }
  const live = Boolean(door && typeof door.handle === 'string' && door.handle);
  const unread = Boolean(door && !live);

  const clean = (s, max) => String(s || '').replace(/[\p{Cc}<>]/gu, '').trim().slice(0, max);
  const client = live ? clean(door.client, 60) || 'Your agent' : 'Your agent';
  const host = live ? clean(door.host, 120) : '';
  $('req-client').textContent = live ? client : 'your agent';
  $('req-host').textContent = host || 'an address we can’t read';
  if (live && door.loopback === true) { $('loopback').hidden = false; $('loop-host').textContent = host; }
  if (live) {
    const domain = clean(door.domain, 120);
    $('req-note').textContent = domain ? `Published by ${domain}.` : 'That name is what the agent calls itself. We can’t check it.';
    $('req-note').hidden = false;
  }

  /* ---------- the key in this browser ---------- */
  let browserKey = A ? A.key.get() : null;
  let answersLeft = null;
  const answers = (n) => `${n} ${n === 1 ? 'answer' : 'answers'}`;
  const label = () => {
    $('browser-label').textContent = answersLeft === null ? 'The key saved in this browser' : `The key saved in this browser (${answers(answersLeft)} left)`;
  };

  const ask = $('ask'), minted = $('minted'), done = $('done');
  const status = $('auth-status'), banner = $('auth-banner'), paste = $('paste');
  let leaving = false;
  let mintedKey = '';

  function pick() {
    const usePaste = !browserKey || $('k-paste').checked;
    $('choice-browser').hidden = !browserKey;
    if (!browserKey) $('k-paste').checked = true;
    $('choices').hidden = !browserKey;
    $('paste-box').hidden = !usePaste;
  }
  document.querySelectorAll('input[name="k"]').forEach((r) => r.addEventListener('change', () => { pick(); if ($('k-paste').checked) paste.focus(); }));

  function err(title, body) {
    const box = document.createElement('div');
    box.className = 'error';
    const t = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = title;
    t.append(b);
    const p = document.createElement('p');
    p.textContent = body;
    box.append(t, p);
    banner.replaceChildren(box);
  }
  function busy(on) {
    for (const id of ['let-in', 'turn-away', 'get-key', 'minted-let-in', 'minted-turn-away']) $(id).disabled = on;
  }

  function show(section) {
    ask.hidden = section !== 'ask';
    minted.hidden = section !== 'minted';
    done.hidden = section !== 'done';
    document.body.dataset.state = section;
  }

  function ending(kind) {
    show('done');
    const title = $('done-title'), lede = $('done-lede'), next = $('done-next');
    const back = host ? `Sending you back to ${host}…` : 'Sending you back to your agent…';
    if (kind === 'approved') {
      title.textContent = `${client} can use Kotsu Lab now.`;
      lede.textContent = 'It pays from the credit on the key you chose.';
      next.textContent = back;
    } else if (kind === 'denied') {
      title.textContent = 'Not allowed.';
      lede.textContent = `${client} didn’t get a key, and nothing was shared.`;
      next.textContent = leaving ? back : `You can close this tab. To try again, connect from ${client}.`;
    } else if (kind === 'nobody') {
      title.textContent = 'No agent is asking right now.';
      lede.textContent = 'This page opens when an agent such as Claude, ChatGPT, Cursor or Kiro connects to https://mcp.kotsulab.org/mcp.';
      next.textContent = 'To connect an agent, start from its own settings.';
    } else if (kind === 'unread') {
      title.textContent = 'We couldn’t read this request.';
      lede.textContent = 'The agent sent a request we can’t check, so nothing was allowed and nothing was shared.';
      next.textContent = 'Go back to your agent and connect again.';
    } else {
      title.textContent = 'This request has expired.';
      lede.textContent = 'It is more than 10 minutes old, or it was already used. Nothing was shared.';
      next.textContent = `Go back to ${client} and connect again.`;
    }
    requestAnimationFrame(() => title.focus({ preventScroll: true }));
  }

  /* ---------- the one request that decides ---------- */
  const NETWORK = 'The connection dropped before the server answered. Nothing was charged or shared. Try again.';
  const OURS = 'Something went wrong on our side. Nothing was charged or shared. Try again in a moment.';
  async function send(decision, key) {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    let res;
    try {
      // Same origin with cookies: the handle works only together with the cookie this page was served with.
      res = await fetch('/oauth/approve', { method: 'POST', headers, body: JSON.stringify({ handle: door.handle, decision }), cache: 'no-store', credentials: 'same-origin' });
    } catch { return { ok: false, code: 'network', message: NETWORK }; }
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (res.ok && data && typeof data.redirect_to === 'string') return { ok: true, to: data.redirect_to };
    const e = (data && data.error) || {};
    return { ok: false, code: typeof e.code === 'string' ? e.code : 'server_error', message: typeof e.message === 'string' ? e.message : OURS };
  }
  const leave = (to) => { leaving = true; setTimeout(() => { window.location.assign(to); }, 600); };

  async function letIn(key) {
    if (!live || leaving) return;
    busy(true);
    banner.replaceChildren();
    status.textContent = 'Checking the key…';
    const r = await send('approve', key);
    busy(false);
    status.textContent = '';
    if (r.ok) { ending('approved'); return leave(r.to); }
    if (r.code === 'door_expired') return ending('expired');
    if (r.code === 'rate_limited') return err('That’s a lot of tries in one minute.', 'Nothing was charged or shared. Wait a minute, then try again.');
    if (r.code === 'wrong_key') {
      show('ask');
      if (key === browserKey) {
        if (A) A.key.clear();
        browserKey = null; answersLeft = null; pick();
        return err('The key saved in this browser no longer works.', 'Nothing was charged or shared. Paste a key you have, or get a free one.');
      }
      $('paste-box').hidden = false;
      return err('We couldn’t find that API key.', 'Nothing was charged or shared. Check it and paste it again.');
    }
    show('ask');
    err('We couldn’t allow it.', r.message);
  }

  async function turnAway() {
    if (leaving) return;
    if (!live) return ending('denied');
    busy(true);
    const r = await send('deny', null);
    busy(false);
    if (r.ok) { leaving = true; ending('denied'); return leave(r.to); }
    ending(r.code === 'door_expired' ? 'expired' : 'denied');
  }

  $('choose').addEventListener('submit', (e) => {
    e.preventDefault();
    if (leaving) return;
    const usePaste = !browserKey || $('k-paste').checked;
    if (!usePaste) return letIn(browserKey);
    const v = paste.value.trim();
    paste.value = '';
    if (!v) { status.textContent = 'Paste your API key first, or get a free one.'; paste.focus(); return; }
    if (/^ssk_/i.test(v)) return err('That’s a soul key, not an API key.', 'Nothing was charged or shared. A soul key is for a seller’s own soul. Use an API key, or get a free one.');
    return letIn(v);
  });
  $('turn-away').addEventListener('click', turnAway);
  $('minted-turn-away').addEventListener('click', turnAway);
  $('minted-let-in').addEventListener('click', () => letIn(mintedKey));

  /* ---------- a free key: Cloudflare Turnstile, then POST /api/keys/demo (api.js) ---------- */
  async function mint() {
    if (!A || leaving) return;
    busy(true);
    banner.replaceChildren();
    status.textContent = 'Checking this browser, then making your free key…';
    try {
      const reply = await A.mintFree($('ts-box'), (step) => {
        if (step === 'ask') status.textContent = 'One question first.';
        if (step === 'check') status.textContent = 'Checking this browser…';
        if (step === 'mint') status.textContent = 'Making your free key…';
      });
      mintedKey = A.key.get() || '';
      if (!mintedKey) throw new Error('no key');
      browserKey = mintedKey;
      answersLeft = Number.isInteger(reply.answers_left) ? reply.answers_left : null;
      label();
      status.textContent = '';
      show('minted');
      $('minted-key').textContent = mintedKey;
      $('minted-lede').textContent = answersLeft === null
        ? 'Save it now if you want to use it elsewhere. It is shown once.'
        : `It carries ${answers(answersLeft)}. Save it now if you want to use it elsewhere. It is shown once.`;
      requestAnimationFrame(() => $('minted-title').focus({ preventScroll: true }));
    } catch (e) {
      status.textContent = '';
      const code = e && e.code;
      const title = code === 'free_limit' || code === 'quota_full' || code === 'rate_limited' ? 'This network has had its free keys for today.' : code === 'free_keys_off' ? 'Free keys aren’t on here yet.' : 'We couldn’t make a key.';
      err(title, (e && e.message && code) ? e.message : 'Nothing was created. Paste a key from sellyoursoul.dev instead, or try again in a moment.');
    } finally {
      busy(false);
    }
  }
  $('get-key').addEventListener('click', mint);
  $('minted-copy').addEventListener('click', async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(mintedKey); ok = true; } catch { ok = false; }
    $('minted-status').textContent = ok ? 'Copied. Keep it somewhere only you can read.' : 'Copy didn’t work here. Select the key and copy it by hand.';
  });

  /* ---------- first paint ---------- */
  label();
  pick();
  if (!door) ending('nobody');
  else if (unread) ending('unread');
  else show('ask');

  // What the browser's key has left. A key the server no longer knows is dropped.
  if (live && A && browserKey) {
    A.balance().then((b) => { if (b && Number.isInteger(b.answers_left)) { answersLeft = b.answers_left; label(); } })
      .catch((e) => { if (e && e.code === 'wrong_key') { browserKey = null; answersLeft = null; pick(); } });
  }
})();
