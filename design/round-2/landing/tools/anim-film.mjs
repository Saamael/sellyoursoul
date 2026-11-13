// Films and measures the peeking-skeleton clip (assets/js/anim.js).
// Run from the repo root:  node design/round-2/landing/tools/anim-film.mjs
// Films, as contact sheets of the closet: scroll-in (closed to "shh"), scroll-out (back to closed),
// hover peekaboo (desktop), tap (phone), and the reduced-motion still: shots/anim-<film>-<size>.png.
// Measures the frame bytes, the peak decoded memory, the loop cost and the frame order (every step
// must move one kept frame). Results: shots/anim-report.json. Writes only inside the landing folder.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '..');
const shots = path.join(root, 'shots');
const frameDir = path.join(shots, 'anim-film');
fs.rmSync(frameDir, { recursive: true, force: true });
fs.mkdirSync(frameDir, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/img/anim/skeleton-closet/anim.json'), 'utf8'));
const order = manifest.frames.map((f) => f.n);

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const browser = await chromium.launch({ channel: 'chrome' });
const report = { when: new Date().toISOString(), kept: order.length, sizes: {} };

// Scroll so the closet's middle sits at share k of the screen height (1 = bottom edge).
const at = (page, k) => page.evaluate((k) => {
  const r = document.querySelector('.closet').getBoundingClientRect();
  scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight * k, behavior: 'instant' });
}, k);
const steps = (page) => page.evaluate(() => window.__anim.stats.steps.length);

async function film(page, name, size, seconds, act) {
  const from = await steps(page);
  const t0 = Date.now(), cells = [];
  let i = 0;
  const run = act ? act() : Promise.resolve();
  while (Date.now() - t0 < seconds * 1000) {
    const clip = await page.evaluate(() => { const r = document.querySelector('.closet').getBoundingClientRect(); return { x: Math.max(0, r.left - 10), y: Math.max(0, r.top - 10), width: r.width + 20, height: Math.min(innerHeight - Math.max(0, r.top - 10), r.height + 20) }; });
    const f = `${name}-${size}-${String(++i).padStart(2, '0')}.png`;
    const n = await page.evaluate(() => window.__anim.stats.shown.at(-1) ?? '-');
    if (clip.height > 20) await page.screenshot({ path: path.join(frameDir, f), clip });
    cells.push(`<figure><img src="${f}"><figcaption>${((Date.now() - t0) / 1000).toFixed(2)} s · frame ${n}</figcaption></figure>`);
    await page.waitForTimeout(Math.max(0, 90 - ((Date.now() - t0) % 90)));
  }
  await run;
  const seq = await page.evaluate((from) => window.__anim.stats.steps.slice(from), from);
  const sheet = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#fbf1e1;color:#5b4a6e;font:12px ui-monospace,Consolas,monospace}h1{font-size:13px;font-weight:400;margin:10px 14px}main{display:grid;grid-template-columns:repeat(10,1fr);gap:6px;padding:0 14px 14px}figure{margin:0}img{width:100%;display:block}</style><h1>skeleton clip · ${name} · ${size} · steps: ${seq.join(' ')}</h1><main>${cells.join('')}</main>`;
  fs.writeFileSync(path.join(frameDir, `_sheet-${name}-${size}.html`), sheet);
  const sc = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const sp = await sc.newPage();
  await sp.goto(`${base}/shots/anim-film/_sheet-${name}-${size}.html`, { waitUntil: 'load' });
  await sp.screenshot({ path: path.join(shots, `anim-${name}-${size}.png`), fullPage: true });
  await sc.close();
  return seq;
}
// Every step moves exactly one kept frame.
const ordered = (seq, start) => {
  let prev = order.indexOf(start), bad = 0;
  for (const n of seq) { const i = order.indexOf(n); if (Math.abs(i - prev) !== 1) bad++; prev = i; }
  return bad;
};

for (const name of Object.keys(SIZES)) {
  const out = {};
  const ctx = await browser.newContext(SIZES[name]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base + '/index.html', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await at(page, 1.6);                                  // closet below the screen, within 1.5 screens
  await page.waitForFunction(() => window.__anim && window.__anim.stats.bytes > 0, null, { timeout: 15000 });
  await page.waitForTimeout(800);
  const startN = async () => page.evaluate(() => window.__anim.stats.steps.at(-1) ?? 1);
  // Scroll-in, fast: closed to "shh" in 0.3 s; the clip must still step every frame.
  let s0 = await startN();
  const inSeq = await film(page, 'scroll-in', name, 4.4, async () => {
    for (let k = 0; k <= 10; k++) { await at(page, 1.05 - k * 0.065); await page.waitForTimeout(30); }
  });
  out.scrollIn = { steps: inSeq.length, last: inSeq.at(-1), skipped: ordered(inSeq, s0) };
  // Hover or tap: a peekaboo.
  await page.waitForTimeout(1800);
  s0 = await startN();
  const peekSeq = await film(page, name === 'phone' ? 'tap' : 'hover', name, 6, async () => {
    const r = await page.evaluate(() => { const b = document.querySelector('.closet').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    if (name === 'phone') await page.touchscreen.tap(r.x, r.y); else await page.mouse.move(r.x, r.y, { steps: 5 });
  });
  out.peek = { steps: peekSeq.length, min: Math.min(...peekSeq), last: peekSeq.at(-1), skipped: ordered(peekSeq, s0) };
  if (name === 'desktop') await page.mouse.move(5, 5);
  // Scroll-out: back to where the closet's middle is at the bottom edge.
  await page.waitForTimeout(800);
  s0 = await startN();
  const outSeq = await film(page, 'scroll-out', name, 5.2, async () => {
    for (let k = 0; k <= 10; k++) { await at(page, 0.4 + k * 0.06); await page.waitForTimeout(30); }
  });
  out.scrollOut = { steps: outSeq.length, last: outSeq.at(-1), skipped: ordered(outSeq, s0) };
  const st = await page.evaluate(() => { const s = window.__anim.stats; return { bytes: s.bytes, peakDecoded: s.peak, costAvgMs: s.sum / Math.max(1, s.n), costMaxMs: s.max, frames: s.n, draws: s.draws }; });
  out.measure = { ...st, errors };
  await ctx.close();
  // Reduced motion: the still.
  const rc = await browser.newContext({ ...SIZES[name], reducedMotion: 'reduce' });
  const rp = await rc.newPage();
  await rp.goto(base + '/index.html', { waitUntil: 'load' });
  await at(rp, 0.5);
  await rp.waitForTimeout(1500);
  const box = await rp.evaluate(() => { const r = document.querySelector('.closet').getBoundingClientRect(); return { x: Math.max(0, r.left - 10), y: Math.max(0, r.top - 10), width: r.width + 20, height: r.height + 20 }; });
  await rp.screenshot({ path: path.join(shots, `anim-reduced-${name}.png`), clip: box });
  out.reduced = await rp.evaluate(() => ({ anim: document.querySelector('.closet').classList.contains('is-anim'), loaded: !!(window.__anim && window.__anim.stats.bytes), still: document.querySelector('.closet img').currentSrc.split('/').pop() }));
  await rc.close();
  report.sizes[name] = out;
}
await browser.close();
server.close();
fs.writeFileSync(path.join(shots, 'anim-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
