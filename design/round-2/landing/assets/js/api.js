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

  /** One free key for this browser: 20 answers of free credit, one per network a day. Keeps the key and returns the reply. */
  async function mintFree(box, onStep = () => {}) {
    const cfg = await site();
    if (!cfg.free_keys || !cfg.turnstile_site_key) {
      throw new ApiError('free_keys_off', 'Free keys aren’t switched on here yet. Nothing was created.');
    }
    onStep('check');
    const token = await turnstileToken(box, cfg.turnstile_site_key);
    onStep('mint');
    const data = await request('POST', '/api/keys/demo', { body: { turnstile_token: token } });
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

  window.SysApi = { key, request, site, mintFree, saveKeyFile, balance, pool, usd, uuid, ApiError };
})();
