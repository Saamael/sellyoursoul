// Review helper: scrolls the landing page section by section, like a person would,
// and saves viewport screenshots (lazy images and on-screen animation get a chance to run).
// Run from the repo root:  node design/round-2/landing/tools/review.mjs <out-dir> [desktop|phone]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '..');
const out = path.resolve(process.argv[2] || path.join(root, 'shots', 'review'));
const which = process.argv[3] || 'both';
fs.mkdirSync(out, { recursive: true });

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }).end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;

const browser = await chromium.launch({ channel: 'chrome' });
const sizes = { desktop: { viewport: { width: 1440, height: 900 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
for (const [name, opts] of Object.entries(sizes)) {
  if (which !== 'both' && which !== name) continue;
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base, { waitUntil: 'load' });
  await page.mouse.move(opts.viewport.width * 0.2, opts.viewport.height * 0.3);
  for (const id of ['sell', 'souls', 'agents', 'ledger', 'trust']) {
    await page.evaluate((i) => document.getElementById(i).scrollIntoView({ block: 'start' }), id);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: path.join(out, `${name}-${id}.png`) });
  }
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, `${name}-footer.png`) });
  console.log(name, errors.length ? errors : 'no errors');
  await ctx.close();
}
await browser.close();
server.close();
