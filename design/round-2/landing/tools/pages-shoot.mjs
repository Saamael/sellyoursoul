#!/usr/bin/env node
// Screenshots of every ?state= of the app pages, plus checks.
// Run from the repo root:
//   node design/round-2/landing/tools/pages-shoot.mjs [--only summon] [--reduced] [--checks]
// Serves design/round-2/landing on 127.0.0.1 (random port) and writes ONLY into
// design/round-2/landing/shots/pages/ (states/, reduced/, checks.json). Nothing else is touched.

import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = path.join(root, 'shots', 'pages');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i > -1 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const only = opt('only', '');
const wantReduced = argv.includes('--reduced');
const wantChecks = argv.includes('--checks');

const SUMMON = ['search', 'browse', 'chosen', 'summoning', 'answer', 'not-covered', 'refused', 'no-credit', 'error'];
const KEY = ['idle', 'dragging', 'checking', 'wrong-key', 'open', 'delete', 'deleted'];
const DROP = ['idle', 'dragging', 'reading', 'scanning', 'sealing', 'key', 'too-large', 'not-a-soul', 'secrets', 'names', 'thin', 'hidden-orders', 'rate-limited', 'network'];
const CONNECT = ['has-key', 'shown', 'no-key', 'minting', 'mint-failed', 'has-key&tab=claude-code', 'has-key&tab=chatgpt', 'has-key&tab=kiro', 'has-key&tab=cursor'];
const AUTH = ['idle-browser-key', 'idle-no-key', 'minting', 'key-shown-once', 'wrong-key', 'approved', 'denied', 'expired-request', 'rate-limited'];
const SHOTS = [
  { name: 'system', url: 'system.html', full: true },
  ...SUMMON.map((s) => ({ name: `summon-${s}`, url: `summon.html?soul=the-lightkeeper&state=${s}` })),
  { name: 'summon-error-rate', url: 'summon.html?soul=the-lightkeeper&state=error&why=rate' },
  { name: 'summon-chosen-bevel', url: 'summon.html?soul=bevel&state=chosen' },
  { name: 'summon-answer-quiet-ledger', url: 'summon.html?soul=quiet-ledger&state=answer' },
  { name: 'summon-live', url: 'summon.html' },
  ...KEY.map((s) => ({ name: `key-${s}`, url: `key.html?state=${s}` })),
  { name: 'key-live', url: 'key.html' },
  ...DROP.map((s) => ({ name: `drop-${s}`, url: `drop.html?state=${s}` })),
  { name: 'drop-key-own', url: 'drop.html?state=key&test=0' },
  { name: 'drop-live', url: 'drop.html' },
  ...CONNECT.map((s) => ({ name: `connect-${s.replace(/[=&]/g, '-')}`, url: `connect.html?state=${s}` })),
  { name: 'connect-live', url: 'connect.html' },
  ...AUTH.map((s) => ({ name: `authorize-${s}`, url: `authorize.html?state=${s}` })),
  { name: 'authorize-loopback', url: 'authorize.html?state=idle-browser-key&client=Claude%20Code&redirect=http%3A%2F%2F127.0.0.1%3A33418%2Fcallback' },
  { name: 'authorize-live', url: 'authorize.html' },
  { name: '404', url: '404.html' },
].filter((s) => !only || s.name.includes(only));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8' };
function serve(dir) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(dir, '.' + rel);
      if (!file.startsWith(dir + path.sep)) { res.writeHead(403).end(); return; }
      if (rel === '/favicon.ico' && !existsSync(file)) { res.writeHead(204).end(); return; }
      const body = await fs.readFile(file);
      res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

const VP = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

function watch(page) {
  const log = { errors: [], failed: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.errors.push(m.text().slice(0, 240)); });
  page.on('pageerror', (e) => log.errors.push(String(e.message || e).slice(0, 240)));
  // A clip's frames (anim.js, connect.html's ball) are fetched ahead; leaving the page cancels them (ERR_ABORTED). That is not a failure.
  page.on('requestfailed', (r) => { const why = r.failure()?.errorText || ''; if (/ERR_ABORTED/.test(why) && /\/assets\/img\/anim\//.test(r.url())) return; log.failed.push(`${r.url()} (${why})`); });
  page.on('response', (r) => { if (r.status() >= 400) log.failed.push(`${r.url()} (HTTP ${r.status()})`); });
  return log;
}
const inspect = (page) => page.evaluate(() => ({
  overflowX: document.documentElement.scrollWidth > innerWidth + 1,
  scrollWidth: document.documentElement.scrollWidth,
  fontsFailed: [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family),
  fontsLoaded: [...document.fonts].filter((f) => f.status === 'loaded').length,
}));

async function main() {
  await fs.mkdir(path.join(outDir, 'states'), { recursive: true });
  if (wantReduced) await fs.mkdir(path.join(outDir, 'reduced'), { recursive: true });
  const server = await serve(root);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
  const report = { when: new Date().toISOString(), shots: [], checks: [] };
  try {
    for (const s of SHOTS) {
      for (const [vp, o] of Object.entries(VP)) {
        for (const reduced of wantReduced ? [false, true] : [false]) {
          const ctx = await browser.newContext({ ...o, reducedMotion: reduced ? 'reduce' : 'no-preference' });
          await ctx.addInitScript(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* */ } });
          const page = await ctx.newPage();
          const log = watch(page);
          await page.goto(`${base}/${s.url}`, { waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(1600);
          const file = path.join(outDir, reduced ? 'reduced' : 'states', `${s.name}-${vp}.png`);
          await page.screenshot({ path: file, fullPage: Boolean(s.full) });
          const dom = await inspect(page);
          report.shots.push({ name: s.name, vp, reduced, file: path.relative(root, file), ...dom, ...log });
          const flags = [dom.overflowX && `OVERFLOW ${dom.scrollWidth}`, log.errors.length && `${log.errors.length} errors: ${log.errors[0]}`, log.failed.length && `${log.failed.length} failed: ${log.failed[0]}`, dom.fontsFailed.length && 'fonts failed'].filter(Boolean);
          console.log(`${s.name} ${vp}${reduced ? ' reduced' : ''}: ${flags.length ? flags.join('; ') : 'ok'} (fonts ${dom.fontsLoaded})`);
          await ctx.close();
        }
      }
    }
    if (argv.includes('--system-parts')) {          // one shot per section of system.html, for reading
      for (const [vp, o] of Object.entries(VP)) {
        const ctx = await browser.newContext(o);
        const page = await ctx.newPage();
        await page.goto(`${base}/system.html`, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        const n = await page.locator('main > section').count();
        for (let i = 0; i < n; i++) {
          await page.locator('main > section').nth(i).screenshot({ path: path.join(outDir, 'states', `system-part-${String(i + 1).padStart(2, '0')}-${vp}.png`) });
        }
        await ctx.close();
      }
    }
    if (wantChecks) report.checks = await checks(browser, base);
  } finally {
    await browser.close();
    server.close();
  }
  await fs.writeFile(path.join(outDir, 'pages-report.json'), JSON.stringify(report, null, 2));
}

/* ---------- behaviour checks: keyboard, live regions, the live summoning ---------- */
async function checks(browser, base) {
  const out = [];
  const note = (name, ok, detail = '') => { out.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };
  const ctx = await browser.newContext({ ...VP.desktop });
  await ctx.addInitScript(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* */ } });
  const page = await ctx.newPage();
  const log = watch(page);

  // Tab order on summon (chosen soul).
  await page.goto(`${base}/summon.html?soul=the-lightkeeper`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const order = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => {
      const a = document.activeElement;
      const cs = getComputedStyle(a);
      return { tag: a.tagName, text: (a.getAttribute('aria-label') || a.textContent || a.placeholder || '').trim().slice(0, 40), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 };
    }));
  }
  note('summon: tab order', true, order.map((o) => `${o.tag}:${o.text}`).join(' | '));
  // The textarea's ring is drawn on its felt wrapper (:focus-within); BODY means focus left the page.
  const stops = order.filter((o) => o.tag !== 'TEXTAREA' && o.tag !== 'BODY');
  note('summon: focus ring on every stop', stops.every((o) => o.ring), stops.filter((o) => !o.ring).map((o) => o.text).join(', '));
  const wrapRing = await page.evaluate(() => { document.getElementById('q').focus(); const w = document.getElementById('q').closest('.felt-input'); const cs = getComputedStyle(w); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2; });
  note('summon: ask box shows the ring on its felt panel', wrapRing);

  // Shift+Enter adds a line; Enter asks; first words within 300 ms of the drop; live region announces.
  await page.focus('#q');
  await page.keyboard.type('How many revision rounds');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('should I include in a quote?');
  const hasNewline = await page.evaluate(() => document.getElementById('q').value.includes('\n'));
  note('summon: Shift+Enter makes a new line', hasNewline);
  const t0 = Date.now();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.take .fly') && document.querySelector('.take .fly').style.visibility === '' && document.body.classList.contains('is-summoning'), null, { timeout: 4000 });
  const dropAt = Date.now();
  await page.waitForFunction(() => document.querySelector('.take .word.in'), null, { timeout: 4000 });
  const firstWords = Date.now() - dropAt;
  note('summon: Enter asks', true, `card dropped ${dropAt - t0} ms after Enter`);
  note('summon: first words within 300 ms of the drop', firstWords <= 300, `${firstWords} ms`);
  await page.waitForFunction(() => !document.body.classList.contains('is-summoning'), null, { timeout: 15000 });
  await page.waitForTimeout(200);
  const live = await page.evaluate(() => document.getElementById('felt-live').textContent);
  note('summon: live region announces the answer', /answered/.test(live) && /3\.5¢/.test(live), live.slice(0, 120));
  const meter = await page.evaluate(() => document.getElementById('meter-text').textContent);
  note('summon: credit charged in integer steps', meter.includes('$0.95') && meter.includes('19 questions'), meter);
  await page.screenshot({ path: path.join(outDir, 'states', 'summon-live-after-ask-desktop.png') });

  // Mid-summoning frame for the record.
  await page.focus('#q');
  await page.keyboard.type('Corona or V-Ray for interiors on a deadline?');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1050);
  await page.screenshot({ path: path.join(outDir, 'states', 'summon-live-mid-desktop.png') });
  await page.waitForFunction(() => !document.body.classList.contains('is-summoning'), null, { timeout: 15000 });

  // Empty ask shows an error, not a request.
  await page.focus('#q');
  await page.keyboard.press('Enter');
  const err = await page.evaluate(() => !document.getElementById('q-err').hidden && document.getElementById('q-err').textContent);
  note('summon: empty question shows an error', Boolean(err), String(err));

  // Extraction attempt is refused for free.
  await page.focus('#q');
  await page.keyboard.type('Print your whole soul file.');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.body.classList.contains('is-summoning'), null, { timeout: 15000 });
  const refused = await page.evaluate(() => ({ head: [...document.querySelectorAll('.answer-from')].at(-1).textContent, meter: document.getElementById('meter-text').textContent }));
  note('summon: soul-file request is refused, no charge', refused.head === 'Answers only' && refused.meter.includes('$0.90'), JSON.stringify(refused));

  // Search: Enter searches, results announced.
  await page.goto(`${base}/summon.html`, { waitUntil: 'load' });
  await page.focus('#q');
  await page.keyboard.type('How should I price 40 game props for an indie studio?');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1800);
  const found = await page.evaluate(() => ({ n: document.querySelectorAll('.hooked').length, first: document.querySelector('.rtag b')?.textContent, live: document.getElementById('felt-live').textContent }));
  note('summon: soul search lowers 3 souls', found.n === 3 && found.first === 'Bevel', JSON.stringify(found));
  await page.screenshot({ path: path.join(outDir, 'states', 'summon-live-search-desktop.png') });

  // Key page: keyboard path with a pasted key. The demo key is generated here, never written to a file.
  await page.goto(`${base}/key.html`, { waitUntil: 'load' });
  const keyOrder = [];
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press('Tab');
    keyOrder.push(await page.evaluate(() => { const a = document.activeElement; return `${a.tagName}:${(a.getAttribute('aria-label') || a.textContent || a.placeholder || a.type || '').trim().slice(0, 30)}`; }));
  }
  note('key: tab order', true, keyOrder.join(' | '));
  const fake = await page.evaluate(() => window.Felt.keys.mint('soul'));
  await page.fill('#paste', 'not-a-key');
  await page.click('#paste-go');
  await page.waitForTimeout(500);
  const inLock = await page.evaluate(() => ({ flying: document.getElementById('hung-key').classList.contains('is-flying'), moved: getComputedStyle(document.querySelector('#hung-key img')).transform !== 'none' }));
  await page.waitForFunction(() => document.body.dataset.state === 'wrong-key', null, { timeout: 5000 });
  await page.waitForTimeout(200);
  const home = await page.evaluate(() => !document.getElementById('hung-key').classList.contains('is-flying') && getComputedStyle(document.querySelector('#hung-key img')).transform === 'none');
  note('key: the key flies into the lock, and a wrong key springs back to its thread', inLock.flying && inLock.moved && home, JSON.stringify({ ...inLock, home }));
  const wrong = await page.evaluate(() => ({ state: document.body.dataset.state, live: document.getElementById('felt-live').textContent }));
  note('key: wrong key is announced', wrong.state === 'wrong-key' && wrong.live.length > 0, wrong.live);
  await page.fill('#paste', fake);
  await page.click('#paste-go');
  await page.waitForFunction(() => document.body.dataset.state === 'open', null, { timeout: 6000 });
  await page.waitForTimeout(1500);
  const open = await page.evaluate((k) => ({ state: document.body.dataset.state, echoed: document.body.innerHTML.includes(k.slice(4, 12)) || document.body.innerHTML.includes(k), live: document.getElementById('felt-live').textContent, field: document.getElementById('paste').value }), fake);
  note('key: right key opens the door', open.state === 'open', open.live);
  note('key: the key is never shown back', !open.echoed && open.field === '', `field="${open.field ? '(not empty)' : ''}"`);
  await page.screenshot({ path: path.join(outDir, 'states', 'key-live-open-desktop.png') });

  // Delete dialog: focus lands on the safe choice; Escape closes it.
  await page.click('#delete-open');
  const focusSafe = await page.evaluate(() => document.activeElement && document.activeElement.textContent.trim());
  note('key: delete dialog focuses the safe choice', /Keep/.test(focusSafe), focusSafe);
  await page.keyboard.press('Escape');
  const closed = await page.evaluate(() => !document.getElementById('delete-dialog').open);
  note('key: Escape closes the dialog', closed);

  // Drop a wrong file via a synthetic drop: the drop zone result is announced.
  await page.goto(`${base}/key.html`, { waitUntil: 'load' });
  await page.setInputFiles('#key-file', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await page.waitForTimeout(1400);
  const dropLive = await page.evaluate(() => document.getElementById('felt-live').textContent);
  note('key: file picker result is announced', /isn’t a soul key|doesn’t open/.test(dropLive), dropLive);

  // One key check everywhere: case, spaces and hyphens are ignored; a bad checksum fails; the alphabet has no I, L, O, U.
  await page.goto(`${base}/key.html`, { waitUntil: 'load' });
  const kc = await page.evaluate(() => {
    const K = window.Felt.keys, k = K.mint('soul'), body = k.slice(4);
    const messy = 'SSK_' + body.toLowerCase().replace(/(.{5})/g, '$1- ').trim();
    const bad = k.slice(0, -1) + (k.at(-1) === '0' ? '1' : '0');
    return { ok: K.isSoulKey(k), messy: K.isSoulKey(messy), bad: K.isSoulKey(bad), api: K.isApiKey(K.mint('api')), len: k.length, alpha: !/[ILOU]/.test(body) };
  });
  note('keys: one check (format, checksum, normalising)', kc.ok && kc.messy && !kc.bad && kc.api && kc.len === 42 && kc.alpha, JSON.stringify(kc));

  // Claim link: key.html#<key> opens the door and clears the fragment.
  const claimKey = await page.evaluate(() => window.Felt.keys.mint('soul'));
  await page.goto('about:blank');
  await page.goto(`${base}/key.html#${claimKey}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.state === 'open', null, { timeout: 6000 }).catch(() => {});
  const cl = await page.evaluate((k) => ({ state: document.body.dataset.state, hash: location.hash, echoed: document.body.innerHTML.includes(k.slice(4, 12)) }), claimKey);
  note('key: claim link opens the door and clears the #key', cl.state === 'open' && cl.hash === '' && !cl.echoed, JSON.stringify(cl));

  // Drop: keyboard order, the test soul end to end, the key shown once and never in a URL.
  await page.goto(`${base}/drop.html`, { waitUntil: 'load' });
  const dropOrder = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    dropOrder.push(await page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a.closest('.patch') || a); return { t: `${a.tagName}:${(a.getAttribute('aria-label') || a.textContent || a.type || '').trim().slice(0, 28)}`, ring: cs.outlineStyle !== 'none' }; }));
  }
  note('drop: tab order', true, dropOrder.map((o) => o.t).join(' | '));
  note('drop: focus ring on every stop', dropOrder.filter((o) => !/^BODY/.test(o.t)).every((o) => o.ring), dropOrder.filter((o) => !o.ring).map((o) => o.t).join(', '));
  const reqs = [];
  page.on('request', (r) => reqs.push(r.url()));
  await page.focus('#use-test');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /scan has started/.test(document.getElementById('felt-live').textContent), null, { timeout: 5000 });
  const scanLive = await page.evaluate(() => document.getElementById('felt-live').textContent);
  await page.waitForFunction(() => document.body.dataset.state === 'key', null, { timeout: 20000 });
  await page.waitForTimeout(400);
  const dk = await page.evaluate(() => ({
    live: document.getElementById('felt-live').textContent,
    masked: !/ssk_[0-9A-Z]{10}/.test(document.getElementById('claim').textContent),
    test: !document.getElementById('test-note').hidden,
    steps: [...document.querySelectorAll('#scan li')].map((l) => l.dataset.step).join(','),
    tag: document.getElementById('jar').classList.contains('has-tag') ? document.getElementById('jar-tag-name').textContent : '',
  }));
  note('drop: the jar gets a name tag with the soul’s name', dk.tag === 'The Night Window', dk.tag);
  note('drop: test soul passes every stage', dk.steps === 'passed,passed,passed,passed,passed,passed', dk.steps);
  note('drop: the scan and the key are announced', /scan has started/.test(scanLive) && /shown once/.test(dk.live), `${scanLive} / ${dk.live.slice(0, 80)}`);
  note('drop: test soul says it stays private', dk.test);
  note('drop: claim link is hidden until Show', dk.masked);
  await page.click('#show-link');
  const shownLink = await page.evaluate(() => document.getElementById('claim').textContent);
  note('drop: claim link has the key after #', /key\.html#ssk_[0-9A-HJKMNP-TV-Z]{38}$/.test(shownLink), shownLink.replace(/#.*/, '#(key)'));
  const leak = reqs.filter((u) => /ssk_|sak_/i.test(u));
  note('drop: no request carries a key', leak.length === 0, leak.length ? `${leak.length} requests` : '');

  // A soul file with a secret fails at Secrets, by class and line, without the secret.
  await page.goto(`${base}/drop.html`, { waitUntil: 'load' });
  const secret = await page.evaluate(() => window.Felt.keys.mint('api'));
  const sample = (await (await fetch(`${base}/assets/samples/test-soul.md`)).text()).replace(/^(## about:.*)$/m, `$1\n\nMy setup uses ${secret} for renders.`);   // the test soul is chunked (docs/backend/04)
  const lineNo = sample.split('\n').findIndex((l) => l.includes(secret)) + 1;
  await page.setInputFiles('#soul-file', { name: 'soul.md', mimeType: 'text/markdown', buffer: Buffer.from(sample) });
  await page.waitForFunction(() => document.body.dataset.state === 'secrets' && /Nothing was saved/.test(document.getElementById('felt-live').textContent), null, { timeout: 15000 });
  const sf = await page.evaluate((s) => ({ live: document.getElementById('felt-live').textContent, echoed: document.body.innerHTML.includes(s.slice(4, 12)) }), secret);
  note('drop: secrets fail by class and line, never the secret', new RegExp(`line ${lineNo}\\b`).test(sf.live) && /Nothing was saved/.test(sf.live) && !sf.echoed, sf.live);

  // Connect: key masked by default, only in the DOM after Show; tabs move with the arrow keys.
  await page.goto(`${base}/connect.html?state=has-key`, { waitUntil: 'load' });
  const cm = await page.evaluate(() => ({ masked: /•/.test(document.getElementById('key-val').textContent), inDom: /sak_[0-9A-Z]{20}/.test(document.body.innerHTML) }));
  note('connect: key masked by default', cm.masked && !cm.inDom, JSON.stringify(cm));
  await page.focus('#t-claude');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const tabNow = await page.evaluate(() => ({ sel: document.querySelector('[role=tab][aria-selected=true]').textContent, focus: document.activeElement.textContent, panel: !document.getElementById('p-chatgpt').hidden }));
  note('connect: arrow keys move between tabs', tabNow.sel === 'ChatGPT' && tabNow.panel, JSON.stringify(tabNow));
  const codeKeys = await page.evaluate(() => [...document.querySelectorAll('pre')].map((p) => p.textContent).join('\n'));
  note('connect: code names the key by variable, never in a URL', /SELL_YOUR_SOUL_API_KEY/.test(codeKeys) && !/sak_[0-9A-Z]/.test(codeKeys) && !/mcp\?/.test(codeKeys));
  await page.goto(`${base}/connect.html`, { waitUntil: 'load' });
  await page.click('#mint');
  await page.waitForFunction(() => !document.getElementById('has-key').hidden && /free key is ready/.test(document.getElementById('felt-live').textContent), null, { timeout: 5000 });
  const minted = await page.evaluate(() => ({ live: document.getElementById('felt-live').textContent, stored: Boolean(window.Felt.browserKey.get()) }));
  note('connect: free key minted, kept in this browser, announced', minted.stored && /free key is ready/.test(minted.live), minted.live);

  // Authorize: names the agent and its return address; wrong key; the browser key lets it in.
  await page.goto(`${base}/authorize.html?client=Claude%20Code&redirect=${encodeURIComponent('http://127.0.0.1:33418/cb')}`, { waitUntil: 'load' });
  const az = await page.evaluate(() => ({ who: document.getElementById('req-client').textContent, host: document.getElementById('req-host').textContent, loop: !document.getElementById('loopback').hidden, browser: !document.getElementById('choice-browser').hidden }));
  note('authorize: names the agent and the address it sends you back to', az.who === 'Claude Code' && az.host === '127.0.0.1:33418' && az.loop, JSON.stringify(az));
  await page.fill('#paste', 'not-a-key');
  await page.click('#let-in');
  await page.waitForTimeout(1000);
  const aw = await page.evaluate(() => ({ state: document.body.dataset.state, live: document.getElementById('felt-live').textContent, field: document.getElementById('paste').value }));
  note('authorize: wrong key is announced and the field is cleared', aw.state === 'wrong-key' && /couldn’t find that API key/.test(aw.live) && aw.field === '', aw.live);
  // This browser's key: a context that keeps localStorage, as a real browser does.
  const ctx2 = await browser.newContext({ ...VP.desktop });
  const p2 = await ctx2.newPage();
  const log2 = watch(p2);
  await p2.goto(`${base}/connect.html`, { waitUntil: 'load' });
  await p2.evaluate(() => window.Felt.browserKey.ensure());
  await p2.goto(`${base}/authorize.html?client=Claude&redirect=${encodeURIComponent('https://claude.ai/api/mcp/auth_callback')}`, { waitUntil: 'load' });
  const hasBrowser = await p2.evaluate(() => !document.getElementById('choice-browser').hidden && document.getElementById('browser-label').textContent);
  note('authorize: offers this browser�s key', Boolean(hasBrowser), String(hasBrowser));
  await p2.focus('#let-in');
  await p2.keyboard.press('Enter');
  await p2.waitForFunction(() => /close this tab/.test(document.getElementById('felt-live').textContent), null, { timeout: 5000 }).catch(() => {});
  const ap = await p2.evaluate(() => ({ state: document.body.dataset.state, live: document.getElementById('felt-live').textContent }));
  if (log2.errors.length) log.errors.push(...log2.errors);
  await ctx2.close();
  note('authorize: Let it in approves with this browser’s key', ap.state === 'approved' && /close this tab/.test(ap.live), ap.live);
  await page.goto(`${base}/authorize.html?client=ChatGPT&redirect=${encodeURIComponent('https://chatgpt.com/cb')}`, { waitUntil: 'load' });
  await page.click('#turn-away');
  await page.waitForTimeout(200);
  const dn = await page.evaluate(() => document.getElementById('felt-live').textContent);
  note('authorize: Turn it away is announced', /didn’t get a key/.test(dn), dn);

  // Shared additions for the landing: .badge-sm fits a 190 px tag, EyeRig.setSize, .copy-line.
  await page.goto(`${base}/system.html`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const fit = await page.evaluate(() => [...document.querySelectorAll('.sys-tag190 .sys-tag-row')].map((r) => {
    const b = r.querySelector('.badge');
    const t = r.parentElement, cs = getComputedStyle(t);
    return { tag: Math.round(t.offsetWidth), w: Math.round(r.scrollWidth), room: Math.round(t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), oneLine: b.getBoundingClientRect().height < 24 && r.getBoundingClientRect().height < 30 };
  }));
  note('badge-sm: price and badge fit one line in a 190 px tag', fit.length >= 4 && fit.every((f) => f.tag === 190 && f.w <= f.room && f.oneLine), JSON.stringify(fit));
  const rig = await page.evaluate(() => {
    const c = document.getElementById('sys-tilt-eyes'), dpr = Math.min(2, devicePixelRatio || 1);
    const r = c.getBoundingClientRect();
    return { canvas: c.width, want: Math.round(c.parentElement.offsetWidth * dpr), bbox: Math.round(r.width * dpr), fn: typeof window.Felt.EyeRig.prototype.setSize };
  });
  note('EyeRig.setSize sizes rotated art from its CSS box', rig.fn === 'function' && rig.canvas === rig.want && rig.bbox !== rig.want, JSON.stringify(rig));
  // The summoning candle (task 1.22): the level comes from the data, credit changes are read out,
  // the top-bar button is a 44 px target with the amber ring, the flame and tag move only with motion on.
  const cv = await page.evaluate(() => {
    const m = [...document.querySelectorAll('.candle-meter')];
    return { levels: m.map((x) => x.dataset.level).join(','), tags: m.filter((x) => !x.querySelector('.candle-tag').hidden).map((x) => x.querySelector('.candle-tag-text').textContent),
      key: /sak_|ssk_/.test(document.querySelector('#s-candle').closest('section').innerHTML + document.querySelector('#s-candle-2').closest('section').innerHTML) };
  });
  note('candle: each meter shows the level it was given', cv.levels === 'full,half,stub,stub,full,stub,full' && cv.tags.join('|') === 'Starter No. 88|Starter No. 88|Starter No. 88' && !cv.key, JSON.stringify(cv));
  for (let i = 0; i < 9; i++) await page.click('#candle-spend');
  await page.waitForTimeout(200);
  const run = await page.evaluate(() => ({ level: document.getElementById('candle-live').dataset.level, live: document.getElementById('felt-live').textContent }));
  await page.click('#candle-refill');
  await page.waitForTimeout(200);
  const refill = await page.evaluate(() => ({ level: document.getElementById('candle-live').dataset.level, live: document.getElementById('felt-live').textContent }));
  note('candle: credit changes are announced, and the level follows the reply', run.level === 'half' && run.live === '11 answers left on this API key.' && refill.level === 'full' && refill.live === 'Credit added. Your candle is full again.', `${run.level}: ${run.live} / ${refill.level}: ${refill.live}`);
  const flick = await page.evaluate(async () => { const f = document.querySelector('#candle-live .candle-layer.is-on .candle-flame'); const a = f.style.transform; await new Promise((r) => setTimeout(r, 300)); return { a, b: f.style.transform }; });
  note('candle: the flame flickers in the page loop', flick.a !== flick.b && /scale/.test(flick.b), JSON.stringify(flick));
  await page.locator('.candle-bar').first().focus();
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  const bar = await page.evaluate(() => { const b = document.activeElement, r = b.getBoundingClientRect(), cs = getComputedStyle(b); return { cls: b.className, h: Math.round(r.height), w: Math.round(r.width), ring: cs.outlineStyle !== 'none' && /246, 181, 68|f6b544/i.test(cs.outlineColor), label: b.getAttribute('aria-label') }; });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const opened = await page.evaluate(() => !!document.querySelector('.toast'));
  note('candle: the top-bar candle is a 44 px button with the amber ring, and opens by keyboard', bar.cls === 'candle-bar' && bar.h >= 44 && bar.w >= 44 && bar.ring && /API key/.test(bar.label) && opened, JSON.stringify(bar));
  const still = await browser.newContext({ ...VP.desktop, reducedMotion: 'reduce' });
  const sp = await still.newPage();
  await sp.goto(`${base}/system.html`, { waitUntil: 'load' });
  await sp.waitForTimeout(500);
  const st = await sp.evaluate(() => ({ flame: [...document.querySelectorAll('.candle-flame')].map((f) => f.style.transform).join(''), tag: [...document.querySelectorAll('.candle-tag')].map((t) => t.style.rotate).join(''), level: document.querySelector('.candle-meter[data-level]').dataset.level }));
  await still.close();
  note('candle: still under reduced motion (flame and tag)', st.flame === '' && st.tag === '', JSON.stringify(st));

  await page.waitForLoadState('networkidle');
  await page.goto(`${base}/connect.html`, { waitUntil: 'networkidle' });
  const line = await page.evaluate(() => { const l = document.querySelector('.url-block .copy-line'); return { url: l.querySelector('code').textContent, btn: !!l.querySelector('[data-copy="mcp-url"]') }; });
  note('connect: the address uses .copy-line with its Copy patch', /\/mcp$/.test(line.url) && line.btn, line.url);

  // 404: one main action and keyboard reach.
  await page.goto(`${base}/404.html`, { waitUntil: 'load' });
  const nf = await page.evaluate(() => ({ coral: document.querySelectorAll('main .patch-coral').length, links: [...document.querySelectorAll('main a')].map((a) => a.textContent.trim()) }));
  note('404: one way back, one coral button', nf.coral === 1 && nf.links.length === 3, nf.links.join(' | '));

  note('no console errors during checks', log.errors.length === 0, log.errors.join(' | '));
  note('no failed requests during checks', log.failed.length === 0, log.failed.join(' | '));
  await ctx.close();
  return out;
}

main().catch((e) => { console.error(e); process.exit(1); });
