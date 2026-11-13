#!/usr/bin/env node
// Screenshot and film-strip tool for the design prototypes.
//
// Usage (from the repo root):
//   node design/tools/shoot.mjs <prototype-folder> [--pages index,drop,summon]
//        [--frames 10] [--interval 450] [--settle 2500] [--video] [--out shots]
//
// Serves <prototype-folder> on 127.0.0.1 (random port), opens each page in
// headless Chrome at desktop and phone sizes, and writes PNGs plus report.json
// to <prototype-folder>/<out>/ (default shots/). Nothing outside that folder is written.

import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const argv = process.argv.slice(2);
if (!argv[0] || argv[0].startsWith('--')) {
  console.error('Usage: node design/tools/shoot.mjs <prototype-folder> [--pages index,drop,summon] [--frames 10] [--interval 450] [--settle 2500] [--video]');
  process.exit(2);
}

const root = path.resolve(argv[0]);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i > -1 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};
const pages = opt('pages', 'index,drop,summon').split(',').map((s) => s.trim()).filter(Boolean);
const frameCount = Math.max(1, Math.min(24, Number(opt('frames', '10'))));
const interval = Math.max(100, Number(opt('interval', '450')));
const settle = Math.max(0, Number(opt('settle', '2500')));
const wantVideo = argv.includes('--video');

// --out <dir>: output folder relative to the prototype folder (default "shots").
// Use a separate one (for example "shots/pages") when another designer is
// shooting the same folder: every run deletes and rewrites <out>/film.
const outRel = opt('out', 'shots').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
const outDir = path.resolve(root, outRel);
if (!outRel || !outDir.startsWith(root + path.sep)) {
  console.error('--out must be a folder inside the prototype folder, for example shots/pages');
  process.exit(2);
}
const filmDir = path.join(outDir, 'film');
const videoDir = path.join(outDir, 'video');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.glsl': 'text/plain; charset=utf-8', '.vert': 'text/plain; charset=utf-8', '.frag': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

function serve(dir) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(dir, '.' + rel);
      if (file !== dir && !file.startsWith(dir + path.sep)) {
        res.writeHead(403).end('forbidden');
        return;
      }
      if (rel === '/favicon.ico' && !existsSync(file)) {
        res.writeHead(204).end(); // keep the browser's automatic favicon request out of the error log
        return;
      }
      const body = await fs.readFile(file);
      res.writeHead(200, {
        'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const LAUNCHES = [
  { channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] },
  { channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  { channel: 'msedge', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
];

async function launch() {
  const errors = [];
  for (const l of LAUNCHES) {
    let browser;
    try {
      browser = await chromium.launch({ headless: true, ...l });
      const probe = await browser.newPage();
      const gl = await probe.evaluate(() => {
        const c = document.createElement('canvas');
        const g = c.getContext('webgl2') || c.getContext('webgl');
        if (!g) return null;
        const dbg = g.getExtension('WEBGL_debug_renderer_info');
        return {
          version: typeof WebGL2RenderingContext !== 'undefined' && g instanceof WebGL2RenderingContext ? 2 : 1,
          renderer: dbg ? g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown',
        };
      });
      await probe.close();
      if (gl) return { browser, gl, how: `${l.channel || 'bundled chromium'} ${l.args.join(' ')}` };
      errors.push(`${l.channel || 'chromium'}: no WebGL`);
      await browser.close();
    } catch (e) {
      errors.push(`${l.channel || 'chromium'}: ${e.message.split('\n')[0]}`);
      if (browser) await browser.close().catch(() => {});
    }
  }
  throw new Error('No browser with WebGL could be launched.\n  ' + errors.join('\n  '));
}

const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

function watch(page) {
  const log = { consoleErrors: [], consoleWarnings: [], pageErrors: [], failedRequests: [], bytes: {}, requests: 0 };
  page.on('console', (m) => {
    if (m.type() === 'error') log.consoleErrors.push(m.text().slice(0, 300));
    if (m.type() === 'warning') log.consoleWarnings.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => log.pageErrors.push(String(e.message || e).slice(0, 300)));
  page.on('requestfailed', (r) => log.failedRequests.push(`${r.url()} (${r.failure()?.errorText || 'failed'})`));
  page.on('response', async (r) => {
    log.requests += 1;
    if (r.status() >= 400) log.failedRequests.push(`${r.url()} (HTTP ${r.status()})`);
    try {
      const body = await r.body();
      const type = r.request().resourceType();
      log.bytes[type] = (log.bytes[type] || 0) + body.length;
    } catch { /* bodies of redirects and aborted requests are not available */ }
  });
  return log;
}

async function inspect(page) {
  return page.evaluate(() => {
    const fonts = Array.from(document.fonts || []);
    return {
      title: document.title,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      scrollWidth: document.documentElement.scrollWidth,
      pageHeight: document.documentElement.scrollHeight,
      fontsLoaded: fonts.filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight} ${f.style}`),
      fontsFailed: fonts.filter((f) => f.status === 'error').map((f) => `${f.family} ${f.weight} ${f.style}`),
      canvases: document.querySelectorAll('canvas').length,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  });
}

async function open(page, url) {
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.evaluate(() => (document.fonts ? document.fonts.ready.then(() => true) : true)).catch(() => {});
}

async function still(browser, base, name, vpName, { full = false, reduced = false } = {}) {
  const ctx = await browser.newContext({ ...VIEWPORTS[vpName], reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const log = watch(page);
  await open(page, `${base}/${name}.html`);
  await page.waitForTimeout(settle);
  const suffix = reduced ? '-reduced' : '';
  const files = [];
  const shot = path.join(outDir, `${name}-${vpName}${suffix}.png`);
  await page.screenshot({ path: shot });
  files.push(shot);
  if (full) {
    const fullShot = path.join(outDir, `${name}-${vpName}-full.png`);
    await page.screenshot({ path: fullShot, fullPage: true });
    files.push(fullShot);
  }
  const dom = await inspect(page);
  await ctx.close();
  return { page: name, viewport: vpName, reduced, files, ...dom, ...log };
}

async function film(browser, base, name) {
  const ctx = await browser.newContext({ ...VIEWPORTS.desktop, reducedMotion: 'no-preference' });
  const page = await ctx.newPage();
  const log = watch(page);
  await open(page, `${base}/${name}.html?demo=1`);
  const frames = [];
  const t0 = Date.now();
  for (let i = 0; i < frameCount; i += 1) {
    const file = path.join(filmDir, `${name}-${String(i + 1).padStart(2, '0')}.png`);
    await page.screenshot({ path: file });
    frames.push({ file: path.basename(file), ms: Date.now() - t0 });
    if (i < frameCount - 1) await page.waitForTimeout(interval);
  }
  await ctx.close();

  // Contact sheet: an HTML grid of the frames, rendered and captured.
  const cells = frames.map((f, i) => `<figure><img src="${f.file}"><figcaption>${i + 1} &middot; ${(f.ms / 1000).toFixed(1)} s</figcaption></figure>`).join('');
  const sheetHtml = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#111;color:#bbb;font:12px/1.4 ui-monospace,Consolas,monospace}
    h1{font-size:13px;font-weight:400;margin:12px 16px}
    main{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:0 16px 16px}
    figure{margin:0} img{width:100%;display:block;border:1px solid #333} figcaption{padding:4px 0}
  </style><h1>${name}.html?demo=1 &middot; ${frameCount} frames, ${interval} ms apart</h1><main>${cells}</main>`;
  const sheetFile = path.join(filmDir, `_sheet-${name}.html`);
  await fs.writeFile(sheetFile, sheetHtml);
  const sheetCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const sheetPage = await sheetCtx.newPage();
  await sheetPage.goto(`${base}/${outRel}/film/_sheet-${name}.html`, { waitUntil: 'load' });
  const sheetPng = path.join(outDir, `film-${name}.png`);
  await sheetPage.screenshot({ path: sheetPng, fullPage: true });
  await sheetCtx.close();
  return { page: name, demo: true, sheet: sheetPng, frames: frames.map((f) => f.ms), ...log };
}

async function record(browser, base, name) {
  const ctx = await browser.newContext({ ...VIEWPORTS.desktop, recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } } });
  const page = await ctx.newPage();
  await open(page, `${base}/${name}.html?demo=1`);
  await page.waitForTimeout(frameCount * interval + 1500);
  const video = page.video();
  await ctx.close();
  const dest = path.join(videoDir, `${name}.webm`);
  if (video) {
    await video.saveAs(dest);
    await video.delete().catch(() => {});
  }
  return dest;
}

async function main() {
  if (!existsSync(root)) throw new Error(`Folder not found: ${root}`);
  await fs.mkdir(outDir, { recursive: true });
  await fs.rm(filmDir, { recursive: true, force: true });
  await fs.mkdir(filmDir, { recursive: true });
  if (wantVideo) await fs.mkdir(videoDir, { recursive: true });

  const server = await serve(root);
  const base = `http://127.0.0.1:${server.address().port}`;
  const { browser, gl, how } = await launch();
  const report = { folder: root, when: new Date().toISOString(), browser: how, webgl: gl, stills: [], films: [], videos: [], skipped: [] };

  try {
    for (const name of pages) {
      if (!existsSync(path.join(root, `${name}.html`))) {
        report.skipped.push(`${name}.html (missing)`);
        continue;
      }
      for (const vp of Object.keys(VIEWPORTS)) {
        report.stills.push(await still(browser, base, name, vp, { full: name === 'index' }));
        if (name === 'index') report.stills.push(await still(browser, base, name, vp, { reduced: true }));
      }
      report.films.push(await film(browser, base, name));
      if (wantVideo) report.videos.push(await record(browser, base, name));
    }
  } finally {
    await browser.close();
    server.close();
  }

  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

  console.log(`Browser: ${how}`);
  console.log(`WebGL ${gl.version}: ${gl.renderer}`);
  for (const s of report.stills) {
    const kb = Object.fromEntries(Object.entries(s.bytes).map(([k, v]) => [k, Math.round(v / 1024)]));
    const flags = [
      s.overflowX ? `OVERFLOW-X (${s.scrollWidth}px)` : null,
      s.pageErrors.length ? `${s.pageErrors.length} page errors` : null,
      s.consoleErrors.length ? `${s.consoleErrors.length} console errors` : null,
      s.failedRequests.length ? `${s.failedRequests.length} failed requests` : null,
      s.fontsFailed.length ? `fonts failed: ${s.fontsFailed.join(', ')}` : null,
    ].filter(Boolean);
    console.log(`${s.page}.html ${s.viewport}${s.reduced ? ' reduced-motion' : ''}: ${flags.length ? flags.join('; ') : 'ok'} | KB ${JSON.stringify(kb)}`);
  }
  for (const f of report.films) console.log(`film ${f.page}: ${path.relative(root, f.sheet)}${f.pageErrors.length ? ` (${f.pageErrors.length} page errors)` : ''}`);
  for (const v of report.videos) console.log(`video: ${path.relative(root, v)}`);
  for (const s of report.skipped) console.log(`skipped: ${s}`);
  console.log(`report: ${path.relative(root, path.join(outDir, 'report.json'))}`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
