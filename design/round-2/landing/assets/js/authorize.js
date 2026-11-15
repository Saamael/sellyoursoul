/* The key door for agents (02 §3.3). claude.ai, Claude Desktop and ChatGPT can't send a key,
   so their connect step opens this page. The person picks a key and lets the agent in, or turns it away.
   Demo only: nothing is sent and no redirect happens. Keys are checked with Felt.keys and never echoed,
   except the one new key, shown once in the reply that creates it.
   URL: authorize.html?state=idle-browser-key|idle-no-key|minting|key-shown-once|wrong-key|approved|denied|expired-request|rate-limited
        &client=<name>&redirect=<url>   (both untrusted: shown as text, host only) */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const { el } = F;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const STATES = ['idle-browser-key', 'idle-no-key', 'minting', 'key-shown-once', 'wrong-key', 'approved', 'denied', 'expired-request', 'rate-limited'];
  const STATE = STATES.includes(F.params.get('state')) ? F.params.get('state') : '';
  const fixed = Boolean(STATE);

  /* ---------- who is asking, and where it sends you back ---------- */
  const client = (F.params.get('client') || 'Claude').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) || 'Your agent';
  let back = null;
  try { const u = new URL(F.params.get('redirect') || 'https://claude.ai/api/mcp/auth_callback'); if (/^https?:$/.test(u.protocol)) back = u; } catch { back = null; }
  const host = back ? back.host : '';
  const loop = back && /^(127\.\d+\.\d+\.\d+|localhost|\[::1\])$/i.test(back.hostname);
  $('req-client').textContent = client;
  $('req-host').textContent = host || 'an address we can’t read';
  $('visitor-tag').textContent = client;
  if (loop) { $('loopback').hidden = false; $('loop-host').textContent = host; }

  /* ---------- the key in this browser ---------- */
  let browserKey = fixed ? (STATE === 'idle-no-key' || STATE === 'minting' || STATE === 'key-shown-once' ? null : 'demo') : F.browserKey.get();
  const credit = fixed ? 850_000 : F.browserKey.credit();
  const q = (m) => Math.floor(m / 50_000);
  $('browser-label').textContent = `Use this key (${F.usd(credit)} left)`;

  /* ---------- art ---------- */
  const door = $('door');
  const house = F.ghost($('house-ghost'), { float: true, lift: 0.02 });
  F.swing(document.querySelector('.visitor'), { k: 1.1, period: 2.3, hit: door });
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));
  function swingDoor(open) {
    if (open) { door.classList.add('is-open'); requestAnimationFrame(() => requestAnimationFrame(() => door.classList.add('is-swung'))); }
    else door.classList.remove('is-open', 'is-swung');
  }

  /* ---------- states ---------- */
  const ask = $('ask'), minted = $('minted'), done = $('done');
  const status = $('auth-status'), banner = $('auth-banner'), paste = $('paste');
  let state = '';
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

  function setState(s) {
    state = s;
    document.body.dataset.state = s;
    const end = ['approved', 'denied', 'expired-request'].includes(s);
    ask.hidden = end || s === 'key-shown-once';
    minted.hidden = s !== 'key-shown-once';
    done.hidden = !end;
    door.dataset.state = { approved: 'done', denied: 'error', 'expired-request': 'error', 'wrong-key': 'error', minting: 'checking' }[s] || 'idle';
    swingDoor(s === 'approved');
    banner.replaceChildren();
    status.textContent = '';
    $('let-in').disabled = s === 'minting';
    $('get-key').disabled = s === 'minting';
    $('check-box').hidden = s !== 'minting';
    if (s === 'wrong-key') { $('paste-box').hidden = false; paste.closest('.felt-input').classList.add('is-error'); err('We couldn’t find that API key.', 'Nothing was charged. Check it and paste it again.'); }
    else paste.closest('.felt-input').classList.remove('is-error');
    if (s === 'rate-limited') err('That’s a lot of tries in one minute.', 'Nothing was charged. Wait a minute, then try again.');
    if (s === 'minting') { status.textContent = 'Checking this browser, then making your free key…'; $('check-box').classList.add('is-busy'); }
    if (end) ending(s);
  }

  function ending(s) {
    const title = $('done-title'), lede = $('done-lede'), next = $('done-next'), links = $('done-links');
    links.replaceChildren();
    if (s === 'approved') {
      title.replaceChildren(`${client} is `, el('em', { text: 'through the door' }), '.');
      lede.textContent = 'Your agent can ask now. You can close this tab.';
      next.textContent = `It uses ${F.usd(credit)} of free credit: ${q(credit)} questions. The real door sends you back to ${host} now; this prototype stays here.`;
      links.append(el('a', { class: 'patch patch-cream patch-sm', href: 'connect.html' }, el('span', { text: 'Connect another agent' })));
      house.gaze = null;
    } else if (s === 'denied') {
      title.replaceChildren('Turned away ', el('em', { text: 'at the door' }), '.');
      lede.textContent = `${client} didn’t get a key, and nothing was shared. You can close this tab.`;
      next.textContent = `Changed your mind? Go back to ${client} and connect again.`;
    } else {
      title.replaceChildren('This request has ', el('em', { text: 'faded away' }), '.');
      lede.textContent = `It is more than 10 minutes old, so the door won’t open for it. Nothing was shared.`;
      next.textContent = `Go back to ${client} and choose Connect again. A fresh request opens this page.`;
    }
    F.announce(`${title.textContent} ${lede.textContent}`);
    requestAnimationFrame(() => title.focus({ preventScroll: true }));
  }

  /* ---------- deciding ---------- */
  $('choose').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state === 'minting') return;
    const usePaste = !browserKey || $('k-paste').checked;
    if (usePaste) {
      const v = paste.value;
      paste.value = '';                                   // forget it at once
      if (!v.trim()) { status.textContent = 'Paste your API key first, or get a free one.'; paste.focus(); return; }
      status.textContent = 'Checking your key…';
      await wait(700);
      if (F.keys.isApiKey(v)) return setState('approved');
      if (F.keys.isSoulKey(v)) { setState('wrong-key'); return err('That’s a soul key, not an API key.', 'Nothing was charged or shared. A soul key opens your own soul on Your soul. For agents, use an API key: get a free one here.'); }
      return setState('wrong-key');
    }
    setState('approved');
  });
  $('turn-away').addEventListener('click', () => setState('denied'));
  $('minted-turn-away').addEventListener('click', () => setState('denied'));
  $('minted-let-in').addEventListener('click', () => setState('approved'));

  let mintedKey = '';
  async function mint() {
    setState('minting');
    await wait(1200);
    mintedKey = F.browserKey.get() || F.keys.mint('api');   // the key door (task 3.2) is not wired yet: a look-alike, never stored
    browserKey = mintedKey;
    showMinted();
  }
  function showMinted() {
    setState('key-shown-once');
    $('minted-key').textContent = mintedKey;
    F.announce('Here is your new API key, shown once. It has $1 of free credit: 20 questions. Use Copy to save it.');
    requestAnimationFrame(() => $('minted-title').focus({ preventScroll: true }));
  }
  $('get-key').addEventListener('click', () => { if (!fixed) mint(); });
  $('minted-copy').addEventListener('click', async () => {
    const ok = await F.copyText(mintedKey);
    $('minted-status').textContent = ok ? 'Copied your API key. Keep it somewhere only you can read.' : 'Copy did not work here. Select the key and copy it by hand.';
  });

  /* ---------- first paint ---------- */
  pick();
  if (!back) setState('expired-request');
  else if (STATE === 'key-shown-once') { mintedKey = F.keys.mint('api'); showMinted(); }
  else if (STATE === 'idle-browser-key' || STATE === 'idle-no-key' || !fixed) setState('idle');
  else setState(STATE);
  if (STATE === 'wrong-key' || STATE === 'minting') { $('k-paste').checked = true; pick(); }
})();
