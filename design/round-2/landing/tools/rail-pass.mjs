// The rail plays once: checks and films for design/round-2/RAIL-PASS-AND-EYES.md.
// Run from the repo root:  node design/round-2/landing/tools/rail-pass.mjs [--no-film]
//
// Desktop 1440x900 and phone 390x844, at 1x and 4x CPU. Every check runs in a fresh tab unless it says so.
//   pass      the first pass at reading pace (900 px/s, page time) from above the rail to below it: the
//             largest swing, the rail at its end, parked, the section's new height, and how far the first
//             element below the section moved on screen when it shrank.
//   after     then the page scrolled top to bottom and back at 1600 px/s: how far the rail moved.
//   tab       a reload in the same tab: parked at its start, one screen tall.
//   fast      scrolls of 3000 and 6000 px/s through the rail: the rail's top speed (in page px/s at the
//             steepest part of the map, so it compares with the cap) and the largest swing. Then 3000 px/s
//             that stops inside the rail: the rail eases on to where it belongs.
//   jumps     every in-page link and the brand link, clicked from the top and from the bottom, and the Home,
//             End, Page Up and Page Down keys: pan frames (the rail moving while nobody drags) and the
//             largest swing; back and forward after a link.
//   hash      a load of index.html#agents: the target on screen, the rail parked.
//   input     parked: a drag, a sideways wheel (desktop) or a sideways swipe and an up swipe (phone), and Tab
//             to the first soul: the rail moves, hit boxes keep their shape and height, a vertical move
//             scrolls the page and leaves the rail.
// Film (1x, unless --no-film): shots/rail-pass-<size>.png (the first pass), rail-jump-<size>.png (For agents
// from the top), rail-fast-<size>.png (3000 px/s). Results: shots/rail-pass-report.json.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '..');
const shots = path.join(root, 'shots');
const frameDir = path.join(shots, 'rail-pass');
fs.rmSync(frameDir, { recursive: true, force: true });
fs.mkdirSync(frameDir, { recursive: true });
const FILM = !process.argv.includes('--no-film');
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
const report = { when: new Date().toISOString(), cap: null, runs: [] };

async function open(size, cpu, url = '/index.html', ctx0 = null) {
  const ctx = ctx0 || await browser.newContext(SIZES[size]);
  const page = await ctx.newPage();
  const errors = [], failed = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('requestfailed', (r) => failed.push(r.url()));
  page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
  if (cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu }); }
  await page.goto(base + url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  await page.evaluate(SAMPLER);
  return { ctx, page, errors, failed };
}
// Per animation frame: rail x, scroll, the largest swing of a soul on screen, and whether anyone drags.
const SAMPLER = `(() => {
  const R = window.__rail; window.__smp = { on: false, rows: [] };
  const f = (ft) => {
    const S = window.__smp;
    if (S.on) {
      let mx = 0; for (const s of R.souls) if (s.visible && Math.abs(s.th) > mx) mx = Math.abs(s.th);
      S.rows.push({ t: ft, x: R.rail.x, y: scrollY, deg: mx * 57.2958, parked: R.P.parked, drag: document.querySelector('.souls').classList.contains('is-dragging'),
        onScreen: (() => { const r = document.querySelector('.souls-stage').getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })() });
    }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
})()`;
const rec = (page, on) => page.evaluate((on) => { window.__smp.on = on; if (on) window.__smp.rows = []; }, on);
const rows = (page) => page.evaluate(() => window.__smp.rows);
// Scroll with scrollTo each frame at v px/s of page time from y0 to y1 (stops at y1).
const glide = (page, y0, y1, v) => page.evaluate(async ([y0, y1, v]) => {
  scrollTo({ top: y0, behavior: 'instant' });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // Relative steps (scrollBy), like a wheel, so the page's own scroll correction (when the section shrinks)
  // is kept: the glide covers |y1 - y0| px of scrolling, wherever that lands.
  await new Promise((done) => { let moved = 0, last = performance.now(); const dir = Math.sign(y1 - y0), total = Math.abs(y1 - y0);
    const step = (now) => { let d = v * Math.max(0, now - last) / 1000; last = now;
      if (moved + d >= total) { scrollBy({ top: dir * (total - moved), behavior: 'instant' }); done(); return; }
      moved += d; scrollBy({ top: dir * d, behavior: 'instant' }); requestAnimationFrame(step); };
    requestAnimationFrame(step); });
}, [y0, y1, v]);
const geo = (page) => page.evaluate(() => { const G = window.__rail.G; return { secTop: G.secTop, secH: G.secH, travel: G.travel, vh: G.vh, vw: G.vw, railPerScroll: G.railPerScroll, max: document.documentElement.scrollHeight - innerHeight }; });
const state = (page) => page.evaluate(() => { const R = window.__rail; return { x: R.rail.x, parked: R.P.parked, why: R.P.why, park: R.P.park, shift: R.P.shift || null, secH: document.querySelector('.souls').offsetHeight, vh: innerHeight, scrollY, tape: document.querySelector('.tape-count').textContent }; });
// Pan frames: the rail moving on screen while nobody drags. A move while the section is off screen (the
// parked rail set to its end before a jump) is counted apart: nobody can see it.
const pans = (R) => {
  let n = 0, moved = 0, off = 0;
  for (let k = 1; k < R.length; k++) { const d = Math.abs(R[k].x - R[k - 1].x); if (d > 0.5 && !R[k].drag) { if (R[k].onScreen || R[k - 1].onScreen) { n++; moved += d; } else off++; } }
  return { panFrames: n, panPx: +moved.toFixed(1), offScreenMoves: off };
};
const maxDeg = (R) => +Math.max(0, ...R.filter((r) => r.onScreen).map((r) => r.deg)).toFixed(2);
// The rail's top speed over any 100 ms window, divided by k (rail px per page px) to compare with the cap.
const speed = (R, k) => { let m = 0, j = 0; for (let i = 0; i < R.length; i++) { while (R[i].t - R[j].t > 100) j++; const dt = (R[i].t - R[j].t) / 1000; if (dt >= 0.08) m = Math.max(m, Math.abs(R[i].x - R[j].x) / dt); } return m / k; };

async function sheet(name, cells, title) {
  const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#111;color:#bbb;font:12px ui-monospace,Consolas,monospace}h1{font-size:13px;font-weight:400;margin:10px 14px}main{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding:0 14px 14px}figure{margin:0}img{width:100%;display:block}</style><h1>${title}</h1><main>${cells.join('')}</main>`;
  fs.writeFileSync(path.join(frameDir, `_sheet-${name}.html`), html);
  const sc = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const sp = await sc.newPage();
  await sp.goto(`${base}/shots/rail-pass/_sheet-${name}.html`, { waitUntil: 'load' });
  await sp.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true });
  await sc.close();
}
// Film while fn runs: a screenshot every ~140 ms, captioned with the rail's x and the scroll.
async function film(page, name, fn, title) {
  const cells = []; let done = false; const t0 = Date.now();
  const run = fn().then(() => { done = true; });
  while (!done && cells.length < 60) {
    const s = await state(page);
    const f = `${name}-${String(cells.length + 1).padStart(2, '0')}.png`;
    await page.screenshot({ path: path.join(frameDir, f) });
    cells.push(`<figure><img src="${f}"><figcaption>${((Date.now() - t0) / 1000).toFixed(2)} s · rail ${Math.round(s.x)} · scroll ${Math.round(s.scrollY)}${s.parked ? ' · parked' : ''}</figcaption></figure>`);
    await page.waitForTimeout(140);
  }
  await run;
  await sheet(name, cells, title);
}

for (const size of Object.keys(SIZES)) for (const cpu of [1, 4]) {
  const R = { size, cpu: `${cpu}x` };
  const filmIt = false;   // measuring runs take no screenshots; the films are separate runs (below)
  // pass, after, tab
  {
    const o = await open(size, cpu);
    const g = await geo(o.page);
    report.cap = { calmScrollPagePxPerS: await o.page.evaluate(() => window.__rail.K.calmScroll), calmAccel: await o.page.evaluate(() => window.__rail.K.calmAccel) };
    const y0 = g.secTop - g.vh * 0.25, y1 = g.secTop + g.secH + 300;
    await rec(o.page, true);
    const go = () => glide(o.page, y0, y1, 900).then(() => o.page.waitForTimeout(600));
    if (filmIt) await film(o.page, `rail-pass-${size}`, go, `the first pass · ${size} · 900 px/s down through the rail, then on below it`); else await go();
    await rec(o.page, false);
    const A = await rows(o.page), s = await state(o.page);
    const before = A.filter((r) => !r.parked);
    const endX = before.length ? before.at(-1).x : null;
    R.pass = { scrollPxPerS: 900, maxDeg: maxDeg(before), railAtEndBeforePark: endX != null && Math.abs(endX + g.travel) < 1, parked: s.parked, why: s.why, sectionHeightScreens: +(s.secH / s.vh).toFixed(3), belowShiftPx: s.shift && s.shift.below, removedPx: s.shift && s.shift.removed, tape: s.tape };
    // after: top to bottom and back
    const g2 = await geo(o.page);
    await rec(o.page, true);
    await glide(o.page, 0, g2.max, 1600); await glide(o.page, g2.max, 0, 1600);
    await rec(o.page, false);
    const B = await rows(o.page);
    R.after = { railMovedPx: +(Math.max(...B.map((r) => r.x)) - Math.min(...B.map((r) => r.x))).toFixed(2), ...pans(B), maxDeg: maxDeg(B) };
    // tab: a reload in the same tab
    await o.page.reload({ waitUntil: 'load' }); await o.page.waitForTimeout(700); await o.page.evaluate(SAMPLER);
    const t = await state(o.page);
    R.tab = { parked: t.parked, why: t.why, atStart: Math.abs(t.x) < 1, sectionHeightScreens: +(t.secH / t.vh).toFixed(3) };
    R.errors = [...o.errors]; R.failed = [...o.failed];
    await o.ctx.close();
  }
  // fast
  R.fast = [];
  for (const v of [3000, 6000]) {
    const o = await open(size, cpu);
    const g = await geo(o.page);
    await rec(o.page, true);
    const go = () => glide(o.page, g.secTop - g.vh * 0.25, g.secTop + g.secH - g.vh * 0.6, v).then(() => o.page.waitForTimeout(4000));
    if (filmIt && v === 3000) await film(o.page, `rail-fast-${size}`, go, `a fast scroll · ${size} · 3000 px/s through the rail, then a stop near its end`); else await go();
    await rec(o.page, false);
    const A = await rows(o.page);
    R.fast.push({ scrollPxPerS: v, railTopSpeedPagePxPerS: Math.round(speed(A.filter((r) => !r.parked), g.railPerScroll)), physicsTopSpeedPagePxPerS: Math.round(await o.page.evaluate(() => window.__rail.stats.maxV || 0)), maxDeg: maxDeg(A), endsInPlace: Math.abs(A.at(-1).x - (await o.page.evaluate(() => window.__rail.rail.goal))) < 1 });
    R.errors.push(...o.errors); R.failed.push(...o.failed);
    await o.ctx.close();
  }
  {   // stops inside the rail after a burst: eases on
    const o = await open(size, cpu);
    const g = await geo(o.page);
    await rec(o.page, true);
    await glide(o.page, g.secTop - g.vh * 0.25, g.secTop + (g.secH - g.vh) * 0.5, 3000);
    await o.page.waitForTimeout(3000);
    await rec(o.page, false);
    const A = await rows(o.page);
    const goal = await o.page.evaluate(() => window.__rail.rail.goal);
    R.fast.push({ scrollPxPerS: 3000, stopsInside: true, railTopSpeedPagePxPerS: Math.round(speed(A, g.railPerScroll)), physicsTopSpeedPagePxPerS: Math.round(await o.page.evaluate(() => window.__rail.stats.maxV || 0)), maxDeg: maxDeg(A), endsInPlace: Math.abs(A.at(-1).x - goal) < 1 });
    await o.ctx.close();
  }
  // jumps
  R.jumps = [];
  const LINKS = [['skip', 'a.skip'], ['brand', 'a.brand'], ['nav Sell', '.topnav a[href="#sell"]'], ['nav For agents', '.topnav a[href="#agents"]'], ['hero Sell your soul', '.hero a.patch[href="#sell"]'], ['cta Sell your soul', '.cta a.patch[href="#sell"]']];
  for (const from of ['top', 'bottom']) for (const [label, sel] of LINKS) {
    const o = await open(size, cpu);
    const g = await geo(o.page);
    if (from === 'bottom') { await o.page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), g.max); await o.page.waitForTimeout(500); }
    const exists = await o.page.evaluate((s) => !!document.querySelector(s), sel);
    if (!exists) { R.jumps.push({ from, link: label, missing: true }); await o.ctx.close(); continue; }
    await rec(o.page, true);
    // The link may be off screen (the header from the bottom): focus it without scrolling and press Enter,
    // which is the same jump as a click.
    const goKey = async () => { await o.page.evaluate((s) => document.querySelector(s).focus({ preventScroll: true }), sel); await o.page.keyboard.press('Enter'); await o.page.waitForTimeout(2200); };
    if (filmIt && from === 'top' && label === 'nav For agents') await film(o.page, `rail-jump-${size}`, goKey, `a jump · ${size} · "For agents" from the top: past the rail with no pan`); else await goKey();
    await rec(o.page, false);
    const A = await rows(o.page), s = await state(o.page);
    R.jumps.push({ from, link: label, ...pans(A), maxDeg: maxDeg(A), parked: s.parked, scrollY: Math.round(s.scrollY) });
    R.errors.push(...o.errors); R.failed.push(...o.failed);
    await o.ctx.close();
  }
  for (const key of ['End', 'Home', 'PageDown', 'PageUp']) {
    const o = await open(size, cpu);
    const g = await geo(o.page);
    // End from the top; Home from the bottom; Page Down from just above the rail; Page Up from mid-rail.
    const start = { End: 0, Home: g.max, PageDown: g.secTop - g.vh * 0.5, PageUp: g.secTop + (g.secH - g.vh) * 0.4 }[key];
    await o.page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), start); await o.page.waitForTimeout(1200);
    await o.page.evaluate(() => document.activeElement && document.activeElement.blur());
    await rec(o.page, true);
    await o.page.keyboard.press(key); await o.page.waitForTimeout(2000);
    await rec(o.page, false);
    const A = await rows(o.page), s = await state(o.page);
    R.jumps.push({ from: `scroll ${Math.round(start)}`, key, ...pans(A), maxDeg: maxDeg(A), parked: s.parked, scrollY: Math.round(s.scrollY) });
    await o.ctx.close();
  }
  {   // back and forward after a link
    const o = await open(size, cpu);
    await o.page.evaluate(() => document.querySelector('.topnav a[href="#agents"]').focus({ preventScroll: true }));
    await o.page.keyboard.press('Enter'); await o.page.waitForTimeout(2000);
    await rec(o.page, true);
    await o.page.goBack(); await o.page.waitForTimeout(2000);
    const back = await state(o.page);
    await o.page.goForward(); await o.page.waitForTimeout(2000);
    await rec(o.page, false);
    const A = await rows(o.page), s = await state(o.page);
    R.jumps.push({ from: '#agents', key: 'back, then forward', ...pans(A), maxDeg: maxDeg(A), parked: s.parked, backScrollY: Math.round(back.scrollY), forwardScrollY: Math.round(s.scrollY) });
    await o.ctx.close();
  }
  // hash
  {
    const o = await open(size, cpu, '/index.html#agents');
    await o.page.waitForTimeout(800);
    const s = await state(o.page);
    const t = await o.page.evaluate(() => Math.round(document.getElementById('agents').getBoundingClientRect().top));
    const g = await geo(o.page);
    R.hash = { parked: s.parked, why: s.why, railAtEnd: Math.abs(s.x + g.travel) < 1, agentsTopOnScreenPx: t, sectionHeightScreens: +(s.secH / s.vh).toFixed(3) };
    R.errors.push(...o.errors); R.failed.push(...o.failed);
    await o.ctx.close();
  }
  // input, parked (after a pass by a jump to #agents, then back up to the rail)
  {
    const o = await open(size, cpu, '/index.html#agents');
    const g = await geo(o.page);
    await o.page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), g.secTop); await o.page.waitForTimeout(800);
    const hit = () => o.page.evaluate(() => { const h = [...document.querySelectorAll('.soul .hit')].map((e) => e.getBoundingClientRect()); return { x: window.__rail.rail.x, boxes: h.map((r) => [r.left, r.top, r.width, r.height]) }; });
    const stage = await o.page.evaluate(() => { const r = document.querySelector('.track').getBoundingClientRect(); return { x: innerWidth / 2, y: r.top + r.height * 0.75 }; });
    const shapeKept = (a, b) => a.boxes.every((q, i) => Math.abs(q[1] - b.boxes[i][1]) < 0.5 && Math.abs(q[2] - b.boxes[i][2]) < 0.5 && Math.abs(q[3] - b.boxes[i][3]) < 0.5 && Math.abs((q[0] - a.x) - (b.boxes[i][0] - b.x)) < 1);
    const I = {};
    await rec(o.page, true);
    let a = await hit();
    if (size === 'desktop') {
      await o.page.mouse.move(stage.x, stage.y); await o.page.mouse.down();
      await o.page.mouse.move(stage.x + 400, stage.y + 10, { steps: 20 }); await o.page.mouse.up(); await o.page.waitForTimeout(900);
      let b = await hit(); I.drag = { railMovedPx: +(b.x - a.x).toFixed(1), hitBoxesKeepShape: shapeKept(a, b), url: await o.page.evaluate(() => location.hash) };
      a = b; const y0 = await o.page.evaluate(() => scrollY);
      await o.page.mouse.wheel(-300, 0); await o.page.waitForTimeout(900);
      b = await hit(); I.sidewaysWheel = { railMovedPx: +(b.x - a.x).toFixed(1), pageScrolledPx: (await o.page.evaluate(() => scrollY)) - y0 };
      a = b; const y1 = await o.page.evaluate(() => scrollY);
      await o.page.mouse.wheel(0, 200); await o.page.waitForTimeout(900);
      b = await hit(); I.verticalWheel = { railMovedPx: +(b.x - a.x).toFixed(1), pageScrolledPx: (await o.page.evaluate(() => scrollY)) - y1 };
      await o.page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), g.secTop); await o.page.waitForTimeout(500);
    } else {
      const cdp = await o.ctx.newCDPSession(o.page);
      const swipe = async (dx, dy) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stage.x, y: stage.y }] });
        for (let k = 1; k <= 12; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: stage.x + dx * k / 12, y: stage.y + dy * k / 12 }] }); await o.page.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await o.page.waitForTimeout(900);
      };
      await swipe(250, 8);
      let b = await hit(); I.sidewaysSwipe = { railMovedPx: +(b.x - a.x).toFixed(1), hitBoxesKeepShape: shapeKept(a, b), url: await o.page.evaluate(() => location.hash) };
      a = b; const y0 = await o.page.evaluate(() => scrollY);
      await swipe(6, -220);
      b = await hit(); I.upSwipe = { railMovedPx: +(b.x - a.x).toFixed(1), pageScrolledPx: (await o.page.evaluate(() => scrollY)) - y0 };
      await o.page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), g.secTop); await o.page.waitForTimeout(500);
    }
    // Keyboard: Tab from the link before the rail to the first soul.
    a = await hit();
    await o.page.focus('.fallback a'); await o.page.keyboard.press('Tab'); await o.page.waitForTimeout(1500);
    const b = await hit();
    const tagOn = await o.page.evaluate(() => { const r = document.activeElement.closest('.soul').querySelector('.tag').getBoundingClientRect(); return r.left >= -4 && r.right <= innerWidth + 4; });
    I.keyboard = { railMovedPx: +(b.x - a.x).toFixed(1), focusedTagOnScreen: tagOn };
    await rec(o.page, false);
    I.maxDeg = maxDeg(await rows(o.page));
    R.input = I;
    R.errors.push(...o.errors); R.failed.push(...o.failed);
    await o.ctx.close();
  }
  R.errors = R.errors.length; R.failed = R.failed.length;
  report.runs.push(R);
  console.log(JSON.stringify(R));
}
// Films, at 1x, in their own tabs (screenshots slow the page, so they are not measured).
if (FILM) for (const size of Object.keys(SIZES)) {
  {
    const o = await open(size, 1); const g = await geo(o.page);
    await film(o.page, `rail-pass-${size}`, () => glide(o.page, g.secTop - g.vh * 0.25, g.secTop + g.secH + 300, 900).then(() => o.page.waitForTimeout(600)),
      `the first pass · ${size} · 900 px/s down through the rail, then on below it (it parks out of view)`);
    await o.ctx.close();
  }
  {
    const o = await open(size, 1); const g = await geo(o.page);
    await film(o.page, `rail-fast-${size}`, () => glide(o.page, g.secTop - g.vh * 0.25, g.secTop + g.secH - g.vh * 0.6, 3000).then(() => o.page.waitForTimeout(2500)),
      `a fast scroll · ${size} · 3000 px/s into the rail; the rail follows at ${report.cap.calmScrollPagePxPerS} px/s at most, then eases to its place`);
    await o.ctx.close();
  }
  {
    const o = await open(size, 1);
    await film(o.page, `rail-jump-${size}`, async () => { await o.page.evaluate(() => document.querySelector('.topnav a[href="#agents"]').focus({ preventScroll: true })); await o.page.keyboard.press('Enter'); await o.page.waitForTimeout(2200); },
      `a jump · ${size} · "For agents" from the top: the rail is parked first, so the page passes it with no pan`);
    await o.ctx.close();
  }
}
await browser.close();
server.close();
fs.writeFileSync(path.join(shots, 'rail-pass-report.json'), JSON.stringify(report, null, 2));
