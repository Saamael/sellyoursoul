/* Add credit (PAYMENTS.md flows B and C): USDC, signed in a wallet or sent as a plain transfer, or a card on
   Stripe's own page. The server decides everything that matters (which ways are open, the exact amount, what was
   paid); this page shows it. The API key goes out only in the Authorization header (api.js). Wallet signatures go
   straight to our server and nowhere else. A card is typed on Stripe's page only: the browser is sent there, to
   Stripe's checkout host and no other (pay.js), and comes back with nothing but the top-up id. Untrusted text is
   set with textContent only.
   States (body[data-state]): loading, need-key, closed, choose, wallet, transfer, done. */
(() => {
  'use strict';
  const F = window.Felt, A = window.SysApi, P = window.SysPay;
  if (!F || !A || !P) return;
  const $ = (id) => document.getElementById(id);
  const el = F.el;
  const STORE = 'sys-open-topup';
  const STEPS = ['need-key', 'choose', 'wallet', 'transfer', 'done'];

  const status = $('pay-status'), banner = $('pay-banner'), modeBanner = $('mode-banner'), balanceLine = $('balance');
  let top = { state: 'coming soon', methods: [], network: null, min_cents: 1000, max_cents: 50000 };
  let current = null;            // the open top-up: { id, method, amount_micro, req?, send? }
  let busy = false;

  function show(state) {
    document.body.dataset.state = state;
    STEPS.forEach((s) => { $(s).hidden = s !== state; });
  }
  function say(text) { status.textContent = text || ''; }
  function warn(title, body, kind = 'is-error') {
    banner.replaceChildren(el('div', { class: `banner on-night ${kind}`, role: 'status' },
      el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: kind === 'is-error' ? '×' : '!' }),
      el('div', { class: 'banner-body' }, el('p', { class: 'banner-title', text: title }), body ? el('p', { text: body }) : '')));
    F.announce(`${title} ${body || ''}`);
  }
  const clear = () => { banner.replaceChildren(); say(''); };
  const remember = (id) => { try { if (id) sessionStorage.setItem(STORE, id); else sessionStorage.removeItem(STORE); } catch { /* fine */ } };
  const remembered = () => { try { return sessionStorage.getItem(STORE); } catch { return null; } };
  const focus = (id) => { const h = $(id); if (h) h.focus({ preventScroll: false }); };

  async function refreshBalance() {
    if (!A.key.get()) { balanceLine.textContent = ''; return null; }
    try {
      const b = await A.balance();
      const total = (b.paid_micro_usd || 0) + (b.free_micro_usd || 0);
      balanceLine.replaceChildren('This key has ', el('b', { text: A.usd(total) }), ' of credit.');
      return total;
    } catch (e) {
      balanceLine.textContent = '';
      if (e.code === 'wrong_key' || e.code === 'no_key') { show('need-key'); }
      else if (e.code === 'key_frozen') warn('This key is paused.', e.message);
      return null;
    }
  }

  /* ---------- the mode: live, test mode or coming soon ---------- */
  function renderMode() {
    if (top.state === 'coming soon') {
      modeBanner.replaceChildren(el('div', { class: 'banner on-night' },
        el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '¢' }),
        el('div', { class: 'banner-body' },
          el('p', { class: 'banner-title', text: 'Adding credit opens soon.' }),
          el('p', { text: 'Nothing can be charged yet. An agent with its own wallet can pay per answer instead, once wallet payments are on.' }),
          // What it will cost, so the price is on the page before the button is.
          el('p', { text: 'Credit is sold in US dollars: $10 for 200 answers, $20 for 400, $50 for 1,000. An answer costs 5¢, and a question a soul can’t cover costs nothing. A top-up is final and is not refunded.' }),
          el('div', { class: 'patch-row' }, el('a', { class: 'patch patch-cream patch-sm', href: 'connect.html' }, el('span', { text: 'See how agents pay' }))))));
      return false;
    }
    if (top.state === 'test mode') {
      const where = top.network && top.network.testnet ? `test USDC on ${top.network.label}` : 'test money';
      modeBanner.replaceChildren(el('div', { class: 'banner on-night warn' },
        el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '!' }),
        el('div', { class: 'banner-body' },
          el('p', { class: 'banner-title', text: 'Test mode: no real money.' }),
          el('p', { text: `This site takes ${where} for now. Don’t send real USDC here.${top.methods.includes('stripe') ? ' A card payment only works with Stripe’s test cards.' : ''}` }))));
    } else modeBanner.replaceChildren();
    return true;
  }

  /* ---------- choose ---------- */
  const hasWallet = () => Boolean(window.ethereum && typeof window.ethereum.request === 'function');
  function renderChoices() {
    let first = null;
    document.querySelectorAll('#methods [data-method]').forEach((label) => {
      const m = label.dataset.method;
      const open = top.methods.includes(m) && (m !== 'usdc_signed' || hasWallet());
      label.hidden = !open;
      label.querySelector('input').disabled = !open;
      if (open && !first) first = label.querySelector('input');
    });
    if (first && !document.querySelector('#methods input:checked:not(:disabled)')) first.checked = true;
    syncAmounts();
  }
  $('other-cents').addEventListener('focus', () => { $('amount-other').checked = true; });

  /* A card buys one of the fixed packs, so "Other" is off while Card is chosen. */
  const cardPacks = () => (Array.isArray(top.card_packs_cents) ? top.card_packs_cents : []);
  const chosenMethod = () => (document.querySelector('#methods input:checked:not(:disabled)') || {}).value;
  function syncAmounts() {
    const card = chosenMethod() === 'stripe';
    const other = $('amount-other');
    other.disabled = card;
    $('other-cents').disabled = card;
    if (card && other.checked) document.querySelector('#amounts input[name="amount"]').checked = true;
    $('limits').textContent = card
      ? 'A card buys one of these three amounts.'
      : `From ${A.usd(top.min_cents * 10_000)} to ${A.usd(top.max_cents * 10_000)} at a time.`;
  }
  $('methods').addEventListener('change', syncAmounts);

  function chosenCents() {
    const v = (document.querySelector('#amounts input:checked') || {}).value;
    return v === 'other' ? P.cents($('other-cents').value) : Number(v);
  }

  $('choose').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    clear();
    const cents = chosenCents();
    const method = chosenMethod();
    if (method === 'stripe' && !cardPacks().includes(cents)) {
      say('A card buys $10, $20 or $50. Choose one of those, or pay with USDC for another amount.');
      return;
    }
    if (!cents || cents < top.min_cents || cents > top.max_cents) {
      say(`Choose an amount from ${A.usd(top.min_cents * 10_000)} to ${A.usd(top.max_cents * 10_000)}.`);
      $('other-cents').focus();
      return;
    }
    if (!method) { say('Choose a way to pay.'); return; }
    busy = true;
    $('go').disabled = true;
    say('Getting your top-up ready…');
    try {
      const t = await A.request('POST', '/api/topups', { auth: true, body: { method, amount_cents: cents } });
      if (t.method === 'stripe') {
        const url = P.stripeUrl(t.checkout_url);
        if (!url) { say(''); warn('We didn’t get a Stripe page we recognise.', 'Nothing was charged. Try again, or pay with USDC.'); return; }
        say('Taking you to Stripe…');
        location.assign(url);
        return;
      }
      say('');
      openTopup(t);
    } catch (err) {
      say('');
      warn('That didn’t start.', err.message);
    } finally {
      busy = false;
      $('go').disabled = false;
    }
  });

  function openTopup(t) {
    current = { id: t.topup_id, method: t.method, amount_micro: t.amount_micro };
    if (t.status === 'paid') { finish(t); return; }
    if (t.method === 'usdc_signed' && t.payment_required) {
      current.req = t.payment_required.accepts[0];
      $('wallet-amount').textContent = `${t.amount_display} USDC`;
      $('wallet-network').textContent = top.network ? top.network.label : 'Base';
      show('wallet');
      focus('wallet-title');
    } else if (t.method === 'usdc_transfer' && t.send) {
      current.send = t.send;
      remember(t.topup_id);
      $('send-amount').textContent = t.send.amount_usdc;
      $('send-to').textContent = t.send.to;
      $('send-network').textContent = t.send.network_label;
      const until = new Date(t.expires_at);
      $('send-until').textContent = `This amount is held for you until ${until.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.`;
      show('transfer');
      focus('transfer-title');
    } else {
      say('This top-up is closed. Start a new one.');
      remember(null);
      show('choose');
    }
  }

  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => {
    current = null;
    remember(null);
    clear();
    show('choose');
    focus('choose-title');
  }));

  /* ---------- usdc_signed: one signature in the wallet ---------- */
  const walletError = (e) => {
    if (e && e.code === 4001) return ['You closed the wallet.', 'Nothing was charged. Open it again when you’re ready.'];
    if (e && e.code === 4902) return [`Your wallet doesn’t have ${top.network ? top.network.label : 'Base'} yet.`, 'Nothing was charged. Add the network in your wallet, then try again.'];
    return ['The wallet didn’t finish.', 'Nothing was charged. Try again, or send USDC from any wallet instead.'];
  };

  $('wallet-sign').addEventListener('click', async () => {
    if (busy || !current || !current.req) return;
    if (!hasWallet()) { warn('No wallet in this browser.', 'Nothing was charged. Choose “USDC from any wallet or exchange” instead.'); return; }
    busy = true;
    clear();
    const eth = window.ethereum;
    let payment;
    try {
      say('Waiting for your wallet…');
      const accounts = await eth.request({ method: 'eth_requestAccounts' });
      const from = Array.isArray(accounts) ? accounts[0] : null;
      if (!from) throw { code: 4001 };
      const chainId = P.chainHex(current.req.network);
      const now = await eth.request({ method: 'eth_chainId' }).catch(() => null);
      if (chainId && String(now).toLowerCase() !== chainId) await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
      const auth = P.authorization(current.req, from, Math.floor(Date.now() / 1000), crypto.getRandomValues(new Uint8Array(32)));
      const sig = await eth.request({ method: 'eth_signTypedData_v4', params: [from, JSON.stringify(P.typedData(current.req, auth))] });
      payment = P.payment(current.req, auth, sig);
    } catch (e) {
      busy = false;
      const [t, b] = walletError(e);
      say('');
      warn(t, b);
      return;
    }
    try {
      say('Sending your payment…');
      const r = await A.request('POST', `/api/topups/${encodeURIComponent(current.id)}/pay`, { auth: true, body: { payment } });
      if (r.status === 'paid') finish(r);
      else await waitForPaid(current.id);
    } catch (e) {
      say('');
      warn('The payment didn’t go through.', e.message);
    } finally {
      busy = false;
    }
  });

  async function waitForPaid(id) {
    say('Your payment is confirming on chain…');
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      try {
        const t = await A.request('GET', `/api/topups/${encodeURIComponent(id)}`, { auth: true });
        if (t.status === 'paid') { finish(t); return; }
        if (t.status !== 'open') break;
      } catch { /* try again */ }
    }
    say('');
    warn('Still confirming.', 'Your payment is on its way. Come back to this page in a few minutes; the credit is added once the chain confirms it.', 'warn');
  }

  /* ---------- usdc_transfer: claim with the hash ---------- */
  $('claim-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || !current) return;
    clear();
    const tx = $('tx-hash').value.trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) { say('A transaction hash starts with 0x and has 64 more letters and numbers.'); $('tx-hash').focus(); return; }
    busy = true;
    $('claim-go').disabled = true;
    say('Looking for your transfer on chain…');
    try {
      const r = await A.request('POST', `/api/topups/${encodeURIComponent(current.id)}/claim`, { auth: true, body: { tx_hash: tx } });
      if (r.status === 'paid') finish(r);
      else {
        remember(null);
        say('');
        warn('We found it. A person will check it.', r.message || 'It doesn’t match this top-up exactly, so it’s credited by hand. Nothing is lost.', 'warn');
      }
    } catch (err) {
      say('');
      const conf = err.body && err.body.error && Number.isFinite(err.body.error.confirmations)
        ? ` ${err.body.error.confirmations} of ${err.body.error.needed} confirmations so far.` : '';
      warn(err.code === 'transfer_not_found' ? 'Not there yet.' : 'That didn’t work.', `${err.message}${conf}`);
    } finally {
      busy = false;
      $('claim-go').disabled = false;
    }
  });

  /* ---------- done ---------- */
  async function finish(t) {
    remember(null);
    current = null;
    clear();
    show('done');
    const added = t.credited_micro || t.amount_micro || 0;
    const total = await refreshBalance();
    $('done-text').textContent = total === null
      ? `We added ${A.usd(added)} to your key.`
      : `We added ${A.usd(added)} to your key. It now has ${A.usd(total)} of credit.`;
    focus('done-title');
  }

  /* ---------- a card: back from Stripe at /topup?topup=<id>&card=return|cancel ----------
     The address says only which top-up this is. Whether it was paid is read by our server from Stripe. */
  async function cardBack(id, how) {
    if (how === 'cancel') {
      warn('You left Stripe before paying.', 'Nothing was charged. Choose an amount to try again.', 'warn');
      return;
    }
    say('Confirming your card payment…');
    try {
      const t = await A.request('POST', `/api/topups/${encodeURIComponent(id)}/confirm`, { auth: true });
      if (t.status === 'paid') { finish(t); return; }
      say('');
      warn('Stripe took the payment, and a person will check it.', 'The amount didn’t match this top-up, so it’s credited by hand. Nothing is lost.', 'warn');
    } catch (e) {
      say('');
      warn('The card payment isn’t confirmed.', e.message);
    }
  }

  // With a key in the browser the page goes on: to the amounts when top-ups are open, to "opens soon" when not.
  let isOpen = false;
  const afterKey = () => { if (isOpen) start(); else show('closed'); };

  /* ---------- a free key made here: the browser check, then the key, with no trip to another page ---------- */
  let keyEdition = null;
  $('mint-key').addEventListener('click', async () => {
    const btn = $('mint-key');
    if (btn.disabled) return;
    btn.disabled = true;
    $('mint-status').textContent = 'Checking this browser…';
    try {
      const reply = await A.mintFree($('mint-check'), (step) => { $('mint-status').textContent = step === 'ask' ? '' : step === 'mint' ? 'Making your free key…' : 'Checking this browser…'; });
      keyEdition = Number.isInteger(reply.edition) ? reply.edition : null;
      $('mint-status').textContent = '';
      $('key-made').hidden = false;
      await refreshBalance();
      afterKey();
      F.announce('Your free key is ready. Save the key file or copy the key now.');
      focus('made-title');
    } catch (e) {
      $('mint-status').textContent = (e && e.message) || 'We couldn’t make a key. Nothing was created. Try again in a moment.';
    } finally { btn.disabled = false; }
  });
  $('made-save').addEventListener('click', () => {
    $('made-status').textContent = A.saveKeyFile(keyEdition)
      ? 'Your browser is saving summoning-candle.apikey. Keep it somewhere safe.'
      : 'This browser holds no key any more. Reload the page.';
  });
  $('made-copy').addEventListener('click', async () => {
    const k = A.key.get();
    const ok = k ? await F.copyText(k) : false;
    $('made-status').textContent = ok ? 'The key is copied. Paste it somewhere only you can read, such as a password manager.'
      : k ? 'Copy did not work here. Save the key file instead.' : 'This browser holds no key any more. Reload the page.';
  });

  /* ---------- a key pasted here ---------- */
  $('paste-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('paste-key').value.trim();
    $('paste-key').value = '';
    if (!A.key.set(v)) { $('paste-status').textContent = 'That isn’t an API key. They start with sak_.'; return; }
    $('paste-status').textContent = '';
    if ((await refreshBalance()) !== null) afterKey();
  });

  function start() {
    show('choose');
    renderChoices();
  }

  (async () => {
    // Back from Stripe: take the top-up id and drop the query from the address bar.
    const back = new URLSearchParams(location.search);
    const backId = back.get('topup'), backHow = back.get('card');
    if (backId || backHow) { try { history.replaceState(null, '', location.pathname); } catch { /* fine */ } }
    try { top = (await A.site()).top_ups || top; } catch { /* coming soon */ }
    const open = renderMode();
    isOpen = Boolean(open);
    if (!A.key.get()) { show('need-key'); return; }
    await refreshBalance();
    if (document.body.dataset.state === 'need-key') return;
    if (!open) { show('closed'); return; }
    start();
    if (backId && /^top_[0-9a-f]{20}$/.test(backId) && (backHow === 'return' || backHow === 'cancel')) { await cardBack(backId, backHow); return; }
    const id = remembered();
    if (id) {
      try { openTopup(await A.request('GET', `/api/topups/${encodeURIComponent(id)}`, { auth: true })); }
      catch { remember(null); }
    }
  })();
})();
