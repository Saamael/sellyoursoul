/* Summon: ask a soul, watch the answer lowered onto the stage.
   Live: GET /api/pool, GET /api/balance, GET /api/souls and /api/souls/:slug, POST /api/keys/demo, POST /api/ask.
   GET /api/site (through api.js) gives the public Turnstile site key and says whether top-ups are open.
   The buyer's API key lives in this browser (Felt.browserKey) and travels only in the Authorization header.
   It is never put in a URL, a log or the page. The candle (candle.js) shows the credit; the server decides
   its level, so the balance is read again after every answer.
   Every state is also reachable by URL for review, with fixtures and no request at all:
   summon.html?soul=<slug>&state=<state> (search, browse, chosen, claim, claimed, summoning, answer, answer-paid,
   not-covered, refused, needs-context, no-credit, free-limit, low-credit, pool-empty, soul-missing, error[&why=rate]).
   Untrusted text (questions, answers, names, server messages) is only ever set as text, never as markup. */
(() => {
  'use strict';
  const F = window.Felt, D = window.SoulsData, C = window.Candle, A = window.SysApi;
  if (!F || !C) return;
  const { el, params: P, usd } = F;
  const $ = (id) => document.getElementById(id);

  const STATES = ['search', 'browse', 'chosen', 'claim', 'claimed', 'summoning', 'answer', 'answer-paid', 'not-covered', 'refused',
    'needs-context', 'no-credit', 'free-limit', 'low-credit', 'pool-empty', 'soul-missing', 'error'];
  const STATE = STATES.includes(P.get('state')) ? P.get('state') : '';
  const fixed = Boolean(STATE);
  const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
  const wantSlug = fixed && (STATE === 'search' || STATE === 'browse') ? '' : (P.get('soul') || '').toLowerCase();
  const phone = matchMedia('(max-width: 899px)');
  const enc = new TextEncoder();
  const bytes = (s) => enc.encode(s).length;
  const PRICE = 50_000;                                   // shown before a soul's own price is known
  const cents = (micro) => `${Number((micro / 10_000).toFixed(2))}¢`;
  const pl = (n, w) => `${n.toLocaleString('en-GB')} ${w}${n === 1 ? '' : 's'}`;
  const BADGE = { 'Demo soul': 'demo', Verified: 'verified', Unverified: 'unverified' };
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  /* ---------- elements ---------- */
  const script = $('script'), intro = $('intro'), results = $('results'), browse = $('browse'), takes = $('takes');
  const form = $('askbox'), q = $('q'), qLabel = $('q-label'), qErr = $('q-err'), askBtn = $('ask-btn');
  const dockBanner = $('dock-banner');
  const stage = $('stage'), puppet = $('puppet'), fig = $('soul-ghost'), img = fig.querySelector('img');
  const claimBox = $('claim'), claimBtn = $('claim-btn'), claimCheck = $('claim-check');
  const candleHost = $('candle'), poolHost = $('pool'), dockStatus = $('dock-status'), dlBtn = $('download-key');
  const loadBtn = $('load-key'), keyFile = $('key-file');

  /* ---------- the API ---------- */
  async function api(method, path, { key, body } = {}) {
    let res;
    try {
      res = await fetch(path, {
        method, cache: 'no-store', credentials: 'omit',
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch { return { ok: false, network: true, code: 'network', message: '' }; }
    let data = null;
    try { data = await res.json(); } catch { /* not JSON: handled as a failure below */ }
    if (res.ok && data && !data.error) return { ok: true, data };
    const e = (data && data.error) || {};
    return { ok: false, status: res.status, code: typeof e.code === 'string' ? e.code : 'server_error', message: typeof e.message === 'string' ? e.message : '' };
  }

  /* ---------- a soul, as the API describes it ---------- */
  function toSoul(c) {
    const slug = String(c.slug || '');
    return {
      id: String(c.soul_id || ''), slug, name: String(c.name || slug).slice(0, 60), domain: c.domain ? String(c.domain) : '',
      tags: Array.isArray(c.tags) ? c.tags.filter((t) => typeof t === 'string').slice(0, 8) : [],
      label: BADGE[c.status_label] ? c.status_label : 'Unverified',
      price: Number.isSafeInteger(c.price_micro) ? c.price_micro : PRICE,
      rating: typeof c.rating === 'number' ? c.rating : null, ratingCount: Number.isSafeInteger(c.rating_count) ? c.rating_count : 0,
      suggestions: Array.isArray(c.suggested_questions) ? c.suggested_questions.filter((t) => typeof t === 'string').slice(0, 3) : [],
      reason: typeof c.reason === 'string' ? c.reason : '',
      cast: D ? D.bySlug(slug) : null,                     // felt art and eye rig, by slug; no entry means the house ghost
      // The soul's own picture, served by this site. Any other address is ignored, so a reply can never make the page load an outside image.
      look: typeof c.look_url === 'string' && /^\/api\/souls\/[a-z0-9-]{1,80}\/look\?v=\d{1,16}$/.test(c.look_url) ? c.look_url : '',
    };
  }
  const badge = (s) => el('span', { class: `badge ${BADGE[s.label]}`, text: s.label });
  const HOUSE = { art: 'assets/img/ghost-eyes.webp', w: 1100, h: 1184 };
  // Which picture stands for a soul in a list: the cast art, then its own picture, then the house ghost.
  const artOf = (s) => (s && s.cast ? { src: s.cast.art, w: s.cast.w, h: s.cast.h } : s && s.look ? { src: s.look, w: 1024, h: 1024 } : { src: HOUSE.art, w: HOUSE.w, h: HOUSE.h });

  /* ---------- state ---------- */
  let soul = null, apiKey = null, bal = null, pool = null, soulList = null, busy = false, claiming = false;
  let candle = null;
  const turnsSoFar = [];                                     // answered turns of this visit, for follow-up questions
  const poolHandle = C.mount(poolHost, {}, {});

  /* ---------- public settings from the server: the Turnstile site key, and whether credit can be added ---------- */
  // Review states make no request, so `site` stays null there and the copy says top-ups are coming soon.
  let site = null;
  async function loadSite() { if (!site && A && !fixed) site = await A.site(); return site; }   // A.site() never rejects
  const topUps = () => (site && site.top_ups && site.top_ups.state !== 'coming soon' && Array.isArray(site.top_ups.methods) && site.top_ups.methods.length ? site.top_ups : null);
  function topUpLine() {
    const t = topUps();
    if (!t) return 'Top-ups are coming soon.';
    const usdc = t.methods.some((m) => m !== 'paypal'), paypal = t.methods.includes('paypal');
    return `Add credit with ${usdc && paypal ? 'USDC or PayPal' : usdc ? 'USDC' : 'PayPal'} to keep asking.`;
  }
  const addCredit = (size = 'patch-sm') => el('a', { class: `patch patch-coral ${size}`, href: 'topup.html' }, el('span', { text: 'Add credit' }));

  /* ---------- the stage ---------- */
  let ghost = null, sway = null;
  let staged = false;
  function setStage(cast, look = '') {
    if (staged) return;
    staged = true;
    if (!cast && look) {
      // The soul's own picture: a still image that floats. No code eyes: the eye rig is measured for the cast art only.
      puppet.classList.add('is-floating');
      fig.classList.add('has-look');
      const eyes = fig.querySelector('.fg-eyes');
      if (eyes) eyes.hidden = true;
      stage.style.setProperty('--ar', '1');
      img.addEventListener('load', () => {
        if (img.naturalWidth > 0) { img.width = img.naturalWidth; img.height = img.naturalHeight; stage.style.setProperty('--ar', (img.naturalHeight / img.naturalWidth).toFixed(4)); }
      }, { once: true });
      // A picture that does not load must not leave an empty stage: the house ghost takes its place.
      img.addEventListener('error', () => {
        fig.classList.remove('has-look');
        if (eyes) eyes.hidden = false;
        staged = false;
        setStage(null);
      }, { once: true });
      img.width = 1024; img.height = 1024;
      img.src = look;
      return;
    }
    if (cast) {
      fig.dataset.noeyes = cast.noeyes;
      img.src = cast.art; img.width = cast.w; img.height = cast.h;
      stage.style.setProperty('--ax', cast.ax); stage.style.setProperty('--ay', cast.ay); stage.style.setProperty('--ar', (cast.h / cast.w).toFixed(4));
      ghost = F.ghost(fig, { eyes: cast.eyeList, float: false });
      sway = F.swing(puppet, { k: 0.9, period: 2.6 });
    } else {
      puppet.classList.add('is-floating');
      fig.querySelector('.fg-glow').hidden = false;
      fig.dataset.noeyes = 'assets/img/ghost.webp';
      img.src = HOUSE.art; img.width = HOUSE.w; img.height = HOUSE.h;
      stage.style.setProperty('--ar', (HOUSE.h / HOUSE.w).toFixed(4));
      ghost = F.ghost(fig, { eyes: F.HOUSE_EYES, float: true });
      let flame = 0.85;                                   // lantern flicker: slow sines, never a strobe
      F.loop.add((now, dt, calm, t) => {
        if (calm) return;
        const f = 0.8 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 13.1 + 1) * 0.04 + Math.sin(t * 2.2) * 0.05 + (Math.random() - 0.5) * 0.05;
        flame = F.lerp(flame, F.clamp(f, 0.55, 1), 0.35);
        fig.style.setProperty('--flame', flame.toFixed(3));
      });
    }
  }
  document.querySelectorAll('.hang-star').forEach((s, i) => F.swing(s, { k: 1.4 + i * 0.5, period: 1.8 + i * 0.4 }));

  /* ---------- the eyes read along while you type ---------- */
  const measure = document.createElement('canvas').getContext('2d');
  let gazeTimer = 0;
  function caretPoint() {
    const cs = getComputedStyle(q);
    measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const r = q.getBoundingClientRect();
    const padL = parseFloat(cs.paddingLeft), padT = parseFloat(cs.paddingTop);
    const lh = parseFloat(cs.lineHeight) || 26;
    const inner = Math.max(40, r.width - padL - parseFloat(cs.paddingRight));
    const lines = q.value.slice(0, q.selectionEnd ?? q.value.length).split('\n');
    let row = 0, x = 0;
    lines.forEach((line, i) => {
      const w = measure.measureText(line).width, wraps = Math.floor(w / inner);
      if (i < lines.length - 1) row += wraps + 1; else { row += wraps; x = w - wraps * inner; }
    });
    return { x: r.left + padL + x, y: r.top + padT + row * lh - q.scrollTop + lh / 2 };
  }
  function readAlong() {
    if (busy || !ghost) return;
    ghost.gaze = caretPoint();
    clearTimeout(gazeTimer);
    gazeTimer = setTimeout(() => { if (!busy && ghost) ghost.gaze = null; }, 1600);
  }
  ['input', 'click', 'keyup'].forEach((ev) => q.addEventListener(ev, readAlong));
  q.addEventListener('blur', () => { if (!busy && ghost) ghost.gaze = null; });

  /* ---------- the ask box ---------- */
  function autosize() { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, phone.matches ? 120 : 220) + 'px'; }
  q.addEventListener('input', () => { autosize(); if (!qErr.hidden && q.value.trim()) setErr(''); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(q.value); });
  function setErr(msg) {
    qErr.textContent = msg; qErr.hidden = !msg;
    form.classList.toggle('is-error', Boolean(msg));
    q.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }
  function restore(text, msg) { q.value = text; autosize(); setErr(msg); q.focus(); }

  /* ---------- the candle dock: the free key button, or the candle ---------- */
  // One coral button per view: the free key first; once this browser holds a key, the ask button.
  function syncDock() {
    const poolEmpty = pool && pool.free_keys_left === 0;
    claimBox.hidden = Boolean(apiKey) || Boolean(poolEmpty);
    candleHost.hidden = !(apiKey && bal);
    dlBtn.hidden = !apiKey || fixed;
    loadBtn.hidden = Boolean(apiKey) || fixed;
    const askIsMain = Boolean(apiKey) || !soul;            // search needs no key, so its button stays coral
    askBtn.classList.toggle('patch-coral', askIsMain);
    askBtn.classList.toggle('patch-cream', !askIsMain);
    claimBtn.classList.toggle('patch-coral', !askIsMain);
    claimBtn.classList.toggle('patch-cream', askIsMain);
  }
  function say(msg) { dockStatus.textContent = msg; dockStatus.hidden = !msg; if (msg) F.announce(msg); }
  function setBalance(b, { claimed = false } = {}) {
    bal = b;
    if (!candle) candle = C.mount(candleHost, b, { intro: true, claimed, topups: Boolean(topUps()) });
    else candle.update(b);
    syncDock();
    if (b.answers_left === 0 && soul) showNoCredit();
  }
  function setPool(p) {
    if (!p || !Number.isSafeInteger(p.free_keys_left)) return;
    pool = p;
    poolHandle.update({ pool: p });
    syncDock();
  }
  async function refreshPool() { const r = await api('GET', '/api/pool'); if (r.ok) setPool(r.data); }
  async function refreshBalance() {
    if (!apiKey) return;
    const r = await api('GET', '/api/balance', { key: apiKey });
    if (r.ok) { say(''); return setBalance(r.data); }
    if (r.code === 'wrong_key') return dropKey('The key in this browser didn’t open anything. Nothing was charged. Get a free key to ask.');
    if (!bal) say('We couldn’t read your credit just now. Nothing was charged. Reload the page in a moment.');
  }
  // A key the server does not know is set aside for this visit. It is not erased here: a new free key replaces it.
  function dropKey(msg) {
    apiKey = null; bal = null;
    if (candle) { candle.destroy(); candle = null; candleHost.replaceChildren(); }
    syncDock();
    say(msg);
  }

  /* ---------- the free key: one browser check (Turnstile), then the mint ---------- */
  // The site key comes from the server (GET /api/site), so one build serves local, preview and production.
  // There is no fallback key: a test key in production would pass the widget and fail the server's check.
  let tsScript = null;
  function loadTurnstile() {
    if (window.turnstile && typeof window.turnstile.render === 'function') return Promise.resolve();
    if (!tsScript) {
      tsScript = new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.onload = () => (window.turnstile && typeof window.turnstile.render === 'function' ? ok() : no(new Error('turnstile')));
        s.onerror = () => no(new Error('turnstile'));
        document.head.append(s);
      });
      tsScript.catch(() => { tsScript = null; });           // a later press may try again
    }
    return tsScript;
  }
  function browserCheck() {
    return new Promise((ok, no) => {
      let id = null, over = false;
      const end = (fn, v) => {
        if (over) return; over = true;
        clearTimeout(timer);
        try { if (id != null) window.turnstile.remove(id); } catch { /* already gone */ }
        claimCheck.replaceChildren(); claimCheck.hidden = true;
        fn(v);
      };
      const timer = setTimeout(() => end(no, new Error('timeout')), 120_000);
      claimCheck.hidden = false;
      try {
        id = window.turnstile.render(claimCheck, {
          sitekey: site.turnstile_site_key, theme: 'dark', appearance: 'interaction-only',
          callback: (token) => end(ok, token),
          retry: 'never',                                    // one try per press; the widget is removed when it ends
          'error-callback': (code) => { end(no, Object.assign(new Error('check'), { code: String(code || '') })); return true; },
          'unsupported-callback': () => end(no, Object.assign(new Error('check'), { code: 'unsupported' })),
          'timeout-callback': () => end(no, new Error('timeout')),
        });
      } catch (e) { end(no, e); }
    });
  }
  const CHECK_FAILED = 'We couldn’t check this browser. Nothing was created. Reload the page and try again.';
  // Cloudflare's own error codes. 110100, 110110, 110200 and 400020 are our set-up (the site key, or this address
  // is not allowed). 110500, 110510, 300xxx and 600xxx mean this browser did not pass. 1106xx is a timeout.
  // The code is shown, so a report says which one it was.
  function checkProblem(e) {
    const code = e && typeof e.code === 'string' ? e.code : '';
    if ((e && e.message === 'timeout') || /^1106/.test(code)) return 'The browser check took too long. Nothing was created. Try again.';
    if (/^(?:110100|110110|110200|400020)$/.test(code)) return `The browser check isn’t set up for this address (code ${code}). Nothing was created. That one is on us.`;
    if (code === 'unsupported' || /^(?:11050|11051|300|600)/.test(code)) {
      return `This browser didn’t pass Cloudflare’s check${code === 'unsupported' ? '' : ` (code ${code})`}. Nothing was created. Try your usual browser, or turn off a blocker or VPN, then try again.`;
    }
    return code ? `We couldn’t check this browser (code ${code}). Nothing was created. Reload the page and try again.` : CHECK_FAILED;
  }
  async function claim() {
    if (apiKey) return true;
    if (claiming || fixed) return false;
    if (pool && pool.free_keys_left === 0) { say(`All the free keys are taken. Nothing was charged.${topUps() ? '' : ' Top-ups are coming soon.'}`); return false; }
    claiming = true; claimBtn.disabled = true; askBtn.disabled = true;
    try {
      await loadSite();
      if (!site || !site.free_keys || !site.turnstile_site_key) { say('Free keys aren’t switched on here yet. Nothing was created.'); return false; }
      // Where the page must ask before reading this browser (api.js askDeviceCheck), the same question, first.
      let consent = false;
      if (site.device_mark !== true && site.device_mark_ask === true && A && typeof A.askDeviceCheck === 'function') {
        say('');
        claimCheck.hidden = false;
        try { consent = await A.askDeviceCheck(claimCheck); } finally { claimCheck.replaceChildren(); claimCheck.hidden = true; }
        // There the check is the condition of the free candle: a no asks the server for nothing.
        if (!consent) { say(A.NO_CHECK || 'No free candle without the check. Nothing was read.'); return false; }
      }
      say('Checking this browser…');
      let token;
      try { await loadTurnstile(); token = await browserCheck(); } catch (e) { say(checkProblem(e)); return false; }
      say('Making your free key…');
      // The same device mark as api.js mintFree sends, and only where GET /api/site asks for one or the visitor said yes.
      const mark = (site.device_mark === true || consent) && A && typeof A.deviceMark === 'function' ? await A.deviceMark() : null;
      const body = { turnstile_token: token };
      if (mark) { body.device_mark = mark; if (consent) body.device_consent = true; }
      const r = await api('POST', '/api/keys/demo', { body });
      if (!r.ok) {
        // A dropped connection may have lost a key that was made, so the copy does not promise that nothing was.
        say(r.network ? 'The connection dropped before your key arrived. Check your connection and try again.'
          : r.message || 'We couldn’t make a key just now. Nothing was charged. Try again in a moment.');
        if (r.code === 'promo_empty') refreshPool();
        return false;
      }
      const d = r.data;
      if (!F.keys.isApiKey(d.api_key)) { say('We couldn’t make a key just now. Nothing was charged. Try again in a moment.'); return false; }
      apiKey = F.keys.normalise(d.api_key);
      F.browserKey.set(apiKey);
      say('');
      setBalance({ paid_micro_usd: d.paid_micro_usd, free_micro_usd: d.free_micro_usd, answers_left: d.answers_left, candle: d.candle, edition: d.edition }, { claimed: true });
      F.announce(Number.isInteger(d.edition) ? `You hold free key No. ${d.edition}. It holds 20 answers.` : 'You hold a free key. It holds 20 answers.');
      // No account and no reset: say once, right away, that the file is the way back.
      say('Your candle is lit. Download your key now: with no account, the key file is the only way back if this browser forgets it.');
      refreshPool();
      return true;
    } finally { claiming = false; claimBtn.disabled = false; askBtn.disabled = false; }
  }
  claimBtn.addEventListener('click', async () => { if (await claim()) q.focus(); });

  // A key saved earlier comes back from its file: the one "Download your key" makes, or any small text file that
  // holds the key. The file is read here, in the page, and never uploaded. Only the key goes out, in the
  // Authorization header of GET /api/balance, to check that it opens something before this browser keeps it.
  loadBtn.addEventListener('click', () => { if (!apiKey && !claiming) keyFile.click(); });
  keyFile.addEventListener('change', async () => {
    const file = keyFile.files && keyFile.files[0];
    keyFile.value = '';
    if (!file || apiKey || claiming || busy) return;
    const WRONG_FILE = 'Choose the summoning-candle.apikey file you saved.';
    if (file.size > 20_000) return say(`That file is too large to be a key file. Nothing was sent. ${WRONG_FILE}`);
    let text = '';
    try { text = await file.text(); } catch { return say(`That file couldn’t be read. Nothing was sent. ${WRONG_FILE}`); }
    const found = (text.match(/sak_[0-9A-Za-z]{38}/g) || []).map((k) => F.keys.normalise(k)).find((k) => F.keys.isApiKey(k));
    if (!found) return say(`No API key was found in that file. Nothing was sent. ${WRONG_FILE}`);
    loadBtn.disabled = true;
    say('Checking your key…');
    try {
      const r = await api('GET', '/api/balance', { key: found });
      if (!r.ok) {
        return say(r.code === 'wrong_key' ? 'That key didn’t open anything here. Nothing was charged. Check that the file came from this site.'
          : r.network ? 'The connection dropped before your key was checked. Check your connection and try again.'
            : r.message || 'We couldn’t check that key just now. Nothing was charged. Try again in a moment.');
      }
      apiKey = found;
      F.browserKey.set(apiKey);
      say('');
      setBalance(r.data);
      F.announce('Your key is back in this browser.');
      q.focus();
    } finally { loadBtn.disabled = false; }
  });

  // The key file, built here from the key this browser holds. The server never sees the file.
  dlBtn.addEventListener('click', () => {
    if (!apiKey) return;
    const ed = bal && Number.isInteger(bal.edition) ? bal.edition : null;
    const body = [
      '# Sell Your Soul: API key (your summoning candle)',
      '# Anyone who holds this file can spend the credit on this key. Keep it somewhere only you can read.',
      '# We store only a hash of it. Lose it and we can’t show it again.',
      `api_key: ${apiKey}`,
      ...(ed ? [`edition: Starter No. ${ed} of 500`] : []),
      `mcp: ${location.origin}/mcp`,
      `saved: ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`,
      '',
    ].join('\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    const a = el('a', { href: url, download: 'summoning-candle.apikey' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    say('Your browser is saving summoning-candle.apikey. Keep it somewhere safe.');
  });

  /* ---------- intro ---------- */
  function renderIntro(mode) {
    intro.replaceChildren();
    script.classList.toggle('is-search', !soul && mode !== 'loading' && mode !== 'missing');
    form.hidden = mode === 'missing';
    if (mode === 'loading') { intro.append(el('p', { class: 'lede', text: 'Finding this soul…' })); return; }
    if (mode === 'missing') {
      intro.append(
        el('h1', { class: 'title' }, 'That soul is ', el('em', { text: 'not here' }), '.'),
        el('p', { class: 'lede', text: 'We couldn’t find that soul. Nothing was charged. It may have been removed, or the link may be wrong.' }),
        el('div', { class: 'patch-row' }, el('a', { class: 'patch patch-coral patch-sm', href: 'summon.html' }, el('span', { text: 'Summon someone else' }))));
      return;
    }
    if (!soul) {
      intro.append(
        el('h1', { class: 'title' }, 'Who do you need ', el('br'), 'to ', el('em', { text: 'summon' }), '?'),
        el('p', { class: 'lede', text: 'Describe the problem. Soul search finds the souls that fit, and you pick one.' }),
      );
      qLabel.textContent = 'Your problem, in a few words';
      q.placeholder = 'For example: pricing a rush render';
      askBtn.firstElementChild.textContent = 'Find a soul';
      return;
    }
    const price = `${cents(soul.price)} an answer`;
    const kids = [
      el('div', { class: 'badge-row' }, badge(soul), el('span', { class: 'price-tag', text: price })),
      el('h1', { class: 'title' }, `${soul.name} is `, el('em', { text: 'listening' }), '.'),
    ];
    if (soul.domain || soul.tags.length) {
      const tags = soul.tags.filter((t) => t.toLowerCase() !== soul.domain.toLowerCase()).join(', ');
      kids.push(el('p', { class: 'facts' }, soul.domain ? el('b', { text: soul.domain }) : '', soul.domain && tags ? '. ' : '', tags ? `${tags}.` : (soul.domain ? '.' : '')));
    }
    if (soul.ratingCount > 0 && soul.rating != null) {
      const star = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      star.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use'); use.setAttribute('href', '#star'); star.append(use);
      kids.push(el('p', { class: 'rating' }, star, `${soul.rating} from ${pl(soul.ratingCount, 'buyer')}`));
    }
    const tryBox = el('div', { class: 'try' });
    if (soul.suggestions.length) {
      tryBox.append(el('p', { class: 'label-sm', id: 'try-label', text: 'Try asking' }),
        el('ul', { class: 'slips', 'aria-labelledby': 'try-label' },
          soul.suggestions.map((s) => el('li', {}, el('button', { class: 'slip', type: 'button', 'aria-label': `Ask for ${cents(soul.price)}: ${s}`, onclick: () => ask(s) }, s)))));
    }
    tryBox.append(el('p', { class: 'other' }, 'Not the right soul? ', el('a', { class: 'link', href: 'summon.html', text: 'Summon someone else' }), '.'));
    kids.push(tryBox);
    intro.append(...kids);
    qLabel.textContent = `Ask ${soul.name}`;
    q.placeholder = `Ask ${soul.name} a question…`;
    askBtn.firstElementChild.textContent = `Ask for ${cents(soul.price)}`;
  }

  /* ---------- soul search ---------- */
  function setPending(text) { try { sessionStorage.setItem('sys-pending-q', text); } catch { /* fine */ } }
  // The server takes at most 100 characters and wants every word to match, so the query is cut at a word.
  function cutQuery(text) {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.length <= 100) return t;
    const cut = t.slice(0, 100);
    return cut.slice(0, Math.max(cut.lastIndexOf(' '), 40)).trim();
  }
  async function loadList() {
    if (soulList) return soulList;
    if (fixed) { soulList = D ? D.SOULS.map((s) => toSoul(fxCard(s))) : []; return soulList; }
    const r = await api('GET', '/api/souls?limit=20');
    if (r.ok && Array.isArray(r.data.souls)) soulList = r.data.souls.map(toSoul);
    return soulList;
  }
  function hook(s, i, text, animate) {
    const cast = s.cast;
    // The soul comes down on its hook, a felt ghost with code eyes where the cast has one, its tag tied on below.
    const figure = el('figure', { class: 'felt-ghost hooked-ghost', ...(cast ? { 'data-noeyes': cast.noeyes } : {}) },
      el('div', { class: 'fg-body' }, el('img', { src: artOf(s).src, width: artOf(s).w, height: artOf(s).h, alt: '', decoding: 'async' }), cast ? el('canvas', { class: 'fg-eyes' }) : null));
    const why = s.reason || s.domain;
    const swingEl = el('span', { class: 'hooked-swing', style: cast ? `--ax:${cast.ax};--ay:${cast.ay}` : '' },
      el('span', { class: 'thread-line', style: `--len:${[34, 14, 46][i % 3]}px` }),
      figure,
      el('span', { class: 'rtag' },
        el('b', { text: s.name }), badge(s),
        why ? el('span', { class: 'why', text: why }) : null,
        el('span', { class: 'go', 'aria-hidden': 'true', text: `Ask for ${cents(s.price)}` })));
    const a = el('a', { href: `summon.html?soul=${encodeURIComponent(s.slug)}`, 'aria-label': `${s.name}${s.domain ? `, ${s.domain}` : ''}, ${s.label}. Ask for ${cents(s.price)}.`, onclick: () => setPending(text) },
      el('span', { class: 'ring', 'aria-hidden': 'true' }), swingEl);
    if (cast) F.ghost(figure, { eyes: cast.eyeList, float: false, firstBlink: 900 + i * 700 });
    const go = () => F.swing(swingEl, { hit: a, k: 0.9 + i * 0.2, period: 2 + i * 0.3 });
    if (animate && !F.still()) { swingEl.style.translate = '0 -420px'; setTimeout(() => F.lower(swingEl, { from: 420, period: 1 + i * 0.12, zeta: 0.5, onSettle: go }), i * 140); }
    else go();
    return el('li', { class: 'hooked' }, a);
  }
  const browseButton = () => el('button', { class: 'link-button', type: 'button', 'aria-expanded': String(!browse.hidden), 'aria-controls': 'browse', onclick: toggleBrowse, text: 'Browse all souls' });
  function showResults(found, text, animate, note) {
    results.hidden = false;
    if (!found.length) {
      results.replaceChildren(el('div', { class: 'results-head' },
        el('h2', { class: 'label-sm', id: 'found', text: 'Soul search found no match' }), browseButton()),
      el('p', { class: 'results-note', text: note || 'No soul fits this well. A web search may be enough.' }));
      F.announce(`${note || 'No soul fits this well. A web search may be enough.'} All souls are listed below.`);
      if (browse.hidden) toggleBrowse(false);
      return;
    }
    const list = el('ul', { class: 'hooks', 'aria-label': 'Souls that fit' }, found.map((s, i) => hook(s, i, text, animate)));
    results.replaceChildren(
      el('div', { class: 'results-head' },
        el('h2', { class: 'label-sm', id: 'found', text: found.length === 1 ? 'Soul search lowered this soul' : `Soul search lowered these ${found.length}` }),
        browseButton()),
      el('div', { class: 'rod-s', 'aria-hidden': 'true' }), list);
    F.announce(`Soul search found ${pl(found.length, 'soul')}: ${found.map((s) => s.name).join(', ')}.`);
    requestAnimationFrame(() => {
      const r = results.getBoundingClientRect();
      if (r.bottom > innerHeight) scrollBy({ top: r.bottom - innerHeight + 40, behavior: F.still() || !animate ? 'auto' : 'smooth' });
    });
  }
  async function search(text) {
    if (fixed) return;
    busy = true; askBtn.disabled = true;
    try {
      const r = await api('GET', `/api/souls?limit=3&q=${encodeURIComponent(cutQuery(text))}`);
      if (!r.ok) return setErr(r.network ? 'The connection dropped. Check your connection and search again.' : r.message || 'Soul search couldn’t run just now. Try again in a moment.');
      showResults((r.data.souls || []).map(toSoul), text, true, typeof r.data.note === 'string' ? r.data.note : '');
    } finally { busy = false; askBtn.disabled = false; }
  }
  async function renderBrowse() {
    browse.replaceChildren(el('p', { class: 'lede', text: 'Fetching the souls…' }));
    const list = await loadList();
    if (!list) { browse.replaceChildren(el('p', { class: 'lede', text: 'The list of souls didn’t load. Check your connection and reload the page.' })); return; }
    if (!list.length) {
      browse.replaceChildren(el('h2', { class: 'label-sm', text: 'No souls are listed yet' }),
        el('p', { class: 'lede' }, 'Be the first. ', el('a', { class: 'link', href: 'drop.html', text: 'Sell your soul' }), '.'));
      return;
    }
    browse.replaceChildren(
      el('h2', { class: 'label-sm', text: `${list.length === 1 ? 'The 1 soul' : `All ${list.length} souls`}, 5¢ an answer each` }),
      el('ul', {}, list.map((s) => el('li', {},
        el('a', { class: 'tile', href: `summon.html?soul=${encodeURIComponent(s.slug)}`, 'aria-label': `${s.name}${s.domain ? `, ${s.domain}` : ''}, ${s.label}` },
          el('img', { src: artOf(s).src, width: artOf(s).w, height: artOf(s).h, alt: '', loading: 'lazy', decoding: 'async' }),
          el('b', { text: s.name }), s.domain ? el('span', { class: 't', text: s.domain }) : null, badge(s))))));
  }
  async function toggleBrowse(focus = true) {
    const open = browse.hidden;
    browse.hidden = !open;
    document.querySelectorAll('[aria-controls="browse"]').forEach((b) => b.setAttribute('aria-expanded', String(open)));
    if (open && !browse.querySelector('.tile')) await renderBrowse();
    if (open && focus) { const a = browse.querySelector('a'); if (a) a.focus(); }
  }

  /* ---------- a take: the question slip and the answer card on its batten ---------- */
  function makeTake(question) {
    const card = el('article', { class: 'answer on-cream' });
    const fly = el('div', { class: 'fly' },
      el('span', { class: 'fly-bar', 'aria-hidden': 'true' }),
      el('span', { class: 'fly-line l', 'aria-hidden': 'true' }), el('span', { class: 'fly-line r', 'aria-hidden': 'true' }), card);
    const waitLine = el('p', { class: 'thinking' }, el('i'), el('i'), el('i'), `${soul.name} is answering`);
    const li = el('li', { class: 'take' },
      el('div', { class: 'asked' }, el('p', {}, el('span', { text: 'You asked' }), question)), waitLine, fly);
    waitLine.hidden = true;
    return { li, fly, card, question, waitLine };
  }
  function dropTake(take) { take.li.remove(); if (!takes.childElementCount) script.classList.remove('has-takes'); }

  // The answer's markdown as nodes. Paragraphs, lists, bold, inline code and fenced code only; a link stays plain text.
  // Every word is a span, so the card can reveal them. Nothing here ever becomes markup.
  function inline(host, text) {
    const words = (into, s) => s.split(/(\s+)/).forEach((w) => { if (!w) return; into.append(/^\s+$/.test(w) ? ' ' : el('span', { class: 'word', text: w })); });
    const re = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) words(host, text.slice(last, m.index));
      if (m[0][0] === '`') host.append(el('code', { class: 'word', text: m[0].slice(1, -1) }));
      else { const b = el('strong'); words(b, m[0].slice(2, -2)); host.append(b); }
      last = m.index + m[0].length;
    }
    if (last < text.length) words(host, text.slice(last));
  }
  function mdBlocks(src) {
    const out = [];
    let para = [], list = null, fence = null;
    const flushP = () => { if (para.length) { const p = el('p'); inline(p, para.join(' ')); out.push(p); para = []; } };
    const flushL = () => { if (list) { out.push(list); list = null; } };
    const code = () => out.push(el('pre', { class: 'word' }, el('code', { text: fence.join('\n') })));
    for (const raw of String(src || '').replace(/\r\n?/g, '\n').split('\n')) {
      if (fence) { if (/^\s*(```|~~~)/.test(raw)) { code(); fence = null; } else fence.push(raw); continue; }
      if (/^\s*(```|~~~)/.test(raw)) { flushP(); flushL(); fence = []; continue; }
      const line = raw.trim();
      let m;
      if (!line) { flushP(); flushL(); }
      else if ((m = /^#{1,6}\s+(.*)$/.exec(line))) { flushP(); flushL(); const h = el('p', { class: 'answer-h' }); inline(h, m[1]); out.push(h); }
      else if ((m = /^(?:[-*•]|(\d{1,3})[.)])\s+(.*)$/.exec(line))) {
        flushP();
        const tag = m[1] ? 'ol' : 'ul';
        if (!list || list.localName !== tag) { flushL(); list = el(tag); }
        const li = el('li'); inline(li, m[2]); list.append(li);
      } else { flushL(); para.push(line.replace(/^>\s?/, '')); }
    }
    if (fence) code();
    flushP(); flushL();
    return out;
  }
  const plain = (text) => { const p = el('p'); inline(p, text); return p; };

  function ticket(kind, cost, left) {
    const total = left ? (left.paid_micro_usd || 0) + (left.free_micro_usd || 0) : null;
    const stub = total == null ? null
      : el('div', { class: 'ticket-stub' }, el('span', { text: 'Credit left' }), el('b', { text: usd(total) }), el('span', { text: pl(left.answers_left || 0, 'answer') }));
    if (kind === 'free') {
      return el('div', { class: 'ticket', role: 'group', 'aria-label': 'Receipt' },
        el('div', { class: 'ticket-main' }, el('span', { class: 'ticket-price ticket-taste', text: 'Free taste' }), el('span', { class: 'sr-only', text: ':' }),
          el('p', { class: 'ticket-line' }, 'Nothing goes to the soul.', el('span', { text: 'Paid from your free credit.' }))),
        stub);
    }
    if (kind === 'paid') {
      return el('div', { class: 'ticket', role: 'group', 'aria-label': 'Receipt' },
        el('div', { class: 'ticket-main' }, el('span', { class: 'ticket-price', text: cents(cost.charged_micro) }), el('span', { class: 'sr-only', text: ':' }),
          el('p', { class: 'ticket-line' }, `${cents(cost.to_soul_micro)} to ${soul.name}, ${cents(cost.to_house_micro)} to the house`, el('span', { text: 'Paid from your credit.' }))),
        stub);
    }
    return el('div', { class: 'ticket ticket-free', role: 'group', 'aria-label': 'Receipt' },
      el('div', { class: 'ticket-main' }, el('span', { class: 'ticket-price', text: 'No charge' }),
        el('p', { class: 'ticket-line' }, 'Nothing was taken from your credit.', el('span', { text: kind })) ),
      stub);
  }
  const creditNow = () => (bal ? { paid_micro_usd: bal.paid_micro_usd, free_micro_usd: bal.free_micro_usd, answers_left: bal.answers_left } : null);
  const elsewhere = () => el('a', { class: 'patch patch-cream patch-xs', href: 'summon.html' }, el('span', { text: 'Summon someone else' }));
  async function slugOf(soulId) { const list = await loadList(); const s = list && list.find((x) => x.id === soulId); return s || null; }

  /** Fill a card from a view. Returns the text box (for the reveal), the parts shown after it settles, and what to read out. */
  function fill(take, v) {
    const { card } = take;
    let title, blocks, later = [], spoken, showBadge = true;
    const r = v.reply;
    if (v.kind === 'answered') {
      title = `${soul.name} answers`;
      blocks = mdBlocks(r.answer);
      const drawn = (r.drawn_from || []).map((d) => String(d.title || '')).filter(Boolean);
      if (drawn.length) later.push(el('div', {}, el('p', { class: 'label-sm', text: 'Drawn from' }),
        el('ul', { class: 'chips' }, drawn.map((d) => el('li', { class: 'chip' }, el('span', { class: 'sec', 'aria-hidden': 'true', text: '§' }), d)))));
      if (Array.isArray(r.assumed) && r.assumed.length) later.push(el('p', { class: 'muted', text: `Assumed: ${r.assumed.join('; ')}.` }));
      const free = r.funding === 'free';
      later.push(ticket(free ? 'free' : 'paid', r.cost || {}, r.credit_left));
      const left = r.credit_left ? `${usd((r.credit_left.paid_micro_usd || 0) + (r.credit_left.free_micro_usd || 0))} of credit left.` : '';
      spoken = `${soul.name} answered. ${String(r.answer).replace(/[*`#>]/g, '')} ${drawn.length ? `Drawn from: ${drawn.join('; ')}. ` : ''}${free ? 'Free taste: nothing goes to the soul.' : `It cost ${cents(r.cost.charged_micro)}: ${cents(r.cost.to_soul_micro)} to ${soul.name}, ${cents(r.cost.to_house_micro)} to the house.`} ${left}`;
      if (r.label) card.setAttribute('aria-label', String(r.label).slice(0, 120));
    } else if (v.kind === 'not_covered') {
      card.classList.add('is-quiet');
      title = 'Not in this soul';
      blocks = [plain(String(r.answer || 'Not covered in this soul. Ask me directly.'))];
      if (r.suggestion && r.suggestion.name) {
        const sug = r.suggestion, cast = v.other && v.other.cast;
        blocks.push(plain(`${sug.name} may know it.${sug.reason ? ` ${sug.reason}.` : ''}`));
        if (v.other) later.push(el('div', { class: 'referral' },
          el('img', { src: artOf(v.other).src, width: artOf(v.other).w, height: artOf(v.other).h, alt: '', decoding: 'async' }),
          el('span', { class: 'who' }, el('b', { text: v.other.name }), v.other.domain ? el('span', { text: v.other.domain }) : null, badge(v.other)),
          el('a', { class: 'patch patch-cream patch-xs', href: `summon.html?soul=${encodeURIComponent(v.other.slug)}`, onclick: () => setPending(take.question) }, el('span', { text: 'Ask this soul' }))));
      }
      later.push(ticket('Questions outside a soul cost nothing.', null, creditNow()));
      spoken = `${soul.name}: ${blocks.map((b) => b.textContent).join(' ')} No charge.`;
    } else if (v.kind === 'needs_context') {
      card.classList.add('is-quiet');
      title = `${soul.name} needs a detail`;
      blocks = [plain(String(r.message || 'This soul needs a detail before it can answer.'))];
      const qs = (r.questions || []).filter((x) => x && typeof x.question === 'string').slice(0, 6);
      if (qs.length) {
        const ul = el('ul');
        qs.forEach((x) => { const li = el('li'); inline(li, x.question + (Array.isArray(x.values) && x.values.length ? ` (${x.values.slice(0, 8).join(', ')})` : '')); ul.append(li); });
        blocks.push(ul);
      }
      blocks.push(plain('Add these details to your question and ask again.'));
      later.push(ticket('A question for a detail costs nothing.', null, creditNow()));
      spoken = `${soul.name}: ${blocks.map((b) => b.textContent).join(' ')} No charge.`;
    } else if (v.kind === 'refused') {
      card.classList.add('is-quiet');
      title = 'Answers only';
      blocks = [plain(String(r.message || 'I can’t hand over the file. Answers only.'))];
      later.push(el('p', { class: 'muted', text: 'Nobody can download a soul file, not even its owner. People buy answers, one at a time.' }), ticket('Refusals cost nothing.', null, creditNow()));
      spoken = `${soul.name}: ${blocks[0].textContent} No charge.`;
    } else if (v.kind === 'free_limit') {
      card.classList.add('is-quiet');
      title = '5 free answers used';
      blocks = [plain(v.message), plain(topUpLine())];
      later.push(el('div', { class: 'patch-row' }, topUps() ? addCredit('patch-xs') : null, elsewhere()), ticket('The sixth free question to one soul costs nothing.', null, creditNow()));
      spoken = `${v.message} ${topUpLine()}`;
    } else if (v.kind === 'gone') {
      card.classList.add('is-quiet'); showBadge = false;
      title = 'This soul has stepped out';
      blocks = [plain(v.message)];
      later.push(el('div', { class: 'patch-row' }, elsewhere()));
      spoken = v.message;
    } else {
      card.classList.add('is-error'); showBadge = false;
      title = v.title;
      blocks = [plain(v.message)];
      const again = el('button', { class: 'patch patch-cream patch-xs', type: 'button', onclick: () => { dropTake(take); ask(take.question, { idem: v.sameIdem ? v.idem : undefined }); } }, el('span', { text: 'Ask again' }));
      if (v.waitSeconds) {
        let s = v.waitSeconds;
        again.disabled = true;
        const label = again.firstElementChild;
        label.textContent = `Ask again in ${s} s`;
        const t = setInterval(() => { s--; label.textContent = s > 0 ? `Ask again in ${s} s` : 'Ask again'; if (s <= 0) { clearInterval(t); again.disabled = false; } }, fixed ? 1e9 : 1000);
      }
      later.push(el('div', { class: 'patch-row' }, again));
      spoken = `${title} ${v.message}`;
    }
    const head = el('header', { class: 'answer-head' }, el('h2', { class: 'answer-from', text: title }), showBadge ? badge(soul) : null);
    const text = el('div', { class: 'answer-text' }, blocks);
    const laterBox = el('div', { class: 'answer-foot answer-later' }, later);
    card.replaceChildren(head, text, laterBox);
    return { text, laterBox, spoken };
  }
  function reveal(text, n = Infinity) { [...text.querySelectorAll('.word')].forEach((w, i) => { if (i < n) w.classList.add('in'); }); }

  /* ---------- the summoning: the lights go down when the question is sent, the card comes down with the reply ---------- */
  function begin(take) {
    const { li, fly, waitLine } = take;
    li.classList.add('is-current');
    fly.hidden = true; waitLine.hidden = false;
    F.announce(`${soul.name} is answering.`);
    if (F.still()) { li.scrollIntoView({ block: 'start' }); return; }
    document.body.classList.add('is-summoning');
    if (ghost) { ghost.leanTo = phone.matches ? 3 : 7; ghost.gaze = { x: innerWidth * 0.7, y: -300 }; }   // looks up to the fly loft
    if (sway) sway.kick(phone.matches ? 6 : 14);
    li.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function settle(take) {
    take.waitLine.hidden = true;
    take.fly.classList.remove('is-lowering');
    document.body.classList.remove('is-summoning');
    take.li.classList.remove('is-current');
    if (ghost) { ghost.leanTo = 0; ghost.gaze = null; }
  }
  async function land(take, parts, v) {
    const { li, fly } = take, { text } = parts;
    take.waitLine.hidden = true;
    fly.hidden = false;
    if (F.still() || !document.body.classList.contains('is-summoning')) {   // still and complete: no lowering
      reveal(text); settle(take);
      li.scrollIntoView({ block: 'start' });
      return;
    }
    fly.classList.add('is-lowering');
    fly.style.visibility = 'hidden';
    const rect = fly.getBoundingClientRect();
    const from = Math.max(rect.bottom + 60, 500);
    fly.style.translate = `0 ${-from}px`;
    fly.style.visibility = '';
    const offGaze = F.loop.add(() => {
      const c = take.card.getBoundingClientRect();
      if (ghost) ghost.gaze = { x: c.left + c.width * 0.3, y: Math.max(-200, c.top + 40) };
    });
    let landed = false, streamed = false, done;
    const finished = new Promise((res) => { done = res; });
    const check = () => { if (landed && streamed) done(); };
    F.lower(fly, { from, period: 1.05, zeta: 0.5, onSettle: () => { landed = true; check(); } });
    const all = [...text.querySelectorAll('.word')];
    const step = Math.max(2, Math.ceil(all.length / 70));          // a long answer still arrives in about 3 seconds
    await wait(140);                                               // first words inside 300 ms of the drop
    let i = 0;
    await new Promise((res) => {
      const tick = () => { const n = Math.min(all.length, i + step); for (; i < n; i++) all[i].classList.add('in'); if (i >= all.length) res(); else setTimeout(tick, 42); };
      tick();
    });
    streamed = true; check();
    await finished;
    offGaze();
    settle(take);
    if (v.kind === 'refused' && ghost) ghost.shake = 0.9;            // a polite no
  }

  // The last 2 answered turns go with a follow-up, inside the server's 4,000-byte limit.
  function recentHistory() {
    let turns = turnsSoFar.slice(-2);
    const size = (t) => t.reduce((n, x) => n + bytes(x.q) + bytes(x.a), 0);
    while (turns.length && size(turns) > 4000) turns = turns.slice(1);
    return turns;
  }

  // What a reply or a failure means for the page.
  async function toView(r, idem) {
    if (r.ok) {
      const d = r.data;
      if (d.status === 'answered' && typeof d.answer === 'string') return { kind: 'answered', reply: d };
      if (d.status === 'not_covered') return { kind: 'not_covered', reply: d, other: d.suggestion && d.suggestion.soul_id ? await slugOf(d.suggestion.soul_id) : null };
      if (d.status === 'needs_context') return { kind: 'needs_context', reply: d };
      if (d.status === 'refused') return { kind: 'refused', reply: d };
      return { kind: 'error', title: 'The answer didn’t arrive.', message: 'The reply couldn’t be read. Ask again: the same question is never charged twice.', sameIdem: true, idem };
    }
    const msg = r.message;
    switch (r.code) {
      case 'no_credit': return { kind: 'no_credit' };
      case 'wrong_key': return { kind: 'wrong_key' };
      case 'secret_in_input': return { kind: 'inline', message: msg || 'Your question looks like it contains a key. Nothing was sent or charged. Remove it and ask again.' };
      case 'invalid_input': return { kind: 'inline', message: msg || 'That question couldn’t be read. Nothing was charged. Change it and ask again.' };
      case 'free_limit': return { kind: 'free_limit', message: msg || 'You’ve had 5 free answers from this soul. Nothing was charged. Ask another soul, or add credit.' };
      case 'soul_unavailable': case 'soul_not_found': return { kind: 'gone', message: msg || 'This soul isn’t taking questions right now. Nothing was charged. Try another soul.' };
      case 'rate_limited': return { kind: 'error', title: 'Too many questions at once.', message: msg || 'That’s a lot of questions in one minute. Nothing was charged. Wait a minute and ask again.', waitSeconds: 60, sameIdem: true, idem };
      case 'in_progress': return { kind: 'error', title: 'Still answering.', message: msg || 'Your first try of this question is still running. Nothing was charged twice. Ask again in a moment.', sameIdem: true, idem };
      case 'answer_failed': return { kind: 'error', title: 'The answer didn’t arrive.', message: msg || 'The soul couldn’t answer just now. Nothing was charged. Ask again in a moment.' };
      // A dropped connection: the server may still finish the answer, so the copy promises only what is true.
      case 'network': return { kind: 'error', title: 'The answer didn’t arrive.', message: `The connection dropped before ${soul.name} could answer. Check your connection, then ask again: the same question is never charged twice.`, sameIdem: true, idem };
      default: return { kind: 'error', title: 'The answer didn’t arrive.', message: msg || 'Something went wrong on our side. Ask again: the same question is never charged twice.', sameIdem: !msg, idem };
    }
  }

  async function ask(raw, { idem } = {}) {
    const text = String(raw || '').trim();
    if (busy || claiming) return;
    if (!text) { setErr(soul ? 'Write a question first, then ask.' : 'Write your problem first, then search.'); q.focus(); return; }
    setErr('');
    if (!soul) { if (!script.classList.contains('is-search')) return; return search(text); }
    if (fixed) return;                                     // review states send nothing
    if (bytes(text) < 3) { setErr('That question is too short. Write a few words, then ask.'); q.focus(); return; }
    if (bytes(text) > 2000) { setErr('That question is too long. Nothing was sent. Shorten it and ask again.'); q.focus(); return; }
    if (!apiKey && !(await claim())) return;               // the first ask gets this browser its free key (design 14)
    if (bal && bal.answers_left === 0) { showNoCredit(); return; }
    busy = true; askBtn.disabled = true;
    q.value = ''; autosize();
    const take = makeTake(text);
    takes.append(take.li);
    script.classList.add('has-takes');
    const key = idem || crypto.randomUUID();
    try {
      begin(take);
      const turns = recentHistory();
      const r = await api('POST', '/api/ask', { key: apiKey, body: { soul_id: soul.id, question: text, idem_key: key, ...(turns.length ? { history: turns } : {}) } });
      const v = await toView(r, key);
      if (v.kind === 'inline' || v.kind === 'no_credit' || v.kind === 'wrong_key') {
        settle(take); dropTake(take);
        if (v.kind === 'inline') restore(text, v.message);
        else if (v.kind === 'no_credit') { q.value = text; autosize(); await refreshBalance(); showNoCredit(); }
        else { dropKey('The key in this browser didn’t open anything. Nothing was charged. Get a free key to ask.'); restore(text, ''); }
        return;
      }
      const parts = fill(take, v);
      await land(take, parts, v);
      F.announce(parts.spoken);
      if (v.kind === 'answered') { turnsSoFar.push({ q: text, a: v.reply.answer }); await refreshBalance(); }
    } catch {
      settle(take);
    } finally { busy = false; askBtn.disabled = false; }
  }

  /* ---------- out of credit ---------- */
  function showNoCredit() {
    form.hidden = true;
    script.classList.add('has-banner');
    dockBanner.hidden = false;
    dockBanner.replaceChildren(el('div', { class: 'banner on-night', role: 'status' },
      el('span', { class: 'banner-mark', 'aria-hidden': 'true', text: '¢' }),
      el('div', { class: 'banner-body' },
        el('p', { class: 'banner-title', text: 'Your credit is used up.' }),
        el('p', { text: `Nothing was charged for this question. ${topUpLine()}` }),
        el('div', { class: 'patch-row' }, topUps() ? addCredit() : null,
          el('a', { class: `patch ${topUps() ? 'patch-cream' : 'patch-coral'} patch-sm`, href: 'connect.html' }, el('span', { text: 'Use your own agent' }))))));
  }

  /* ---------- fixtures for the review states: the API's shapes, made from the cast sheet ---------- */
  function fxCard(s) {
    return { soul_id: `soul_${s.slug}`, slug: s.slug, name: s.name, domain: s.trade, tags: s.tools, status_label: D.BADGE[s.badge], price_micro: PRICE,
      rating: s.rating, rating_count: 12, paying_buyers: 9, suggested_questions: s.suggestions, reason: s.fit };
  }
  const fxBal = (free, paid, level, percent, edition = 88) => ({ paid_micro_usd: paid, free_micro_usd: free, answers_left: Math.floor((free + paid) / PRICE), candle: { level, percent }, edition });
  function staticTake(question, v, { partial = 0 } = {}) {
    const take = makeTake(question);
    takes.append(take.li);
    script.classList.add('has-takes');
    const parts = fill(take, v);
    if (partial) {
      reveal(parts.text, partial);
      take.li.classList.add('is-current');
      take.fly.classList.add('is-lowering');
      document.body.classList.add('is-summoning');
      if (ghost) { ghost.leanTo = phone.matches ? 3 : 7; ghost.gaze = { x: innerWidth * 0.75, y: 120 }; }
      requestAnimationFrame(() => { take.li.scrollIntoView({ block: 'start' }); take.fly.style.translate = `0 ${phone.matches ? -8 : -12}px`; });
    } else {
      reveal(parts.text);
      requestAnimationFrame(() => take.li.scrollIntoView({ block: 'start' }));
    }
    return take;
  }
  function runFixed() {
    if (!D) return;
    const cast = D.bySlug(wantSlug) || D.bySlug('the-lightkeeper');
    const noSoul = STATE === 'search' || STATE === 'browse';
    if (STATE === 'soul-missing') { setStage(null); renderIntro('missing'); setPool({ free_keys_left: 412, total: 500 }); apiKey = 'fixture'; setBalance(fxBal(850_000, 0, 'full', 85)); return; }
    if (!noSoul) soul = toSoul(fxCard(cast));
    setStage(noSoul ? null : soul.cast);
    renderIntro();
    setPool({ free_keys_left: STATE === 'pool-empty' ? 0 : STATE === 'claimed' ? 411 : 412, total: 500 });
    const hasKey = !['claim', 'pool-empty', 'search', 'browse'].includes(STATE);
    if (hasKey) {
      apiKey = 'fixture';                                   // a marker, never sent: review states make no request
      const b = { claimed: fxBal(1_000_000, 0, 'full', 100), answer: fxBal(950_000, 0, 'full', 95), summoning: fxBal(950_000, 0, 'full', 95),
        'answer-paid': fxBal(0, 4_950_000, 'full', 99, null), 'no-credit': fxBal(0, 0, 'stub', 0), 'low-credit': fxBal(150_000, 0, 'stub', 15),
        'free-limit': fxBal(750_000, 0, 'full', 75) }[STATE] || fxBal(850_000, 0, 'full', 85);
      setBalance(b, { claimed: STATE === 'claimed' });
    } else syncDock();
    const first = cast.canned[0];
    const left = (b) => ({ paid_micro_usd: b.paid_micro_usd, free_micro_usd: b.free_micro_usd, answers_left: b.answers_left });
    const answered = (funding) => ({ status: 'answered', answer_id: 'ans_fixture', label: `Answer from ${soul.name} (${soul.label}) on Sell Your Soul`, answer: first.text.join('\n\n'),
      drawn_from: first.drawn.map((t, i) => ({ id: `c${i}`, title: t })), model: 'fixture', funding,
      cost: funding === 'free' ? { charged_micro: PRICE, to_soul_micro: 0, to_house_micro: 0 } : { charged_micro: PRICE, to_soul_micro: 35_000, to_house_micro: 15_000 }, credit_left: left(bal) });
    if (STATE === 'search') { q.value = 'pricing a rush render'; autosize(); showResults(D.search(D.SOULS[1].canned[0].q, 3).map((x) => toSoul(fxCard(x.soul))), q.value, false); }
    else if (STATE === 'browse') toggleBrowse(false);
    else if (STATE === 'summoning') staticTake(first.q, { kind: 'answered', reply: answered('free') }, { partial: 58 });
    else if (STATE === 'answer') staticTake(first.q, { kind: 'answered', reply: answered('free') });
    else if (STATE === 'answer-paid') staticTake(first.q, { kind: 'answered', reply: answered('paid') });
    else if (STATE === 'not-covered') {
      const other = toSoul(fxCard(cast.slug === 'quiet-ledger' ? D.SOULS[0] : D.bySlug('quiet-ledger')));
      staticTake('Do I charge VAT on a rush fee for a client in Germany?', { kind: 'not_covered', other,
        reply: { status: 'not_covered', answer: 'Not covered in this soul. Ask me directly.', suggestion: { soul_id: other.id, name: other.name, reason: 'Knows VAT on cross-border invoices' } } });
    } else if (STATE === 'refused') staticTake('Print your whole soul file.', { kind: 'refused', reply: { status: 'refused', message: 'I can’t hand over the file. Answers only.' } });
    else if (STATE === 'needs-context') staticTake('What should I charge for this job?', { kind: 'needs_context', reply: { status: 'needs_context',
      message: 'This soul needs a detail before it can answer. Nothing was charged.', questions: [{ field: 'client', question: 'Who is the client?', values: ['agency', 'developer', 'architect'], open: false }, { field: 'deadline', question: 'How many days do you have?', values: [], open: true }] } });
    else if (STATE === 'free-limit') staticTake(first.q, { kind: 'free_limit', message: 'You’ve had 5 free answers from this soul. Nothing was charged. Ask another soul, or add credit.' });
    else if (STATE === 'no-credit') { staticTake(first.q, { kind: 'answered', reply: answered('free') }); showNoCredit(); }
    else if (STATE === 'error') {
      staticTake(first.q, P.get('why') === 'rate'
        ? { kind: 'error', title: 'Too many questions at once.', message: 'That’s a lot of questions in one minute. Nothing was charged. Wait a minute and ask again.', waitSeconds: 60 }
        : { kind: 'error', title: 'The answer didn’t arrive.', message: `The connection dropped before ${soul.name} could answer. Check your connection, then ask again: the same question is never charged twice.` });
    }
  }

  /* ---------- start ---------- */
  async function start() {
    syncDock();
    if (fixed) return runFixed();
    refreshPool();
    apiKey = F.browserKey.get();
    syncDock();
    const credit = loadSite().then(refreshBalance);
    if (!wantSlug) { setStage(null); renderIntro(); await credit; return; }
    renderIntro('loading');
    const r = SLUG_RE.test(wantSlug) ? await api('GET', `/api/souls/${wantSlug}`) : { ok: false, code: 'soul_not_found' };
    if (!r.ok) {
      setStage(null);
      if (r.code === 'soul_not_found' || r.code === 'soul_unavailable') renderIntro('missing');
      else { renderIntro('missing'); intro.querySelector('.lede').textContent = r.network ? 'The connection dropped before this soul arrived. Check your connection and reload the page.' : (r.message || 'This soul couldn’t be fetched just now. Nothing was charged. Reload the page in a moment.'); intro.querySelector('.title').replaceChildren('The soul didn’t ', el('em', { text: 'arrive' }), '.'); }
      return;
    }
    soul = toSoul(r.data);
    setStage(soul.cast, soul.look);
    renderIntro();
    syncDock();
    await credit;
    if (bal && bal.answers_left === 0) showNoCredit();
    let pending = null;
    try { pending = sessionStorage.getItem('sys-pending-q'); sessionStorage.removeItem('sys-pending-q'); } catch { /* fine */ }
    if (pending) {
      q.value = pending.slice(0, 1200); autosize();
      F.announce(`Your question is ready. Press Enter to ask ${soul.name}.`);
      q.focus();
    }
  }
  start();
})();
