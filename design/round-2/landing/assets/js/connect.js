/* Connect: the address for agents, the API key in this browser, setup per agent.
   The key is masked by default, shown only on request, and only ever copied by this page.
   Code blocks name it by environment variable and never put it in a URL.
   States by URL: connect.html?state=has-key|shown|no-key|minting|mint-failed[&tab=claude|claude-code|chatgpt|kiro|cursor] */
(() => {
  'use strict';
  const F = window.Felt;
  if (!F) return;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // The host waits on the naming study (MERGE-NOTES Q5). One constant, used everywhere on this page.
  const URL_MCP = 'https://sell-your-soul.workers.dev/mcp';
  $('mcp-url').textContent = URL_MCP;
  document.querySelectorAll('pre[data-tpl]').forEach((p) => { p.textContent = p.dataset.tpl.replaceAll('{URL}', URL_MCP); });

  const STATES = ['has-key', 'shown', 'no-key', 'minting', 'mint-failed'];
  const STATE = STATES.includes(F.params.get('state')) ? F.params.get('state') : '';
  const fixed = Boolean(STATE);
  let key = fixed ? (['has-key', 'shown'].includes(STATE) ? F.keys.mint('api') : null) : F.browserKey.get();
  const credit = fixed ? 850_000 : F.browserKey.credit();

  /* ---------- the key panel ---------- */
  let shown = false;
  function render() {
    $('has-key').hidden = !key;
    $('no-key').hidden = Boolean(key);
    if (key) {
      const q = Math.floor(credit / 50_000);
      $('key-credit').replaceChildren(Object.assign(document.createElement('b'), { textContent: F.usd(credit) }), ` of free credit left: ${q} ${q === 1 ? 'question' : 'questions'}.`);
      setShown(shown);
    }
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

  /* ---------- a free key: browser check, then mint (stand-ins for Turnstile and POST /api/keys/demo) ---------- */
  async function mint() {
    const btn = $('mint');
    btn.disabled = true;
    $('mint-banner').replaceChildren();
    $('mint-status').textContent = 'Checking this browser…';
    $('turnstile-text').textContent = 'Checking this browser…';
    await wait(900);
    $('turnstile').classList.add('is-ok');
    $('turnstile-text').textContent = 'Browser checked.';
    $('mint-status').textContent = 'Making your free key…';
    await wait(600);
    key = F.browserKey.ensure();
    btn.disabled = false;
    shown = false;
    render();
    F.announce('Your free key is ready: $1.00 of credit, 20 questions. It is hidden. Use Show or Copy.');
    $('key-copy').focus();
  }
  function mintFailed() {
    $('turnstile').classList.add('is-ok');
    $('turnstile-text').textContent = 'Browser checked.';
    $('mint-status').textContent = '';
    $('mint-banner').replaceChildren(F.el('div', { class: 'banner is-error on-night' },
      F.el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '×' }),
      F.el('div', { class: 'banner-body' },
        F.el('p', { class: 'banner-title', text: 'This network has had its free keys for today.' }),
        F.el('p', { text: 'Nothing was charged. Use a key you already have, or come back tomorrow.' }))));
    F.announce('This network has had its free keys for today. Nothing was charged. Use a key you already have, or come back tomorrow.');
  }
  $('mint').addEventListener('click', () => { if (!fixed) mint(); });

  /* ---------- tabs: pick from the URL ---------- */
  const tab = F.params.get('tab');
  if (tab) { const t = document.querySelector(`[role="tab"][data-tab="${CSS.escape(tab)}"]`); if (t) t.click(); }
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));

  render();
  if (STATE === 'shown') setShown(true);
  if (STATE === 'minting') { $('mint').disabled = true; $('mint-status').textContent = 'Checking this browser…'; $('turnstile-text').textContent = 'Checking this browser…'; $('turnstile').classList.add('is-busy'); }
  if (STATE === 'mint-failed') mintFailed();
})();
