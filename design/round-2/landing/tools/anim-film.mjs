// Films and measures the clip player (assets/js/anim.js) on the skeleton closet.
// Run from the repo root:  node design/round-2/landing/tools/anim-film.mjs
//
// For desktop and phone, at normal speed and with the CPU throttled 4x, it first scrolls through the
// whole souls rail, then on to the trust section, and records the "view" performance from the page's
// own instruments: the frame order (0 skipped means every planned frame was shown, in order), the
// stalls, and the longest hold beyond the plan. Measuring passes take no screenshots. Film passes
// (normal speed) also photograph the closet every ~90 ms: shots/anim-view-<size>.png. Then:
//   desktop: 5 hovers in 10 s (at most 2 performances may start), filmed: shots/anim-hover-desktop.png;
//   phone: a tap, filmed: shots/anim-tap-phone.png;
//   reduced motion: the still, shots/anim-reduced-<size>.png.
// Results: shots/anim-report.json. Writes only inside the landing folder.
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
const report = { when: new Date().toISOString(), runs: [], hover: null, tap: null, reduced: {} };

// Scroll from the top of the souls section through the whole pinned rail and on, until the closet's
// middle is at 50% of the screen, at 1600 px/s of page time.
const THROUGH = `(async () => {
  const souls = document.getElementById('souls');
  const y0 = souls.getBoundingClientRect().top + scrollY - innerHeight * 0.3;
  const c = document.querySelector('.closet').getBoundingClientRect();
  const y1 = c.top + scrollY + c.height / 2 - innerHeight * 0.5;
  scrollTo({ top: y0, behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 300));
  await new Promise((done) => { let y = y0, last = performance.now();
    function step(now) { y += 1600 * Math.max(0, now - last) / 1000; last = now;
      if (y >= y1) { scrollTo({ top: y1, behavior: 'instant' }); done(); return; }
      scrollTo({ top: y, behavior: 'instant' }); requestAnimationFrame(step); }
    requestAnimationFrame(step); });
})()`;
const S = (page) => page.evaluate(() => window.__anim.clips[0]);
const closetBox = (page) => page.evaluate(() => { const r = document.querySelector('.closet').getBoundingClientRect(); return { x: Math.max(0, r.left - 10), y: Math.max(0, r.top - 10), width: r.width + 20, height: Math.min(innerHeight - Math.max(0, r.top - 10), r.height + 20) }; });

function judge(p) {
  let order = 0;
  for (let k = 1; k < p.seq.length; k++) if (p.seq[k] !== p.seq[k - 1] + 1) order++;
  return {
    story: p.story, frames: p.plan.length, shown: p.seq.length, skipped: p.plan.length - new Set(p.seq).size, outOfOrder: order,
    closedShhClosed: p.plan[0] === 1 && p.plan.includes(36) && p.plan.at(-1) === 1 && p.seq.at(-1) === p.plan.length - 1,
    stalls: p.stalls, maxBeyondMs: p.maxBeyondMs, ms: p.ms, plannedMs: p.plannedMs,
  };
}
async function open(size, throttle) {
  const ctx = await browser.newContext(SIZES[size]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (throttle > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
  await page.goto(base + '/index.html', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  return { ctx, page, errors };
}
async function sheet(name, cells, title) {
  const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#fbf1e1;color:#5b4a6e;font:12px ui-monospace,Consolas,monospace}h1{font-size:13px;font-weight:400;margin:10px 14px}main{display:grid;grid-template-columns:repeat(12,1fr);gap:4px;padding:0 14px 14px}figure{margin:0}img{width:100%;display:block}</style><h1>${title}</h1><main>${cells.join('')}</main>`;
  fs.writeFileSync(path.join(frameDir, `_sheet-${name}.html`), html);
  const sc = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const sp = await sc.newPage();
  await sp.goto(`${base}/shots/anim-film/_sheet-${name}.html`, { waitUntil: 'load' });
  await sp.screenshot({ path: path.join(shots, `anim-${name}.png`), fullPage: true });
  await sc.close();
}
// Photograph the closet until the performances started so far have all ended.
async function filmUntilRest(page, name, maxS, act) {
  const cells = [], t0 = Date.now();
  let i = 0, seenPlay = false;
  let actDone = false;
  const run = (act ? act() : Promise.resolve()).then(() => { actDone = true; });
  await page.waitForTimeout(150);
  while (Date.now() - t0 < maxS * 1000) {
    const st = await page.evaluate(() => { const c = window.__anim.clips[0]; return { started: c.started, ended: c.perfs.length }; });
    const box = await closetBox(page);
    if (box.height > 60 && box.y < 2000) {
      const f = `${name}-${String(++i).padStart(3, '0')}.png`;
      await page.screenshot({ path: path.join(frameDir, f), clip: box });
      cells.push(`<figure><img src="${f}"><figcaption>${((Date.now() - t0) / 1000).toFixed(2)}s</figcaption></figure>`);
    }
    if (st.started > st.ended) seenPlay = true;
    if (actDone && seenPlay && st.started === st.ended && Date.now() - t0 > 1500) { await page.waitForTimeout(300); break; }
    await page.waitForTimeout(60);
  }
  await run;
  return cells;
}

for (const size of Object.keys(SIZES)) {
  for (const throttle of [1, 4]) {
    for (const filmed of throttle === 1 ? [false, true] : [false]) {
      const { ctx, page, errors } = await open(size, throttle);
      let cells = null;
      if (filmed) {
        cells = await filmUntilRest(page, `view-${size}`, 30, () => page.evaluate(THROUGH));
      } else {
        await page.evaluate(THROUGH);
        await page.waitForFunction(() => { const c = window.__anim.clips[0]; return c.perfs.length >= 1; }, null, { timeout: 60000 }).catch(() => {});
      }
      const st = await S(page);
      const perf = st.perfs[0];
      const run = { size, cpu: `${throttle}x`, filmed, performances: st.perfs.length, started: st.started, ...(perf ? judge(perf) : { missing: true }),
        bytes: st.bytes, peakDecodedMB: +(st.peak / 1048576).toFixed(1), loopAvgMs: +(st.sum / Math.max(1, st.n)).toFixed(3), loopMaxMs: +st.max.toFixed(2), drawMaxMs: +st.maxDraw.toFixed(2), feedMaxMs: +st.maxPump.toFixed(2), loopFrames: st.n, framesOver2ms: st.over2 || 0, errors };
      report.runs.push(run);
      if (cells) await sheet(`view-${size}`, cells, `skeleton · view performance · ${size} · stalls ${run.stalls} · longest hold beyond plan ${run.maxBeyondMs} ms · skipped ${run.skipped}`);
      // Desktop, after the view performance: 5 hovers in 10 s, filmed.
      if (filmed && size === 'desktop') {
        await page.waitForTimeout(2500);
        const before = (await S(page)).started;
        const c = await page.evaluate(() => { const r = document.querySelector('.closet').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        const hoverCells = await filmUntilRest(page, 'hover-desktop', 18, async () => {
          for (let k = 0; k < 5; k++) { await page.mouse.move(c.x, c.y, { steps: 3 }); await page.waitForTimeout(1000); await page.mouse.move(5, 5, { steps: 3 }); await page.waitForTimeout(1000); }
        });
        const after = await S(page);
        report.hover = { hovers: 5, seconds: 10, started: after.started - before, ignored: after.pokesIgnored, perfs: after.perfs.slice(1).map(judge) };
        await sheet('hover-desktop', hoverCells, `skeleton · 5 hovers in 10 s · ${report.hover.started} performance(s) started`);
      }
      if (filmed && size === 'phone') {
        await page.waitForTimeout(2500);
        const c = await page.evaluate(() => { const r = document.querySelector('.closet').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        const tapCells = await filmUntilRest(page, 'tap-phone', 14, async () => { await page.touchscreen.tap(c.x, c.y); });
        const after = await S(page);
        report.tap = after.perfs.slice(1).map(judge);
        await sheet('tap-phone', tapCells, `skeleton · tap on phone · ${report.tap.length} performance(s)`);
      }
      await ctx.close();
    }
  }
  // Reduced motion: the still "shh".
  const rc = await browser.newContext({ ...SIZES[size], reducedMotion: 'reduce' });
  const rp = await rc.newPage();
  await rp.goto(base + '/index.html', { waitUntil: 'load' });
  await rp.evaluate(() => { const c = document.querySelector('.closet').getBoundingClientRect(); scrollTo({ top: c.top + scrollY + c.height / 2 - innerHeight / 2, behavior: 'instant' }); });
  await rp.waitForTimeout(1500);
  await rp.screenshot({ path: path.join(shots, `anim-reduced-${size}.png`), clip: await closetBox(rp) });
  report.reduced[size] = await rp.evaluate(() => ({ playing: document.querySelector('.closet').classList.contains('is-anim'), fetched: window.__anim.clips[0].bytes, still: document.querySelector('.closet img').currentSrc.split('/').pop() }));
  await rc.close();
}
await browser.close();
server.close();
fs.writeFileSync(path.join(shots, 'anim-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.runs.map(({ errors, ...r }) => ({ ...r, errors: errors.length }))));
console.log(JSON.stringify({ hover: report.hover && { started: report.hover.started, ignored: report.hover.ignored }, tap: report.tap, reduced: report.reduced }));
