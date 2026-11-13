#!/usr/bin/env node
// Screenshots and checks for the blog pages. Run from the repo root:
//   node design/round-2/landing/tools/blog-shoot.mjs [--full]
// Serves design/round-2/landing on 127.0.0.1 (random port) and writes ONLY into design/round-2/landing/shots/blog/.
// Checks per page and viewport: console errors, failed requests, horizontal overflow, fonts, one h1, valid JSON-LD,
// every internal link and image resolves, FAQ in the markup matches the FAQPage JSON-LD.

import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = path.join(root, 'shots', 'blog');
const full = process.argv.includes('--full');
const BUILT = new Set(['/sell-your-soul.md', '/llms.txt', '/robots.txt']);

const PAGES = ['blog.html', ...(await fs.readdir(path.join(root, 'blog'))).filter((f) => f.endsWith('.html')).sort().map((f) => `blog/${f}`)];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.xml': 'application/rss+xml; charset=utf-8' };

function serve(dir) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const rel = decodeURIComponent(url.pathname);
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

async function main() {
  await fs.mkdir(outDir, { recursive: true });
  const server = await serve(root);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
  const report = [];
  let problems = 0;
  try {
    for (const pg of PAGES) {
      for (const [vp, o] of Object.entries(VP)) {
        for (const reduced of [false, true]) {
          if (reduced && vp === 'phone') continue;
          const ctx = await browser.newContext({ ...o, reducedMotion: reduced ? 'reduce' : 'no-preference' });
          const page = await ctx.newPage();
          const errors = [], failed = [];
          page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
          page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 200)));
          page.on('requestfailed', (r) => failed.push(`${r.url()} (${r.failure()?.errorText})`));
          page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.url()} (HTTP ${r.status()})`); });
          await page.goto(`${base}/${pg}`, { waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(1500);
          const name = pg.replace(/^blog\//, '').replace(/\.html$/, '') || 'index';
          const tag = `${pg === 'blog.html' ? 'index' : name}-${vp}${reduced ? '-reduced' : ''}`;
          await page.screenshot({ path: path.join(outDir, `${tag}.png`) });
          if (full && !reduced) await page.screenshot({ path: path.join(outDir, `${tag}-full.png`), fullPage: true });
          const dom = await page.evaluate(async () => {
            const fonts = [...document.fonts];
            const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { return JSON.parse(s.textContent); } catch { return null; } });
            const faq = ld.find((x) => x && x['@type'] === 'FAQPage');
            const faqHtml = [...document.querySelectorAll('.faq .qa')].map((q) => [q.querySelector('h3').textContent.trim(), q.querySelector('p').textContent.trim()]);
            const faqOk = !faq || (faq.mainEntity.length === faqHtml.length && faq.mainEntity.every((e, i) => e.name === faqHtml[i][0] && e.acceptedAnswer.text === faqHtml[i][1]));
            const links = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => !/^(https?:|mailto:|#)/.test(h));
            const imgs = [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc);
            const heads = [...document.querySelectorAll('h1,h2,h3')].map((h) => +h.tagName[1]);
            const skip = heads.some((h, i) => i > 0 && h - heads[i - 1] > 1);
            const small = [...document.querySelectorAll('a, button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 24 || r.width < 24) && getComputedStyle(e).display !== 'inline'; }).length;
            return {
              overflowX: document.documentElement.scrollWidth > innerWidth + 1, scrollWidth: document.documentElement.scrollWidth,
              fontsFailed: fonts.filter((f) => f.status === 'error').map((f) => f.family), fontsLoaded: fonts.filter((f) => f.status === 'loaded').length,
              h1: document.querySelectorAll('h1').length, ldCount: ld.length, ldBad: ld.filter((x) => !x).length, faqOk, links, imgs, skip, small,
              canonical: document.querySelector('link[rel=canonical]')?.href || '', desc: document.querySelector('meta[name=description]')?.content.length || 0,
            };
          });
          const dead = [];
          for (const h of dom.links) {
            const u = new URL(h, `${base}/${pg}`);
            if (BUILT.has(u.pathname)) continue;          // copied into dist by the build, not in the source folder
            if (!existsSync(path.join(root, decodeURIComponent(u.pathname)))) dead.push(h);
          }
          const flags = [
            dom.overflowX && `OVERFLOW ${dom.scrollWidth}`, errors.length && `${errors.length} console errors: ${errors[0]}`, failed.length && `${failed.length} failed: ${failed[0]}`,
            dom.fontsFailed.length && 'fonts failed', dom.h1 !== 1 && `${dom.h1} h1`, dom.ldBad && 'bad JSON-LD', !dom.faqOk && 'FAQ markup differs from JSON-LD', dom.imgs.length && `broken images ${dom.imgs[0]}`,
            dead.length && `dead links ${dead.join(', ')}`, dom.skip && 'heading level skipped',
          ].filter(Boolean);
          problems += flags.length;
          report.push({ page: pg, vp, reduced, flags, fontsLoaded: dom.fontsLoaded, jsonld: dom.ldCount, descLen: dom.desc, canonical: dom.canonical });
          console.log(`${tag}: ${flags.length ? flags.join('; ') : 'ok'} (fonts ${dom.fontsLoaded}, json-ld ${dom.ldCount})`);
          await ctx.close();
        }
      }
    }
  } finally { await browser.close(); server.close(); }
  await fs.writeFile(path.join(outDir, 'blog-report.json'), JSON.stringify(report, null, 2));
  console.log(problems ? `${problems} problem(s)` : 'all pages ok');
  process.exit(problems ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
