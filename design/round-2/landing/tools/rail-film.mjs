// Films and measures the hanging-souls rail.
// Run from the repo root:  node design/round-2/landing/tools/rail-film.mjs [--no-video]
//
// For desktop (1440x900) and phone (390x844) it drives a scripted scroll, in page time:
//   idle 1.0 s above the section -> steady scroll 900 px/s for 0.9 s -> 2.0 s rest
//   -> a fling (4200 px/s, decaying with a 0.22 s time constant, about 920 px) -> 3.0 s of settling.
// Pass 1 measures without screenshots (thread angles, loop cost per frame).
// Pass 2 takes a frame about every 120 ms and builds a contact sheet: shots/rail-film-<size>.png.
// Pass 3 (desktop) records shots/video/rail-desktop.webm.
// Also: reduced-motion stills (shots/rail-reduced-<size>.png) and a keyboard check.
// Results: shots/rail-report.json. Writes only inside the landing folder.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '..');
const shots = path.join(root, 'shots');
const frameDir = path.join(shots, 'rail-film');
const videoDir = path.join(shots, 'video');
fs.rmSync(frameDir, { recursive: true, force: true });
fs.mkdirSync(frameDir, { recursive: true });
fs.mkdirSync(videoDir, { recursive: true });
const wantVideo = !process.argv.includes('--no-video');

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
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
const report = { when: new Date().toISOString(), sizes: {} };

// In-page scroll driver. Phases are in seconds of page time; returns when finished.
const DRIVE = `(async () => {
  const sec = document.getElementById('souls');
  const top0 = sec.getBoundingClientRect().top + scrollY - innerHeight * 0.25;
  scrollTo({ top: top0, behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 300));
  window.__rail.stats.samples = []; window.__rail.stats.record = true;
  window.__rail.stats.n = 0; window.__rail.stats.sum = 0; window.__rail.stats.max = 0;
  const P = { idle: 1.0, steady: 0.9, rest: 2.0, fling: 0.9, settle: 3.0 };
  const t0 = performance.now(); let y = top0, last = t0; const phases = [];
  let acc = 0; for (const k in P) { phases.push([k, acc, acc + P[k]]); acc += P[k]; }
  window.__phases = phases.map(([k, a, b]) => ({ k, a: t0 + a * 1000, b: t0 + b * 1000 }));
  await new Promise((done) => {
    function step(now) {
      // A rAF timestamp is the frame's start, which can be a little before t0: clamp, or the first
      // frame finds no phase and the drive ends at once (the old "2 frames" / "null samples" flake).
      const t = Math.max(0, (now - t0) / 1000), dt = Math.max(0, (now - last) / 1000); last = Math.max(now, last);
      const ph = phases.find(([, a, b]) => t >= a && t < b);
      if (!ph) { done(); return; }
      let v = 0;
      if (ph[0] === 'steady') v = 900;
      if (ph[0] === 'fling') v = 4200 * Math.exp(-(t - ph[1]) / 0.22);
      y += v * dt;
      if (v) scrollTo({ top: y, behavior: 'instant' });
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
  window.__rail.stats.record = false;
  return true;
})()`;

async function openPage(name, extra = {}) {
  const ctx = await browser.newContext({ ...SIZES[name], ...extra });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base + '/index.html', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  // Let lazy soul images arrive (the page fetches them shortly after load).
  await page.evaluate(() => document.getElementById('souls').scrollIntoView());
  await page.waitForTimeout(1200);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(300);
  return { ctx, page, errors };
}

for (const name of Object.keys(SIZES)) {
  const out = {};
  // Pass 1: measure.
  {
    const { ctx, page, errors } = await openPage(name);
    await page.evaluate(DRIVE);
    const m = await page.evaluate(() => {
      const S = window.__rail.stats, ph = window.__phases, smp = S.samples;
      const inP = (k, from = 0) => smp.filter((s) => { const p = ph.find((q) => q.k === k); return s.t >= p.a + from && s.t < p.b; });
      const avg = (a, f) => (a.length ? a.reduce((x, s) => x + f(s), 0) / a.length : 0);
      const steady = inP('steady', 450);           // after the start-up swing
      const fling = [...inP('fling'), ...inP('settle')];
      const settleEnd = inP('settle', 2500);
      return {
        pin: document.querySelector('.souls').style.getPropertyValue('--pin'),
        idleMaxDeg: Math.max(...inP('idle').map((s) => s.max)),
        steadyMeanDeg: avg(steady, (s) => s.mean),
        steadyRailSpeed: avg(steady, (s) => Math.abs(s.v)),
        flingPeakDeg: Math.max(...fling.map((s) => s.max)),
        flingPeakRailSpeed: Math.max(...fling.map((s) => Math.abs(s.v))),
        settleEndMaxDeg: settleEnd.length ? Math.max(...settleEnd.map((s) => s.max)) : null,
        costAvgMs: S.sum / Math.max(1, S.n), costMaxMs: S.max, frames: S.n,
      };
    });
    out.measure = { ...m, errors };
    await ctx.close();
  }
  // Pass 2: film.
  {
    const { ctx, page, errors } = await openPage(name);
    const run = page.evaluate(DRIVE);
    const frames = [];
    const t0 = Date.now();
    let done = false;
    run.then(() => { done = true; });
    while (!done && frames.length < 90) {
      const f = path.join(frameDir, `${name}-${String(frames.length + 1).padStart(2, '0')}.png`);
      await page.screenshot({ path: f });
      frames.push({ f: path.basename(f), ms: Date.now() - t0 });
      await page.waitForTimeout(Math.max(0, 120 - ((Date.now() - t0) % 120)));
    }
    await run;
    const cols = name === 'phone' ? 10 : 6;
    const cells = frames.map((fr, i) => `<figure><img src="${fr.f}"><figcaption>${i + 1} · ${(fr.ms / 1000).toFixed(2)} s</figcaption></figure>`).join('');
    const sheet = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#111;color:#bbb;font:12px ui-monospace,Consolas,monospace}h1{font-size:13px;font-weight:400;margin:10px 14px}main{display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;padding:0 14px 14px}figure{margin:0}img{width:100%;display:block}figcaption{padding:2px 0}</style><h1>rail film · ${name} · idle, steady 900 px/s, rest, fling, settle · ${frames.length} frames</h1><main>${cells}</main>`;
    fs.writeFileSync(path.join(frameDir, `_sheet-${name}.html`), sheet);
    const sc = await browser.newContext({ viewport: { width: 1600, height: 900 } });
    const sp = await sc.newPage();
    await sp.goto(`${base}/shots/rail-film/_sheet-${name}.html`, { waitUntil: 'load' });
    await sp.screenshot({ path: path.join(shots, `rail-film-${name}.png`), fullPage: true });
    await sc.close();
    out.film = { frames: frames.length, errors };
    await ctx.close();
  }
  // Reduced motion: the static row.
  {
    const ctx = await browser.newContext({ ...SIZES[name], reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(base + '/index.html', { waitUntil: 'load' });
    await page.evaluate(() => document.getElementById('souls').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(shots, `rail-reduced-${name}.png`) });
    out.reduced = await page.evaluate(() => ({ live: document.querySelector('.souls').classList.contains('is-live'), eyedImages: [...document.querySelectorAll('.soul img')].every((i) => !i.src.includes('noeyes')) }));
    await ctx.close();
  }
  // Keyboard: Tab through every soul; each focused soul must be on screen.
  {
    const { ctx, page } = await openPage(name);
    await page.focus('.fallback a');
    const seen = [];
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(450);
      const r = await page.evaluate(() => {
        const a = document.activeElement;
        if (!a.closest('.soul')) return { done: true, label: a.textContent.trim().slice(0, 30) };
        const b = a.closest('.soul').querySelector('.tag').getBoundingClientRect();
        return { label: a.getAttribute('aria-label').split(',')[0].split('.')[0], onScreen: b.left >= -4 && b.right <= innerWidth + 4 && b.top >= 0 && b.bottom <= innerHeight };
      });
      if (r.done) break;
      seen.push(r);
    }
    out.keyboard = { tabbed: seen.length, allOnScreen: seen.every((s) => s.onScreen), offScreen: seen.filter((s) => !s.onScreen).map((s) => s.label) };
    await ctx.close();
  }
  // End hold: scroll into the hold; the rail must be at its end and still, the last slot fully on screen.
  {
    const { ctx, page, errors } = await openPage(name);
    const go = (k) => page.evaluate((k) => {
      const G = window.__rail.G; scrollTo({ top: G.secTop + G.moveRange + G.hold * k, behavior: 'instant' });
    }, k);
    await go(0.15); await page.waitForTimeout(2500);
    const a = await page.evaluate(() => {
      const G = window.__rail.G, r = window.__rail.rail;
      const t = document.querySelector('.is-empty .tag').getBoundingClientRect();
      return { railX: r.x, travel: G.travel, hold: G.hold, tagOnScreen: t.left >= 0 && t.right <= innerWidth && t.top >= 0 && t.bottom <= innerHeight,
        count: document.querySelector('.tape-count').textContent };
    });
    await page.screenshot({ path: path.join(shots, `rail-end-${name}.png`) });
    await go(0.85); await page.waitForTimeout(600);
    const b = await page.evaluate(() => ({ railX: window.__rail.rail.x, pinned: document.querySelector('.souls-stage').getBoundingClientRect().top === 0 }));
    out.hold = { holdPx: Math.round(a.hold), railAtEnd: Math.abs(a.railX + a.travel) < 1, stillThroughHold: Math.abs(a.railX - b.railX) < 1, pinnedAtHoldEnd: b.pinned, lastSlotOnScreen: a.tagOnScreen, tape: a.count, errors };
    await ctx.close();
  }
  // Hover (desktop): swing a soul hard, then rest the pointer on it. The hit box must not move and
  // the soul must come to rest; compare with the same swing and no pointer.
  if (name === 'desktop') {
    const { ctx, page, errors } = await openPage(name);
    await page.evaluate(() => { const G = window.__rail.G; scrollTo({ top: G.secTop + G.moveRange * 0.5, behavior: 'instant' }); });
    await page.waitForTimeout(2500);
    const pick = await page.evaluate(() => {
      const S = window.__rail.souls.filter((s) => !s.isEmpty && s.visible);
      const s = S[Math.floor(S.length / 2)]; window.__hoverSoul = s;
      const r = s.hit.getBoundingClientRect(); return { id: s.i, x: r.left + r.width / 2, y: r.top + r.height * 0.45, rect: [r.left, r.top, r.width, r.height].map(Math.round) };
    });
    const swingAndWait = async (hover) => {
      await page.mouse.move(5, 5);
      await page.waitForTimeout(400);
      await page.evaluate(() => { const s = window.__hoverSoul; s.th = 0; s.om = 1.6; });
      if (hover) await page.mouse.move(pick.x, pick.y, { steps: 4 });
      const deg = [];
      for (let i = 0; i < 4; i++) { await page.waitForTimeout(500); deg.push(await page.evaluate(() => Math.abs(window.__hoverSoul.th) * 57.3)); }
      const r = await page.evaluate(() => { const r = window.__hoverSoul.hit.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
      return { deg: deg.map((d) => +d.toFixed(1)), rect: r };
    };
    const free = await swingAndWait(false);
    const held = await swingAndWait(true);
    await page.waitForTimeout(300);
    const box = await page.evaluate(() => { const r = window.__hoverSoul.li.getBoundingClientRect(); return { x: Math.max(0, r.left - 60), y: 0, width: r.width + 120, height: innerHeight }; });
    await page.screenshot({ path: path.join(shots, 'rail-hover.png'), clip: box });
    out.hover = { soul: pick.id, freeDegEvery500ms: free.deg, hoverDegEvery500ms: held.deg, hitBoxStill: JSON.stringify(pick.rect) === JSON.stringify(held.rect), errors };
    await ctx.close();
  }
  // Closed eyes (desktop): hold every blink shut and photograph the souls whose eyeless renders had
  // the clearest stitched rings, open and shut, side by side: shots/rail-blink.png.
  if (name === 'desktop') {
    const { ctx, page, errors } = await openPage(name, { deviceScaleFactor: 2 });
    const ids = ['quiet-ledger', 'golden-hour', 'green-thumb', 'kerning'];
    const cells = [];
    for (const id of ids) {
      const ok = await page.evaluate(async (id) => {
        const s = window.__rail.souls.find((q) => q.noeyes && q.noeyes.includes(`soul-${id}-noeyes`));
        if (!s) return false;
        s.li.querySelector('a').focus();
        await new Promise((r) => setTimeout(r, 1500));
        document.activeElement.blur();
        await new Promise((r) => setTimeout(r, 1200));
        window.__blinkSoul = s;
        return true;
      }, id);
      if (!ok) { cells.push(`<figure><figcaption>${id}: not on the rail</figcaption></figure>`); continue; }
      for (const shut of [false, true]) {
        await page.evaluate((shut) => {
          const s = window.__blinkSoul;
          s.blink.value = () => (shut ? 1 : 0);
          s.drawn.b = 9;
        }, shut);
        await page.waitForTimeout(250);
        const box = await page.evaluate(() => { const r = window.__blinkSoul.art.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height * 0.6 }; });
        const f = `blink-${id}-${shut ? 'shut' : 'open'}.png`;
        await page.screenshot({ path: path.join(frameDir, f), clip: box });
        cells.push(`<figure><img src="${f}"><figcaption>${id} · ${shut ? 'eyes shut' : 'eyes open'}</figcaption></figure>`);
      }
    }
    const sheet = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#111;color:#bbb;font:12px ui-monospace,Consolas,monospace}main{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:10px}figure{margin:0}img{width:100%;display:block}</style><main>${cells.join('')}</main>`;
    fs.writeFileSync(path.join(frameDir, '_sheet-blink.html'), sheet);
    const sc = await browser.newContext({ viewport: { width: 1400, height: 600 } });
    const sp = await sc.newPage();
    await sp.goto(`${base}/shots/rail-film/_sheet-blink.html`, { waitUntil: 'load' });
    await sp.screenshot({ path: path.join(shots, 'rail-blink.png'), fullPage: true });
    await sc.close();
    out.blink = { souls: ids, errors };
    await ctx.close();
  }
  report.sizes[name] = out;
}

if (wantVideo) {
  const ctx = await browser.newContext({ ...SIZES.desktop, recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } } });
  const page = await ctx.newPage();
  await page.goto(base + '/index.html', { waitUntil: 'load' });
  await page.evaluate(() => document.getElementById('souls').scrollIntoView());
  await page.waitForTimeout(1200);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(300);
  await page.evaluate(DRIVE);
  const v = page.video();
  await ctx.close();
  const dest = path.join(videoDir, 'rail-desktop.webm');
  if (v) { await v.saveAs(dest); await v.delete().catch(() => {}); }
  report.video = path.relative(root, dest);
}

await browser.close();
server.close();
fs.writeFileSync(path.join(shots, 'rail-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
