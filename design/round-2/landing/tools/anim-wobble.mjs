// Wobble proof for the skeleton clip: the old player's frames (a changed box over the "shh" base, mixed
// scales) against the new ones (registered overlays over one static plate, soft mask).
// Run from the repo root:  node design/round-2/landing/tools/anim-wobble.mjs <folder with the old frames>
// Writes shots/anim-wobble.png: 6 frames, 2x zoom on the door edge, before above and after below,
// and prints how much the static left door changes from frame to frame (mean RGB levels, 0 to 255).
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '..');
const oldDir = process.argv[2];
if (!oldDir || !fs.existsSync(path.join(oldDir, 'anim.json'))) { console.error('Pass the folder with the old frames (anim.json, still.webp, f-NNN.webp).'); process.exit(1); }
const newDir = path.join(root, 'assets/img/anim/skeleton-closet');
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u === '/tool') { res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>wobble</title>'); return; }
  const m = /^\/(old|new)\/([\w.-]+)$/.exec(u);
  const p = m && path.join(m[1] === 'old' ? oldDir : newDir, m[2]);
  if (!p || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': p.endsWith('.json') ? 'application/json' : 'image/webp' }).end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(base + '/tool');
const r = await page.evaluate(async () => {
  const get = async (u) => createImageBitmap(await (await fetch(u)).blob());
  const O = await (await fetch('/old/anim.json')).json(), N = await (await fetch('/new/anim.json')).json();
  const W = N.w, H = N.h;
  const oldBase = await get('/old/' + O.still), plate = await get('/new/' + N.plate);
  const oldFrames = Object.fromEntries(O.frames.map((f) => [f.n, f]));
  const cache = {};
  const img = async (u) => (cache[u] ||= await get(u));
  async function before(n) {
    const c = new OffscreenCanvas(W, H), x = c.getContext('2d');
    const f = oldFrames[n] || oldFrames[1];
    x.drawImage(oldBase, 0, 0);
    if (f.file) { x.clearRect(f.x, f.y, f.w, f.h); x.drawImage(await img('/old/' + f.file), f.x, f.y, f.w, f.h); }
    return c;
  }
  async function after(n) {
    const c = new OffscreenCanvas(W, H), x = c.getContext('2d');
    x.drawImage(plate, 0, 0);
    if (n !== N.plateFrame) x.drawImage(await img('/new/' + N.files[n]), N.box.x, N.box.y);
    return c;
  }
  // Static left door, right of its knob and left of the moving region: frame-to-frame change.
  const R = { x: 200, y: 160, w: 80, h: 520 };
  const region = (c) => c.getContext('2d').getImageData(R.x, R.y, R.w, R.h).data;
  const seq = [1, ...Array.from({ length: 41 }, (_, i) => i + 8)];
  const jump = async (fn) => {
    let prev = null, max = 0, sum = 0, k = 0;
    for (const n of seq) {
      const d = region(await fn(n));
      if (prev) { let s = 0, c = 0; for (let q = 0; q < d.length; q += 4) if (d[q + 3] > 200) { s += Math.abs(d[q] - prev[q]) + Math.abs(d[q + 1] - prev[q + 1]) + Math.abs(d[q + 2] - prev[q + 2]); c += 3; } const v = c ? s / c : 0; max = Math.max(max, v); sum += v; k++; }
      prev = d;
    }
    return { maxLevels: +max.toFixed(2), meanLevels: +(sum / k).toFixed(2) };
  };
  const stats = { before: await jump(before), after: await jump(after) };
  // The strip: 6 frames, 2x zoom on the door edge.
  const pick = [12, 16, 22, 28, 34, 40], crop = { x: 250, y: 120, w: 160, h: 210 }, Z = 2, gap = 8;
  const strip = new OffscreenCanvas(pick.length * (crop.w * Z + gap) + gap, 2 * (crop.h * Z + gap) + gap + 40);
  const s = strip.getContext('2d');
  s.fillStyle = '#fbf1e1'; s.fillRect(0, 0, strip.width, strip.height);
  s.imageSmoothingEnabled = false;
  s.fillStyle = '#5b4a6e'; s.font = '14px monospace';
  s.fillText(`before (box over the "shh" base, half-size moving frames): left-door change max ${stats.before.maxLevels}, mean ${stats.before.meanLevels} levels`, gap, 18);
  s.fillText(`after (registered overlays over one plate, soft mask): max ${stats.after.maxLevels}, mean ${stats.after.meanLevels} levels.  Frames ${pick.join(', ')}`, gap, 36);
  for (let i = 0; i < pick.length; i++) {
    const X = gap + i * (crop.w * Z + gap);
    s.drawImage(await before(pick[i]), crop.x, crop.y, crop.w, crop.h, X, 44, crop.w * Z, crop.h * Z);
    s.drawImage(await after(pick[i]), crop.x, crop.y, crop.w, crop.h, X, 44 + crop.h * Z + gap, crop.w * Z, crop.h * Z);
  }
  const blob = await strip.convertToBlob({ type: 'image/png' });
  const buf = new Uint8Array(await blob.arrayBuffer());
  let str = ''; for (let i = 0; i < buf.length; i += 0x8000) str += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { stats, png: btoa(str) };
});
fs.writeFileSync(path.join(root, 'shots', 'anim-wobble.png'), Buffer.from(r.png, 'base64'));
await browser.close();
server.close();
console.log(JSON.stringify(r.stats));
