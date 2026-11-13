// Films and measures the clip player (assets/js/anim.js): the skeleton's closet and the ghost in the
// crystal ball on the landing (index.html), and the ball on connect.html.
// Run from the repo root:  node design/round-2/landing/tools/anim-film.mjs
//
// For desktop and phone, at normal speed and with the CPU throttled 4x:
//   index: scrolls through the whole souls rail to the ball (its middle at 50% of the screen) and waits
//   for its "view", then scrolls on to the closet and waits for the skeleton's "view";
//   connect: the ball is in the first screen; waits for its first view.
// Each performance is judged from the page's own instruments: story order (0 skipped means every planned
// frame was shown, in order), stalls, and the longest hold beyond the plan. Measuring passes take no
// screenshots. Film passes (normal speed) photograph the clip every ~60 ms: shots/anim-<page>-<clip>-view-<size>.png.
// Then, per clip and in every pass: desktop 5 hovers in 10 s (at most 2 performances may start), phone a
// tap; filmed in the film passes. --quick runs the measuring passes only.
// Static parts: a desktop pass reads the canvas at every new frame and compares the parts that never
// move (the wardrobe left of x 46%; the ball outside its dome) with the first frame.
// Reduced motion: the stills, and no request for any clip file. Results: shots/anim-report.json.
// Writes only inside the landing folder.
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
const PAGES = {
  index: { url: '/index.html', clips: [{ clip: 'ball', sel: '.crystal' }, { clip: 'skeleton', sel: '.closet' }] },
  connect: { url: '/connect.html', clips: [{ clip: 'ball', sel: '.ball' }] },
};
// What each story must look like: first frame, last frame, and frames it must pass through.
const STORY = {
  skeleton: { view: { first: 1, last: 1, via: [36, 42, 101, 138] }, poke: { first: 1, last: 1, via: [36, 42, 101, 138] } },
  ball: { view: { first: 8, last: 49, via: [11, 16, 42] }, poke: { first: 49, last: 49, via: [13, 9, 16, 42] } },
};
const browser = await chromium.launch({ channel: 'chrome' });
const report = { when: new Date().toISOString(), runs: [], hover: [], tap: [], static: [], reduced: [] };

const idxOf = (page, sel) => page.evaluate((s) => [...document.querySelectorAll('[data-anim]')].indexOf(document.querySelector(s)), sel);
const S = (page, i) => page.evaluate((k) => window.__anim.clips[k], i);
const boxOf = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.max(0, r.left - 10), y: Math.max(0, r.top - 10), width: r.width + 20, height: Math.min(innerHeight - Math.max(0, r.top - 10), r.height + 20) }; }, sel);
// Scroll (at 1600 px/s of page time) until the element's middle is at 50% of the screen. From the souls
// section on the first leg, so the whole pinned rail runs first.
const scrollToClip = (page, sel, fromSouls) => page.evaluate(async ([s, souls]) => {
  const c = document.querySelector(s).getBoundingClientRect();
  const y1 = c.top + scrollY + c.height / 2 - innerHeight * 0.5;
  let y0 = scrollY;
  if (souls) { const e = document.getElementById('souls'); y0 = e.getBoundingClientRect().top + scrollY - innerHeight * 0.3; scrollTo({ top: y0, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 300)); }
  await new Promise((done) => { let y = y0, last = performance.now();
    function step(now) { y += 1600 * Math.max(0, now - last) / 1000; last = now;
      if (y >= y1) { scrollTo({ top: y1, behavior: 'instant' }); done(); return; }
      scrollTo({ top: y, behavior: 'instant' }); requestAnimationFrame(step); }
    requestAnimationFrame(step); });
}, [sel, fromSouls]);
const waitPerfs = (page, i, n, ms = 60000) => page.waitForFunction(([k, m]) => window.__anim.clips[k].perfs.length >= m, [i, n], { timeout: ms }).catch(() => {});

function judge(clip, p) {
  let order = 0;
  for (let k = 1; k < p.seq.length; k++) if (p.seq[k] !== p.seq[k - 1] + 1) order++;
  const want = STORY[clip][p.story];
  return {
    story: p.story, frames: p.plan.length, shown: p.seq.length, skipped: p.plan.length - new Set(p.seq).size, outOfOrder: order,
    storyOk: !!want && p.plan[0] === want.first && p.plan.at(-1) === want.last && want.via.every((n) => p.plan.includes(n)) && p.seq.at(-1) === p.plan.length - 1,
    stalls: p.stalls, maxBeyondMs: p.maxBeyondMs, maxAtFrame: p.maxAt, ms: p.ms, plannedMs: p.plannedMs,
  };
}
async function open(pageName, size, throttle, extra = {}, settle = 800) {
  const ctx = await browser.newContext({ ...SIZES[size], ...extra });
  const page = await ctx.newPage();
  const errors = [], failed = [], clipRequests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('requestfailed', (r) => failed.push(r.url()));
  page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
  // Clip files: anything under assets/img/anim/ except the skeleton's still, which is the page's own <img>.
  page.on('request', (r) => { if (r.url().includes('/assets/img/anim/') && !r.url().endsWith('/still.webp')) clipRequests.push(r.url().split('/assets/img/anim/')[1]); });
  if (throttle > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
  await page.goto(base + PAGES[pageName].url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(settle);
  return { ctx, page, errors, failed, clipRequests };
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
// Photograph the clip until the performances started so far have all ended.
async function filmUntilRest(page, i, sel, name, maxS, act, shoot = true) {
  const cells = [], t0 = Date.now();
  let k = 0, seenPlay = false, actDone = false;
  const run = (act ? act() : Promise.resolve()).then(() => { actDone = true; });
  await page.waitForTimeout(150);
  while (Date.now() - t0 < maxS * 1000) {
    const st = await page.evaluate((j) => { const c = window.__anim.clips[j]; return { started: c.started, ended: c.perfs.length, shown: c.shown }; }, i);
    const box = shoot ? await boxOf(page, sel) : { height: 0 };
    if (box.height > 60 && box.y < 2000) {
      const f = `${name}-${String(++k).padStart(3, '0')}.png`;
      await page.screenshot({ path: path.join(frameDir, f), clip: box });
      cells.push(`<figure><img src="${f}"><figcaption>${((Date.now() - t0) / 1000).toFixed(2)}s · ${st.shown}</figcaption></figure>`);
    }
    if (st.started > st.ended) seenPlay = true;
    if (actDone && (seenPlay || st.ended > 0) && st.started === st.ended && Date.now() - t0 > 1500) { await page.waitForTimeout(300); break; }
    await page.waitForTimeout(shoot ? 60 : 200);
  }
  await run;
  return cells;
}
const runOf = (pageName, clip, size, throttle, filmed, st, o) => {
  const perf = st.perfs[0];
  return { page: pageName, clip, size, cpu: `${throttle}x`, filmed, performances: st.perfs.length, started: st.started, ...(perf ? judge(clip, perf) : { missing: true }),
    firstDrawOnScreen: st.firstDrawOnScreen, bytes: st.bytes, peakDecodedMB: +(st.peak / 1048576).toFixed(1), loopAvgMs: +(st.sum / Math.max(1, st.n)).toFixed(3), loopMaxMs: +st.max.toFixed(2),
    drawMaxMs: +st.maxDraw.toFixed(2), feedMaxMs: +st.maxPump.toFixed(2), loopFrames: st.n, framesOver2ms: st.over2 || 0, errors: o.errors.length, failed: o.failed.length };
};

const QUICK = process.argv.includes('--quick');   // the measuring passes only: no film, static or reduced passes
const STATIC_ONLY = process.argv.includes('--static');   // the static-parts pass only
for (const pageName of STATIC_ONLY ? [] : Object.keys(PAGES)) for (const size of Object.keys(SIZES)) for (const throttle of [1, 4]) for (const filmed of throttle === 1 && !QUICK ? [false, true] : [false]) {
  const o = await open(pageName, size, throttle, {}, filmed && pageName === 'connect' ? 0 : 800);   // connect: film from the start
  const { page } = o;
  const clips = [];
  for (const c of PAGES[pageName].clips) clips.push({ ...c, i: await idxOf(page, c.sel) });
  for (const [n, c] of clips.entries()) {
    const go = pageName === 'index' ? () => scrollToClip(page, c.sel, n === 0) : () => Promise.resolve();
    if (filmed) {
      const cells = await filmUntilRest(page, c.i, c.sel, `${pageName}-${c.clip}-view-${size}`, 40, async () => { await go(); await waitPerfs(page, c.i, 1); });
      const st = await S(page, c.i);
      const run = runOf(pageName, c.clip, size, throttle, filmed, st, o);
      report.runs.push(run);
      await sheet(`${pageName}-${c.clip}-view-${size}`, cells, `${pageName} · ${c.clip} · view (${run.story}) · ${size} · ${run.frames} frames · skipped ${run.skipped} · stalls ${run.stalls} · longest hold beyond plan ${run.maxBeyondMs} ms`);
    } else {
      await go();
      await waitPerfs(page, c.i, 1);
      report.runs.push(runOf(pageName, c.clip, size, throttle, filmed, await S(page, c.i), o));
    }
  }
  if (pageName === 'index') {
    const a = await S(page, clips[0].i), b = await S(page, clips[1].i);
    report.runs.at(-1).peakBothMB = +((a.peak + b.peak) / 1048576).toFixed(1);
  }
  for (const c of clips) {
    // Pokes, after the view: desktop 5 hovers in 10 s, phone a tap. In every pass; filmed in film passes.
    await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); scrollBy({ top: r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' }); }, c.sel);
    await page.waitForTimeout(2600);
    const before = await S(page, c.i);
    const mid = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, c.sel);
    const tag = { page: pageName, clip: c.clip, size, cpu: `${throttle}x`, filmed };
    if (size === 'desktop') {
      const cells = await filmUntilRest(page, c.i, c.sel, `${pageName}-${c.clip}-hover`, 24, async () => {
        for (let k = 0; k < 5; k++) { await page.mouse.move(mid.x, mid.y, { steps: 3 }); await page.waitForTimeout(1000); await page.mouse.move(5, 5, { steps: 3 }); await page.waitForTimeout(1000); }
      }, filmed);
      const after = await S(page, c.i);
      const h = { ...tag, hovers: 5, seconds: 10, started: after.started - before.started, ignored: after.pokesIgnored - before.pokesIgnored, perfs: after.perfs.slice(before.perfs.length).map((p) => judge(c.clip, p)) };
      report.hover.push(h);
      if (filmed) await sheet(`${pageName}-${c.clip}-hover`, cells, `${pageName} · ${c.clip} · 5 hovers in 10 s · ${h.started} performance(s) started · ${h.perfs.map((p) => `${p.story}: skipped ${p.skipped}, stalls ${p.stalls}`).join(' · ')}`);
    } else {
      const cells = await filmUntilRest(page, c.i, c.sel, `${pageName}-${c.clip}-tap`, 16, async () => { await page.touchscreen.tap(mid.x, mid.y); }, filmed);
      const after = await S(page, c.i);
      const t = { ...tag, perfs: after.perfs.slice(before.perfs.length).map((p) => judge(c.clip, p)) };
      report.tap.push(t);
      if (filmed) await sheet(`${pageName}-${c.clip}-tap`, cells, `${pageName} · ${c.clip} · a tap on phone · ${t.perfs.map((p) => `${p.story}: ${p.frames} frames, skipped ${p.skipped}, stalls ${p.stalls}`).join(' · ')}`);
    }
  }
  report.runs.at(-1).errorsList = o.errors; report.runs.at(-1).failedList = o.failed;
  await o.ctx.close();
}

// Static parts: compare the never-moving parts of the canvas at every new frame with the first frame.
for (const pageName of QUICK ? [] : Object.keys(PAGES)) {
  const o = await open(pageName, 'desktop', 1);
  const { page } = o;
  // Each new frame is copied into a separate read-back canvas, so the player's own canvas is never read
  // (reading it can move it to another backend mid-test). Regions: the skeleton's wardrobe left of the
  // mask box (the left door up to x 286 of 624, where the mask's soft edge starts); the ball outside its dome.
  const boxes = Object.fromEntries(['skeleton-closet', 'crystal-ball'].map((n) => [n === 'crystal-ball' ? 'ball' : 'skeleton', JSON.parse(fs.readFileSync(path.join(root, 'assets/img/anim', n, 'anim.json'), 'utf8')).box]));
  await page.evaluate(([sels, boxes]) => {
    window.__static = {};
    for (const s of sels) {
      const el = document.querySelector(s.sel), i = [...document.querySelectorAll('[data-anim]')].indexOf(el);
      const r = { clip: s.clip, frames: 0, maxLevels: 0, changedPixels: 0, pixels: 0, last: null, ref: null };
      window.__static[s.clip] = r;
      const bx = boxes[s.clip].x;
      const keep = s.clip === 'skeleton' ? (x) => x < bx : (x, y, W, H) => Math.hypot(x / W - 0.5, (y / H - 0.4) * 1.25) > 0.48;
      let rb = null;
      const tick = () => {
        const st = window.__anim.clips[i], cv = el.querySelector('canvas');
        if (cv && el.classList.contains('is-anim') && st.shown !== r.last) {
          r.last = st.shown;
          const W = cv.width, H = cv.height;
          rb ||= new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
          rb.clearRect(0, 0, W, H); rb.drawImage(cv, 0, 0);
          const d = rb.getImageData(0, 0, W, H).data;
          if (!r.ref) { r.ref = d; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (keep(x, y, W, H) && d[(y * W + x) * 4 + 3] > 0) r.pixels++; }
          else for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (keep(x, y, W, H)) {
            const k = (y * W + x) * 4; let m = 0;
            for (let c = 0; c < 4; c++) { const v = Math.abs(d[k + c] - r.ref[k + c]); if (v > m) m = v; }
            if (m) r.changedPixels++; if (m > r.maxLevels) r.maxLevels = m;
          }
          r.frames++;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }, [PAGES[pageName].clips, boxes]);
  for (const [n, c] of PAGES[pageName].clips.entries()) {
    const i = await idxOf(page, c.sel);
    if (pageName === 'index') await scrollToClip(page, c.sel, n === 0);
    await waitPerfs(page, i, 1);
    await page.waitForTimeout(2600);
    const mid = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, c.sel);
    await page.mouse.move(mid.x, mid.y, { steps: 3 });   // and one poke, so every story is covered
    await waitPerfs(page, i, 2, 20000);
    await page.mouse.move(5, 5);
  }
  const st = await page.evaluate(() => Object.values(window.__static).map(({ ref, last, ...r }) => r));
  for (const r of st) report.static.push({ page: pageName, region: r.clip === 'skeleton' ? `wardrobe left of the mask box (x < ${boxes.skeleton.x} of 624: left side, left door)` : 'ball outside the dome (cushion, tassel, rim)', ...r });
  await o.ctx.close();
}

// Reduced motion: the stills, and no clip requests.
for (const pageName of QUICK || STATIC_ONLY ? [] : Object.keys(PAGES)) for (const size of Object.keys(SIZES)) {
  const o = await open(pageName, size, 1, { reducedMotion: 'reduce' });
  const { page } = o;
  for (const c of PAGES[pageName].clips) {
    await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); scrollBy({ top: r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' }); }, c.sel);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(shots, `anim-reduced-${pageName}-${c.clip}-${size}.png`), clip: await boxOf(page, c.sel) });
    const r = await page.evaluate((s) => { const el = document.querySelector(s); return { playing: el.classList.contains('is-anim'), canvas: !!el.querySelector('canvas') && getComputedStyle(el.querySelector('canvas')).display !== 'none', still: el.querySelector('img').currentSrc.split('/').pop() }; }, c.sel);
    report.reduced.push({ page: pageName, clip: c.clip, size, ...r, clipRequests: o.clipRequests.length, errors: o.errors.length });
  }
  await o.ctx.close();
}
await browser.close();
server.close();
if (!QUICK && !STATIC_ONLY) fs.writeFileSync(path.join(shots, 'anim-report.json'), JSON.stringify(report, null, 2));
const short = (r) => { const { errorsList, failedList, ...k } = r; return k; };
console.log(JSON.stringify(report.runs.map(short)));
console.log(JSON.stringify({ hover: report.hover.map(({ perfs, ...h }) => ({ ...h, perfs: perfs.map((p) => `${p.story} ok=${p.storyOk} skipped=${p.skipped} stalls=${p.stalls} beyond=${p.maxBeyondMs}`) })), tap: report.tap.map((t) => ({ ...t, perfs: t.perfs.map((p) => `${p.story} ok=${p.storyOk} skipped=${p.skipped} stalls=${p.stalls} beyond=${p.maxBeyondMs}`) })) }));
console.log(JSON.stringify({ static: report.static, reduced: report.reduced }));
