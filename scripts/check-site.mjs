// Playwright check against a running `npm run dev` (127.0.0.1:8787). Run: npm run site:check
import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:8787';
if (!/^http:\/\/127\.0\.0\.1[:/]/.test(base) && !base.startsWith('https://')) throw new Error('Unexpected BASE_URL');
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
};

async function launch() {
  for (const opts of [{ channel: 'chrome' }, { channel: 'msedge' }, {}]) {
    try { return await chromium.launch(opts); } catch {}
  }
  throw new Error('No browser found. Run: npx playwright install chromium');
}
const browser = await launch();
const pages = ['/', '/summon', '/key', '/drop', '/connect', '/authorize', '/404.html'];

for (const p of pages) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text().slice(0, 140)); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 140)));
  page.on('requestfailed', (r) => problems.push('failed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400 && p !== '/404.html') problems.push(`${r.status()}: ${r.url()}`); });
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  const res = await page.goto(base + p, { waitUntil: 'networkidle' });
  const status = res.status();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].map((f) => `${f.family}:${f.status}`);
  });
  const csp = await page.evaluate(() => window.__csp);
  const okStatus = p === '/404.html' ? status === 200 : status === 200;
  check(`${p} loads`, okStatus, `status ${status}`);
  check(`${p} fonts loaded`, fonts.length > 0 && fonts.every((f) => f.endsWith(':loaded')), fonts.join(' '));
  check(`${p} no console errors or failed requests`, problems.length === 0, problems.join(' | '));
  check(`${p} no CSP violations`, csp.length === 0, csp.join(' | '));
  const hdr = res.headers();
  check(`${p} security headers`, !!hdr['content-security-policy'] && hdr['referrer-policy'] === 'no-referrer' && hdr['x-content-type-options'] === 'nosniff' && !!hdr['permissions-policy'] && hdr['cross-origin-opener-policy'] === 'same-origin');
  await ctx.close();
}

const req = await (await browser.newContext()).request;
const missing = await req.get(base + '/no-such-page');
check('missing path is 404 with the 404 page', missing.status() === 404 && (await missing.text()).includes('<html'), `status ${missing.status()}`);

for (const p of ['/api/x', '/mcp', '/x402/mcp', '/oauth/token', '/.well-known/oauth-authorization-server']) {
  const r = await req.get(base + p);
  const h = r.headers();
  let body = {};
  try { body = await r.json(); } catch {}
  check(`${p} answers 503 JSON, no-store, headers`, r.status() === 503 && h['cache-control'] === 'no-store' && (h['content-type'] || '').includes('application/json') && !!body.message && !!h['content-security-policy'] && h['referrer-policy'] === 'no-referrer' && h['x-content-type-options'] === 'nosniff');
}
const post = await req.post(base + '/api/souls', { data: 'x' });
check('POST /api/souls answers 503', post.status() === 503);

for (const p of ['/system.html', '/system', '/shots/', '/assets/css/system.css', '/assets/js/system.js', '/DIRECTION.md', '/assets/fonts/LICENSES.md', '/tools/']) {
  const r = await req.get(base + p);
  const t = await r.text();
  check(`${p} is not public`, r.status() === 404 && t.includes('<html'), `status ${r.status()}`);
}

for (const p of ['/drop', '/key', '/assets/samples/test-soul.md']) {
  const r = await req.get(base + p);
  check(`${p} answers 200`, r.status() === 200, r.headers()['content-type'] || '');
}
const sp = await req.get(base + '/sell-your-soul.md');
if (sp.status() === 200) {
  const h = sp.headers();
  check('/sell-your-soul.md is UTF-8 text with a short cache', /charset=utf-8/i.test(h['content-type'] || '') && /max-age=300/.test(h['cache-control'] || ''), `${h['content-type']} ${h['cache-control']}`);
} else {
  console.log(`SKIP  /sell-your-soul.md (status ${sp.status()}; the prompt file is not written yet)`);
}

// The claim fragment survives page load and is cleared only by the page itself.
const ctx = await browser.newContext();
const page = await ctx.newPage();
for (const [p, needles] of [
  ['/robots.txt', ['User-agent: *', 'Allow: /', '/llms.txt', '/sell-your-soul.md']],
  ['/llms.txt', ['https://sellyoursoul.dev/mcp', 'https://sellyoursoul.dev/sell-your-soul.md', '5¢']],
]) {
  const r = await req.get(base + p);
  const h = r.headers();
  const t = await r.text();
  check(`${p} is text/plain with a short cache and its facts`, r.status() === 200 && /^text\/plain; charset=utf-8/i.test(h['content-type'] || '') && /max-age=300/.test(h['cache-control'] || '') && needles.every((n) => t.includes(n)), `${r.status()} ${h['content-type']} ${h['cache-control']}`);
}

// The marker is made at run time and is not key-shaped.
const marker = 'frag' + Math.random().toString(36).slice(2, 12);
const seen = [];
page.on('request', (r) => seen.push(r.url()));
await page.goto(base + '/key.html#' + marker, { waitUntil: 'networkidle' });
const after = new URL(page.url());
check('key.html redirects to /key and the fragment is never sent', after.pathname === '/key' && !seen.some((u) => u.includes(marker)), `path ${after.pathname}`);
check('the key page clears the fragment once read', after.hash === '');
await ctx.close();

await browser.close();
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
