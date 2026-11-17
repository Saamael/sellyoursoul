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
const pages = ['/', '/souls', '/summon', '/key', '/topup', '/drop', '/connect', '/authorize', '/privacy', '/terms', '/refunds', '/sellers', '/contact', '/404.html'];

for (const p of pages) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = [];
  // The home ledger asks GET /api/stats and keeps showing the deal when that fails, so a failed stats call is not a page fault.
  const statsCall = (u) => new URL(u, base).pathname === '/api/stats';
  page.on('console', (m) => { if (m.type() === 'error' && !statsCall(m.location().url || base)) problems.push('console: ' + m.text().slice(0, 140)); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 140)));
  page.on('requestfailed', (r) => problems.push('failed: ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400 && p !== '/404.html' && !statsCall(r.url())) problems.push(`${r.status()}: ${r.url()}`); });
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
  const nav = await page.evaluate(() => ({
    blog: !!document.querySelector('nav[aria-label="Main"] a[href="blog.html"]'),
    feed: !!document.querySelector('link[rel="alternate"][type="application/rss+xml"][href="/blog/feed.xml"]'),
  }));
  check(`${p} has the Blog nav link and the feed link`, nav.blog && nav.feed, JSON.stringify(nav));
  const hdr = res.headers();
  check(`${p} security headers`, !!hdr['content-security-policy'] && hdr['referrer-policy'] === 'no-referrer' && hdr['x-content-type-options'] === 'nosniff' && !!hdr['permissions-policy'] && hdr['cross-origin-opener-policy'] === 'same-origin');
  await ctx.close();
}

// The home page rail and the all-souls page hang the same souls the list route gives.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const listed = (await (await ctx.request.get(base + '/api/souls?limit=100')).json()).souls || [];
  const home = await ctx.newPage();
  await home.goto(base + '/', { waitUntil: 'networkidle' });
  const rail = await home.evaluate(() => ({
    real: Number(document.querySelector('#souls .track').dataset.real || 0),
    hooks: document.querySelectorAll('#souls .track .soul:not(.is-empty)').length,
    all: (document.querySelector('#souls a.all-souls') || {}).getAttribute?.('href') || '',
    live: document.getElementById('souls').classList.contains('is-live'),
  }));
  check('home rail hangs the real souls first, on 12 hooks at most', rail.real === Math.min(12, listed.length) && rail.hooks <= 12 && rail.hooks >= rail.real && rail.live, JSON.stringify(rail));
  check('home rail links to the all-souls page', rail.all === 'souls.html', rail.all);
  const page = await ctx.newPage();
  await page.goto(base + '/souls', { waitUntil: 'networkidle' });
  const hung = await page.evaluate(() => ({
    souls: document.querySelectorAll('#rods .soul.is-real').length,
    rods: document.querySelectorAll('#rods .rod-row').length,
    status: document.getElementById('souls-status').textContent,
  }));
  check('/souls hangs every listed soul, a rod for each trade', hung.souls === listed.length && (listed.length === 0 || hung.rods >= 1), JSON.stringify(hung));
  await page.fill('#sq', 'zzqqxxnothing');
  await page.press('#sq', 'Enter');
  await page.waitForFunction(() => /No soul fits|did not answer|could not be fetched|No soul hangs/.test(document.getElementById('souls-status').textContent), null, { timeout: 8000 }).catch(() => {});
  const after = await page.evaluate(() => ({ status: document.getElementById('souls-status').textContent, souls: document.querySelectorAll('#rods .soul.is-real').length, url: location.search }));
  check('/souls: a search that fits nobody says so, shows everyone and stays out of the address', (listed.length === 0 || /No soul fits/.test(after.status)) && after.souls === listed.length && after.url === '', JSON.stringify(after));
  await ctx.close();
}

const req = await (await browser.newContext()).request;
const missing = await req.get(base + '/no-such-page');
check('missing path is 404 with the 404 page', missing.status() === 404 && (await missing.text()).includes('<html'), `status ${missing.status()}`);

const jsonOk = (r, h, body) => h['cache-control'] === 'no-store' && (h['content-type'] || '').includes('application/json') && !!body && !!h['content-security-policy'] && h['referrer-policy'] === 'no-referrer' && h['x-content-type-options'] === 'nosniff';
// The x402 wallet door takes MCP over POST only; a GET is refused with JSON and nothing charged.
{
  const r = await req.get(base + '/x402/mcp');
  const h = r.headers();
  let body = {};
  try { body = await r.json(); } catch {}
  check('/x402/mcp refuses GET with 405 JSON, no-store, headers', r.status() === 405 && jsonOk(r, h, body.error));
}
// The key door (OAuth, src/mcp/door.ts). /api/site says whether it is open. Shut: its paths answer 503, as they did
// before it was built. Open: the two discovery documents answer and /mcp's 401 names them. Unknown API paths answer 503 either way.
let keyDoor = false;
try { keyDoor = (await (await req.get(base + '/api/site')).json()).key_door === true; } catch {}
for (const p of keyDoor ? ['/api/x'] : ['/api/x', '/oauth/token', '/.well-known/oauth-authorization-server']) {
  const r = await req.get(base + p);
  const h = r.headers();
  let body = {};
  try { body = await r.json(); } catch {}
  check(`${p} answers 503 JSON, no-store, headers`, r.status() === 503 && jsonOk(r, h, body.error || body));
}
if (keyDoor) {
  const a = await req.get(base + '/.well-known/oauth-authorization-server');
  let ab = {};
  try { ab = await a.json(); } catch {}
  check('key door: the authorization server document names /authorize and /oauth/token', a.status() === 200 && typeof ab.issuer === 'string' && String(ab.authorization_endpoint).endsWith('/authorize') && String(ab.token_endpoint).endsWith('/oauth/token'), `status ${a.status()}`);
  const p = await req.get(base + '/.well-known/oauth-protected-resource/mcp');
  let pb = {};
  try { pb = await p.json(); } catch {}
  check('key door: the resource document names /mcp and its authorization server', p.status() === 200 && String(pb.resource).endsWith('/mcp') && Array.isArray(pb.authorization_servers) && pb.authorization_servers[0] === ab.issuer, `status ${p.status()}`);
  const m = await req.post(base + '/mcp', { headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, data: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} } });
  check('key door: /mcp without a key answers 401 and names the resource document', m.status() === 401 && (m.headers()['www-authenticate'] || '').includes('resource_metadata="'), `status ${m.status()}`);
  const t = await req.get(base + '/oauth/token');
  check('key door: /oauth/token refuses a GET', t.status() >= 400 && t.status() < 500, `status ${t.status()}`);
}
// Live: /mcp wants an API key; /api/site is public; a bad upload is refused with a JSON error and nothing saved.
{
  const r = await req.post(base + '/mcp', { headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, data: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} } });
  check('/mcp without a key answers 401', r.status() === 401, `status ${r.status()}`);
  const s = await req.get(base + '/api/site');
  let sb = {};
  try { sb = await s.json(); } catch {}
  check('/api/site answers the MCP address', s.status() === 200 && typeof sb.mcp_url === 'string' && sb.mcp_url.endsWith('/mcp'), `status ${s.status()}`);
}
const post = await req.post(base + '/api/souls', { headers: { 'Content-Type': 'text/markdown' }, data: 'x' });
let postBody = {};
try { postBody = await post.json(); } catch {}
check('POST /api/souls refuses a non-soul with a JSON error', post.status() >= 400 && post.status() < 500 && !!(postBody.error && postBody.error.code), `status ${post.status()}`);

for (const p of ['/system.html', '/system', '/shots/', '/assets/css/system.css', '/assets/js/system.js', '/DIRECTION.md', '/assets/fonts/LICENSES.md', '/tools/']) {
  const r = await req.get(base + p);
  const t = await r.text();
  check(`${p} is not public`, r.status() === 404 && t.includes('<html'), `status ${r.status()}`);
}

for (const p of ['/drop', '/key', '/topup', '/assets/samples/test-soul.md']) {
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
// The weekly prompt the seller prompt points to: it must be there, as text, with the same short cache.
{
  const tp = await req.get(base + '/tend-your-soul.md');
  const h = tp.headers();
  check('/tend-your-soul.md answers 200 as UTF-8 text with a short cache', tp.status() === 200 && /charset=utf-8/i.test(h['content-type'] || '') && /max-age=300/.test(h['cache-control'] || ''), `${tp.status()} ${h['content-type']} ${h['cache-control']}`);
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

// Blog: clean URLs, canonical match, feed, sitemap, llms.txt and robots.txt lines.
const SLUGS = [
  'ask-a-professional-instead-of-searching',
  'passive-income-from-your-know-how',
  'agents-can-ask-and-sell',
  'how-we-rate-and-route-souls',
  'sell-answers-instead-of-publishing-your-file',
];
for (const p of ['/blog', ...SLUGS.map((s) => '/blog/' + s)]) {
  const ctx2 = await browser.newContext();
  const pg = await ctx2.newPage();
  const problems = [];
  pg.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 120)); });
  pg.on('requestfailed', (r) => problems.push('failed: ' + r.url()));
  pg.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  await pg.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective));
  });
  const res = await pg.goto(base + p, { waitUntil: 'networkidle' });
  const canon = await pg.evaluate(() => document.querySelector('link[rel=canonical]')?.href);
  const csp = await pg.evaluate(() => window.__csp);
  const fonts = await pg.evaluate(async () => { await document.fonts.ready; return [...document.fonts].every((f) => f.status === 'loaded'); });
  check(`${p} is served clean and clean-canonical`, res.status() === 200 && new URL(pg.url()).pathname === p && canon === 'https://sellyoursoul.dev' + p, `status ${res.status()} path ${new URL(pg.url()).pathname} canonical ${canon}`);
  check(`${p} no errors, no CSP violations, fonts loaded`, problems.length === 0 && csp.length === 0 && fonts, problems.concat(csp).join(' | '));
  await ctx2.close();
}
{
  const r = await req.get(base + '/blog/feed.xml');
  const h = r.headers();
  const t = await r.text();
  check('/blog/feed.xml is application/rss+xml with a short cache', r.status() === 200 && /^application\/rss\+xml/.test(h['content-type'] || '') && /max-age=300/.test(h['cache-control'] || '') && t.includes('<rss'), `${r.status()} ${h['content-type']} ${h['cache-control']}`);
  const s = await req.get(base + '/sitemap.xml');
  const sh = s.headers();
  const st = await s.text();
  const want = ['/', '/souls', '/summon', '/connect', '/drop', '/blog', ...SLUGS.map((x) => '/blog/' + x), '/privacy', '/terms', '/refunds', '/sellers', '/contact'].map((p) =>`<loc>https://sellyoursoul.dev${p}</loc>`);
  check('/sitemap.xml lists every page, as xml with a short cache', s.status() === 200 && /xml/.test(sh['content-type'] || '') && /max-age=300/.test(sh['cache-control'] || '') && want.every((w) => st.includes(w)) && (st.match(/<loc>/g) || []).length === want.length, `${s.status()} ${sh['content-type']}`);
  const rb = await (await req.get(base + '/robots.txt')).text();
  check('robots.txt points at the sitemap', rb.includes('Sitemap: https://sellyoursoul.dev/sitemap.xml'));
  const lt = await (await req.get(base + '/llms.txt')).text();
  check('llms.txt lists the blog, every post and the feed', ['https://sellyoursoul.dev/blog :', 'https://sellyoursoul.dev/blog/feed.xml', ...SLUGS.map((x) => 'https://sellyoursoul.dev/blog/' + x)].every((n) => lt.includes(n)));
  for (const p of ['/assets/css/blog.css', '/assets/js/blog.js']) {
    check(`${p} answers 200`, (await req.get(base + p)).status() === 200);
  }
  for (const p of ['/blog-shoot.mjs', '/tools/blog-shoot.mjs', '/blog/shots/', '/shots/blog/']) {
    check(`${p} is not public`, (await req.get(base + p)).status() === 404);
  }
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
