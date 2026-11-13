// NOTE: the drop page's in-browser scan still expects the old format (frontmatter and fixed sections), so a chunked
// soul fails here with not-a-soul until drop.js is updated. Use parse-soul.mjs for the real parser.
//
// Loads a soul file into the drop page's own scan (design/round-2/landing/drop.html) with Playwright,
// from a local server on 127.0.0.1.
//
//   node prompts/tests/drop-scan.mjs <soul file> [--expect pass|secrets|thin|not-a-soul]
//
// Exit code 0 when the page's result matches --expect (default: pass).
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', 'design', 'round-2', 'landing');
const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const file = process.argv[2];
const expect = arg('--expect') || 'pass';
if (!file) { console.error('Usage: node drop-scan.mjs <soul file> [--expect pass|secrets|thin|not-a-soul]'); process.exit(2); }

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.md': 'text/markdown' };
const server = http.createServer(async (req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const b = await fs.readFile(p); res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/drop.html`, { waitUntil: 'load' });
await page.setInputFiles('#soul-file', file);
// Wait for the key box (pass) or a banner with an error (fail).
await page.waitForFunction(() => {
  const k = document.getElementById('key-box');
  const b = document.querySelector('#scan-banner .banner');
  return (k && !k.hidden) || b;
}, null, { timeout: 30000 });
const r = await page.evaluate(() => {
  const k = document.getElementById('key-box');
  const steps = [...document.querySelectorAll('#scan li')].map((li) => li.dataset.step).join(',');
  const title = (document.getElementById('scan-title')?.textContent || '').trim();
  const banner = (document.querySelector('#scan-banner .banner')?.textContent || '').trim().replace(/\s+/g, ' ');
  return { passed: !!k && !k.hidden, steps, title, banner };
});
await browser.close(); server.close();

let verdict = 'pass';
if (!r.passed) verdict = /key/i.test(r.banner) || /secret|key|password/i.test(r.banner) ? 'secrets' : /not a soul|isn.t a soul/i.test(r.banner) ? 'not-a-soul' : /general|thin|enough|short/i.test(r.banner + r.title) ? 'thin' : 'other';
console.log(JSON.stringify({ file: path.basename(file), verdict, expected: expect, steps: r.steps, banner: r.banner.slice(0, 160), pageErrors: errors.length }));
process.exit(verdict === expect && !errors.length ? 0 : 1);
