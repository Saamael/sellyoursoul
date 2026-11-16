/* The pages' one door to the backend (src/api/). Loaded after felt.js, before a page script.
   The API key lives in this browser's localStorage under one name and goes out only in the
   Authorization header of a same-origin request. It is never put in a URL, a log or the page title.
   Credit lives on the server: this file never computes or stores a balance as the truth.
   Every server error already says what happened and that nothing was charged; pages show it as it comes. */
(() => {
  'use strict';
  const F = window.Felt;
  const KEY = 'sys-api-key-v2';
  // The prototype minted look-alike keys in the browser and kept credit there. Neither opens anything now.
  try { ['sys-demo-api-key-v1', 'sys-demo-credit-v1'].forEach((k) => localStorage.removeItem(k)); } catch { /* fine */ }

  const isApiKey = (k) => typeof k === 'string' && (F ? F.keys.isApiKey(k) : /^sak_[0-9A-Z]{38}$/.test(k));
  let memoryKey = null;                               // private mode: the key lasts for this visit
  const key = {
    get() { try { const k = localStorage.getItem(KEY); if (isApiKey(k)) return k; } catch { /* private mode */ } return isApiKey(memoryKey) ? memoryKey : null; },
    set(k) { if (!isApiKey(k)) return false; memoryKey = k; try { localStorage.setItem(KEY, k); } catch { /* private mode */ } return true; },
    clear() { memoryKey = null; try { localStorage.removeItem(KEY); } catch { /* fine */ } },
  };

  class ApiError extends Error {
    constructor(code, message, status = 0, body = null) { super(message); this.code = code; this.status = status; this.body = body; }
  }
  const NETWORK = 'The connection dropped before the server answered. Nothing was charged. Check your connection and try again.';

  async function request(method, path, { body, auth = false, headers = {}, signal } = {}) {
    const h = { Accept: 'application/json', ...headers };
    if (auth) {
      const k = key.get();
      if (!k) throw new ApiError('no_key', 'This browser has no API key yet. Nothing was charged.');
      h.Authorization = `Bearer ${k}`;
    }
    let payload;
    if (body !== undefined) {
      if (typeof body === 'string' || body instanceof Blob) payload = body;
      else { payload = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
    }
    let res;
    try { res = await fetch(path, { method, headers: h, body: payload, cache: 'no-store', credentials: 'omit', signal }); }
    catch (e) { if (e && e.name === 'AbortError') throw e; throw new ApiError('network', NETWORK); }
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) {
      const e = (data && data.error) || data || {};
      const code = typeof e.code === 'string' ? e.code : (typeof e.error === 'string' ? e.error : 'server_error');
      const message = typeof e.message === 'string' ? e.message : 'Something went wrong on our side. Nothing was charged. Try again in a moment.';
      if (auth && code === 'wrong_key') key.clear();      // a key the server does not know opens nothing; a new one can be minted
      throw new ApiError(code, message, res.status, data);
    }
    return data;
  }

  /* ---------- public settings: MCP address, price, the Turnstile site key ---------- */
  let sitePromise = null;
  function site() {
    if (!sitePromise) {
      sitePromise = request('GET', '/api/site').catch(() => ({
        mcp_url: `${location.origin}/mcp`, price_micro: 50_000, turnstile_site_key: null, free_keys: false,
      }));
    }
    return sitePromise;
  }

  /* ---------- Turnstile: loaded only when someone asks for a free key ---------- */
  const turnstileReady = () => Boolean(window.turnstile && typeof window.turnstile.render === 'function');
  let tsLoad = null;
  function loadTurnstile() {
    // Not just "is there something called turnstile": an element with id="turnstile" is also window.turnstile.
    // That is what broke the free-key button on the setup page ("ts.render is not a function").
    if (turnstileReady()) return Promise.resolve(window.turnstile);
    if (!tsLoad) {
      tsLoad = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.onload = () => (turnstileReady() ? resolve(window.turnstile) : reject(new Error('turnstile')));
        s.onerror = () => { tsLoad = null; reject(new Error('turnstile')); };
        document.head.append(s);
      });
    }
    return tsLoad;
  }

  /** Renders the check into `box` and resolves with a one-time token. Most browsers pass without a click. */
  async function turnstileToken(box, siteKey) {
    let ts;
    try { ts = await loadTurnstile(); }
    catch { throw new ApiError('turnstile_failed', 'We couldn’t load the browser check. Nothing was created. Reload the page and try again.'); }
    box.replaceChildren();
    return new Promise((resolve, reject) => {
      let id = null;
      const done = (fn, v) => { try { if (id !== null) ts.remove(id); } catch { /* gone */ } fn(v); };
      const timer = setTimeout(() => done(reject, new ApiError('turnstile_failed', 'The browser check took too long. Nothing was created. Try again.')), 120_000);
      id = ts.render(box, {
        sitekey: siteKey,
        theme: 'dark',
        appearance: 'interaction-only',
        callback: (token) => { clearTimeout(timer); done(resolve, token); },
        'error-callback': () => { clearTimeout(timer); done(reject, new ApiError('turnstile_failed', 'We couldn’t check this browser. Nothing was created. Reload the page and try again.')); return true; },
        'expired-callback': () => { clearTimeout(timer); done(reject, new ApiError('turnstile_failed', 'The browser check expired. Nothing was created. Try again.')); },
      });
    });
  }

  /* ---------- device mark: so one person gets one free key, even after clearing cookies or changing network ----------
     Computed only inside mintFree (and summon.js's own mint), after the button was pressed, and only when
     GET /api/site says so: `device_mark` computes it without asking; `device_mark_ask` (the EU, the EEA, the UK and
     Switzerland) first asks the visitor with askDeviceCheck, computes it only on a yes and sends it with
     device_consent: true. On a no nothing is read and no key is asked for: there the check is the condition of
     the free candle, and the question says why. The server never sets both.
     It reads how this browser draws and what its screen, language, time zone and hardware report; nothing about
     the network. Only a SHA-256 of all of it leaves the browser, never the readings themselves. */
  const FAIL = '!';                                   // what a probe that throws contributes
  const probe = (fn) => { try { const v = fn(); return v === undefined || v === null ? '' : String(v); } catch { return FAIL; } };
  function canvasProbe() {
    const c = document.createElement('canvas');
    c.width = 240; c.height = 60;
    const g = c.getContext('2d');
    if (!g) return FAIL;
    g.textBaseline = 'top';
    g.font = '16px "Arial", sans-serif';
    g.fillStyle = '#f60'; g.fillRect(100, 1, 62, 20);
    g.fillStyle = '#069'; g.fillText('Sell Your Soul, 20 answers ✨', 2, 15);
    g.fillStyle = 'rgba(102, 204, 0, 0.7)'; g.fillText('Sell Your Soul, 20 answers ✨', 4, 17);
    return c.toDataURL();
  }
  function webglProbe() {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!gl) return 'none';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return `${vendor}|${renderer}`;
  }
  const FONTS = ['Arial', 'Courier New', 'Georgia', 'Times New Roman', 'Verdana', 'Helvetica', 'Segoe UI', 'Roboto', 'Ubuntu', 'Menlo', 'Calibri', 'Tahoma'];
  function fontProbe() {
    const g = document.createElement('canvas').getContext('2d');
    if (!g) return FAIL;
    const text = 'mmmmmmmmmmlli10OQ';
    return FONTS.map((f) => {
      const widths = ['monospace', 'serif', 'sans-serif'].map((base) => { g.font = `72px "${f}", ${base}`; return g.measureText(text).width.toFixed(2); });
      return `${f}:${widths.join(',')}`;
    }).join(';');
  }
  const isPhoneOrTablet = () => {
    try {
      return (navigator.maxTouchPoints || 0) > 0 && /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|PlayBook|BlackBerry|Opera Mini|IEMobile/i.test(navigator.userAgent || '');
    } catch { return false; }
  };
  /** "d:" or "m:" + 64 hex, or null when it cannot be made. */
  async function deviceMark() {
    try {
      const parts = [
        probe(canvasProbe),
        probe(webglProbe),
        probe(() => [screen.width, screen.height, screen.colorDepth, window.devicePixelRatio].join('x')),
        probe(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
        probe(() => (navigator.languages || []).join(',')),
        probe(() => navigator.platform),
        probe(() => navigator.hardwareConcurrency),
        probe(() => navigator.deviceMemory),
        probe(() => navigator.maxTouchPoints),
        probe(fontProbe),
      ];
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('␞')));
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      return `${isPhoneOrTablet() ? 'm' : 'd'}:${hex}`;
    } catch { return null; }
  }

  /** Asks, inside `box`, whether this browser may be checked once. Resolves true (yes) or false (no), then clears
      what it drew. The two answers are the same size and weight: saying no is as easy as saying yes. */
  function askDeviceCheck(box) {
    return new Promise((resolve) => {
      const group = document.createElement('div');
      group.className = 'dc-ask';
      group.setAttribute('role', 'group');
      const line = document.createElement('p');
      line.className = 'dc-line';
      line.id = `dc-line-${uuid()}`;
      line.textContent = 'May we check this browser once? It only protects us from people taking many free candles. Only a scrambled value leaves your browser. Without the check we can’t give a free candle. ';
      const link = document.createElement('a');
      link.className = 'dc-link';
      link.href = 'privacy.html#checks';
      link.textContent = 'What it reads';
      line.append(link);
      group.setAttribute('aria-labelledby', line.id);
      const row = document.createElement('div');
      row.className = 'dc-buttons';
      const button = (text, answer) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'patch patch-cream patch-xs dc-btn';
        const s = document.createElement('span');
        s.textContent = text;
        b.append(s);
        b.addEventListener('click', () => { group.remove(); resolve(answer); });
        return b;
      };
      const yes = button('Yes, check it', true);
      row.append(yes, button('No thanks', false));
      group.append(line, row);
      box.replaceChildren(group);
      try { yes.focus(); } catch { /* not focusable yet */ }
    });
  }

  /** What a page says after a no to the device check. */
  const NO_CHECK = 'No free candle without the check: it only protects us from people taking many. Nothing was read.';

  /** One free key for this browser: 20 answers of free credit, one per network a day. Keeps the key and returns the reply. */
  async function mintFree(box, onStep = () => {}) {
    const cfg = await site();
    if (!cfg.free_keys || !cfg.turnstile_site_key) {
      throw new ApiError('free_keys_off', 'Free keys aren’t switched on here yet. Nothing was created.');
    }
    // Where the page must ask first, the question comes before the browser check, and a no reads nothing.
    let consent = false;
    if (cfg.device_mark !== true && cfg.device_mark_ask === true) {
      onStep('ask');
      consent = await askDeviceCheck(box);
      if (!consent) throw new ApiError('candle_consent', NO_CHECK);
    }
    onStep('check');
    const token = await turnstileToken(box, cfg.turnstile_site_key);
    const mark = cfg.device_mark === true || consent ? await deviceMark() : null;
    onStep('mint');
    const body = { turnstile_token: token };
    if (mark && /^[dm]:[0-9a-f]{64}$/.test(mark)) {
      body.device_mark = mark;
      if (consent) body.device_consent = true;
    }
    const data = await request('POST', '/api/keys/demo', { body });
    key.set(data.api_key);
    const { api_key: _drop, ...rest } = data;            // the page keeps the key in storage, not in the result
    return rest;
  }

  /** The key file, built in the browser from the key it holds. The server never sees the file. False with no key. */
  function saveKeyFile(edition) {
    const k = key.get();
    if (!k) return false;
    const body = [
      '# Sell Your Soul: API key (your summoning candle)',
      '# Anyone who holds this file can spend the credit on this key. Keep it somewhere only you can read.',
      '# We store only a hash of it. Lose it and we can’t show it again.',
      `api_key: ${k}`,
      ...(Number.isInteger(edition) && edition > 0 ? [`edition: Starter No. ${edition} of 500`] : []),
      `mcp: ${location.origin}/mcp`,
      `saved: ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`,
      '',
    ].join('\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'summoning-candle.apikey';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  }

  const balance = () => request('GET', '/api/balance', { auth: true });
  const pool = () => request('GET', '/api/pool');

  /** "$0.85" from micro-dollars, rounded down to the cent so it never shows more than is there. */
  const usd = (micro) => `$${(Math.floor(Math.max(0, micro) / 10_000) / 100).toFixed(2)}`;
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));

  window.SysApi = { key, request, site, mintFree, deviceMark, askDeviceCheck, NO_CHECK, saveKeyFile, balance, pool, usd, uuid, ApiError };
})();
