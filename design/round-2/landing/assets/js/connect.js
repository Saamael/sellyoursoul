/* Connect: the address for agents, the API key in this browser, setup per agent.
   Live: the address comes from GET /api/site, a free key comes from POST /api/keys/demo after Cloudflare
   Turnstile, and the credit shown is the server's (GET /api/balance). A key you already have can be pasted in.
   The key is masked by default, shown only on request, and only ever copied by this page.
   Code blocks name it by environment variable and never put it in a URL.
   States by URL: connect.html?state=has-key|shown|no-key|minting|mint-failed[&tab=claude|chatgpt|claude-code|codex|cursor|vscode|kiro|other] */
(() => {
  'use strict';
  const F = window.Felt;
  const A = window.SysApi;
  if (!F || !A) return;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // The address follows the host this page is served from (preview or production), unless the server names one.
  const fillUrl = (u) => {
    $('mcp-url').textContent = u;
    const site = u.replace(/\/mcp$/, '');   // the plain requests go to the site itself, not to the MCP address
    document.querySelectorAll('pre[data-tpl]').forEach((p) => { p.textContent = p.dataset.tpl.replaceAll('{URL}', u).replaceAll('{SITE}', site); });
    // One-click install links, each with the address ONLY: no key and no header, so the app opens the key door
    // (an app with an Authorization header in its settings never does). Formats read 2 Dec 2026:
    //   Cursor: cursor://anysphere.cursor-deeplink/mcp/install?name=..&config=<base64 of the server's JSON>
    //   VS Code: vscode:mcp/install?<url-encoded JSON with name, type, url>, through vscode.dev/redirect so it
    //            also works from browsers that won't open a vscode: link from a page
    //   Kiro: https://kiro.dev/launch/mcp/add?name=..&config=<url-encoded JSON>
    const NAME = 'sell-your-soul';
    const links = {
      'cursor-install': `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(NAME)}&config=${encodeURIComponent(btoa(JSON.stringify({ url: u })))}`,
      'vscode-install': `https://vscode.dev/redirect?url=${encodeURIComponent(`vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: NAME, type: 'http', url: u }))}`)}`,
      'kiro-install': `https://kiro.dev/launch/mcp/add?name=${encodeURIComponent(NAME)}&config=${encodeURIComponent(JSON.stringify({ url: u }))}`,
    };
    for (const [id, href] of Object.entries(links)) { const a = $(id); if (a) a.href = href; }
  };
  fillUrl(`${location.origin}/mcp`);

  const STATES = ['has-key', 'shown', 'no-key', 'minting', 'mint-failed'];
  const STATE = STATES.includes(F.params.get('state')) ? F.params.get('state') : '';
  const fixed = Boolean(STATE);
  let key = fixed ? (['has-key', 'shown'].includes(STATE) ? F.keys.mint('api') : null) : A.key.get();   // review states: a look-alike
  let bal = fixed ? { paid_micro_usd: 0, free_micro_usd: 850_000, answers_left: 17 } : null;
  // The key door: every tab leads with it. If the server says it is shut, a note sends people to the key-in-settings way.
  const doorOpen = (open) => {
    document.querySelectorAll('[data-door-shut]').forEach((n) => { n.hidden = open; });
    document.querySelectorAll('[data-door-open]').forEach((n) => { n.hidden = !open; });
  };
  if (!fixed) A.site().then((c) => {
    if (c && typeof c.mcp_url === 'string' && /^https:\/\/[^\s"'<>]+\/mcp$/.test(c.mcp_url)) fillUrl(c.mcp_url);
    doorOpen(Boolean(c && c.key_door === true));
  });

  /* ---------- the key panel ---------- */
  let shown = false;
  function render() {
    $('has-key').hidden = !key;
    $('no-key').hidden = Boolean(key);
    if (key) {
      const b = (t) => Object.assign(document.createElement('b'), { textContent: t });
      if (!bal) $('key-credit').replaceChildren('Checking this key’s credit…');
      else {
        const q = bal.answers_left;
        const parts = [];
        // The count of answers is what a person can use. Paid credit is money, so it keeps its figure.
        parts.push(b(String(q)), ` ${q === 1 ? 'answer' : 'answers'} left on this key.`);
        if (bal.paid_micro_usd > 0) parts.push(' ', b(A.usd(bal.paid_micro_usd)), ' of it is paid credit.');
        $('key-credit').replaceChildren(...parts);
      }
      setShown(shown);
    }
  }
  async function refresh() {
    if (fixed || !key) return render();
    render();
    try { bal = await A.balance(); }
    catch (e) {
      if (e.code === 'wrong_key') { key = null; bal = null; $('mint-status').textContent = 'The key in this browser no longer opens anything, so it was removed. Get a new one or paste yours.'; }
      else $('key-credit').replaceChildren(e.message);
      return render();
    }
    render();
  }
  function setShown(on) {
    shown = on;
    const v = $('key-val'), b = $('key-show');
    v.textContent = on ? key : 'sak_' + '•'.repeat(22);
    v.classList.toggle('is-masked', !on);
    v.setAttribute('aria-label', on ? 'Your API key' : 'Your API key, hidden');
    b.setAttribute('aria-pressed', String(on));
    b.firstElementChild.textContent = on ? 'Hide' : 'Show';
  }
  $('key-show').addEventListener('click', () => setShown(!shown));
  $('key-copy').addEventListener('click', async () => {
    const ok = await F.copyText(key);
    const b = $('key-copy');
    b.classList.toggle('is-done', ok);
    b.firstElementChild.textContent = ok ? 'Copied' : 'Copy';
    $('key-status').textContent = ok ? 'Copied your API key. Paste it into your agent’s settings.' : 'Copy did not work here. Press Show, then select the key and copy it by hand.';
    setTimeout(() => { b.classList.remove('is-done'); b.firstElementChild.textContent = 'Copy'; $('key-status').textContent = ''; }, 2600);
  });

  /* ---------- a free key: Cloudflare Turnstile, then POST /api/keys/demo ---------- */
  async function mint() {
    const btn = $('mint');
    btn.disabled = true;
    $('mint-banner').replaceChildren();
    $('mint-status').textContent = 'Checking this browser…';
    $('turnstile-text').textContent = 'Checking this browser…';
    try {
      const reply = await A.mintFree($('ts-box'), (stepName) => {
        // Where the page asks before reading this browser, the question stands alone until it is answered.
        if (stepName === 'ask') { $('mint-status').textContent = ''; $('turnstile-text').textContent = 'One question first.'; }
        if (stepName === 'check') { $('mint-status').textContent = 'Checking this browser…'; $('turnstile-text').textContent = 'Checking this browser…'; }
        if (stepName === 'mint') { $('check-box').classList.add('is-ok'); $('turnstile-text').textContent = 'Browser checked.'; $('mint-status').textContent = 'Making your free key…'; }
      });
      key = A.key.get();
      bal = { paid_micro_usd: reply.paid_micro_usd, free_micro_usd: reply.free_micro_usd, answers_left: reply.answers_left };
      $('mint-status').textContent = '';
      shown = false;
      render();
      F.announce(`Your free key is ready: ${reply.answers_left} answers. It is hidden. Use Show or Copy.`);
      $('key-copy').focus();
    } catch (e) {
      $('check-box').classList.remove('is-ok');
      $('turnstile-text').textContent = 'A quick browser check from Cloudflare Turnstile.';
      $('mint-status').textContent = '';
      const title = e.code === 'free_limit' || e.code === 'quota_full' || e.code === 'rate_limited' ? 'This network has had its free keys for today.' : e.code === 'free_keys_off' ? 'Free keys aren’t on here yet.' : 'We couldn’t make a key.';
      failBanner(title, e.message || 'Nothing was created. Try again in a moment.');
    } finally { btn.disabled = false; }
  }
  function failBanner(title, body) {
    $('mint-banner').replaceChildren(F.el('div', { class: 'banner is-error on-night' },
      F.el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '×' }),
      F.el('div', { class: 'banner-body' }, F.el('p', { class: 'banner-title', text: title }), F.el('p', { text: body }))));
    F.announce(`${title} ${body}`);
  }
  function mintFailed() {
    $('check-box').classList.add('is-ok');
    $('turnstile-text').textContent = 'Browser checked.';
    $('mint-status').textContent = '';
    failBanner('This network has had its free keys for today.', 'Nothing was charged. Use a key you already have, or come back tomorrow.');
  }
  /* ---------- a key you already have ---------- */
  $('paste-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (fixed) return;
    const v = $('paste-key').value.trim();
    $('paste-key').value = '';
    if (!F.keys.isApiKey(v)) { $('paste-status').textContent = 'That doesn’t look like an API key. It starts with sak_.'; return; }
    A.key.set(v);
    key = v; bal = null;
    $('paste-status').textContent = '';
    try { bal = await A.balance(); render(); F.announce('This browser now uses your key. It is hidden.'); }
    catch (err) { key = A.key.get(); render(); $('paste-status').textContent = err.message; }
  });
  $('key-forget').addEventListener('click', () => {
    if (fixed) return;
    A.key.clear(); key = null; bal = null; shown = false; render();
    $('mint-status').textContent = 'This browser forgot the key. The key itself still works wherever you saved it.';
  });
  $('mint').addEventListener('click', () => { if (!fixed) mint(); });

  /* ---------- tabs: pick from the URL ---------- */
  const tab = F.params.get('tab');
  if (tab) { const t = document.querySelector(`[role="tab"][data-tab="${CSS.escape(tab)}"]`); if (t) t.click(); }
  // A link into a folded section (index.html#alone-title, candle.js #wallets-title) opens it before it scrolls there.
  const unfold = () => {
    let n = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (!n) return;
    const d = n.closest('details');
    if (d && !d.open) { d.open = true; n.scrollIntoView(); }
  };
  unfold();
  window.addEventListener('hashchange', unfold);
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));

  refresh();
  if (STATE === 'shown') setShown(true);
  if (STATE === 'minting') { $('mint').disabled = true; $('mint-status').textContent = 'Checking this browser…'; $('turnstile-text').textContent = 'Checking this browser…'; $('check-box').classList.add('is-busy'); }
  if (STATE === 'mint-failed') mintFailed();
})();
