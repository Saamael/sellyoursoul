// Makes the web copies of the felt section props (FLORA renders, cut out) and measures them.
// Run from the repo root:  node design/round-2/landing/tools/make-props.mjs [--probe]
//
// Reads design/round-2/mascot/cutout/prop-<id>.png, crops to the alpha bounds (plus a small margin),
// scales to the width below and writes assets/img/prop-<id>.webp. The renders carry a lavender rim
// light; saturated violet (hue 255 to 300) is pulled toward plum so nothing sits near Kiro's violet.
// Results (size, kB, crop, violet pixels changed) go to tools/images.json under "props".
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const cutout = path.resolve(here, '../../mascot/cutout');
const out = path.resolve(here, '../assets/img');
const PROPS = [
  { id: 'crystal-ball', width: 640 },
  { id: 'skeleton-closet', width: 520 },
];
const Q = 0.82;
const probe = process.argv.includes('--probe');

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<body></body>');
const results = [];
for (const p of PROPS) {
  const file = path.join(cutout, `prop-${p.id}.png`);
  if (!fs.existsSync(file)) { results.push({ id: p.id, status: 'missing' }); continue; }
  const r = await page.evaluate(async ({ url, width, Q, probe }) => {
    const img = new Image(); img.src = url; await img.decode();
    const W0 = img.width, H0 = img.height;
    const c0 = new OffscreenCanvas(W0, H0); const x0 = c0.getContext('2d'); x0.drawImage(img, 0, 0);
    const d0 = x0.getImageData(0, 0, W0, H0).data;
    let a = W0, b = H0, e = 0, f = 0;
    for (let y = 0; y < H0; y++) for (let i = 0; i < W0; i++) if (d0[(y * W0 + i) * 4 + 3] > 24) {
      if (i < a) a = i; if (i > e) e = i; if (y < b) b = y; if (y > f) f = y;
    }
    const m = Math.round(0.015 * W0);
    a = Math.max(0, a - m); b = Math.max(0, b - m); e = Math.min(W0 - 1, e + m); f = Math.min(H0 - 1, f + m);
    const sw = e - a + 1, sh = f - b + 1, W = width, H = Math.round(width * sh / sw);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
    x.drawImage(img, a, b, sw, sh, 0, 0, W, H);
    const im = x.getImageData(0, 0, W, H), d = im.data;
    const hsl = (r, g, bb) => { r /= 255; g /= 255; bb /= 255; const M = Math.max(r, g, bb), mn = Math.min(r, g, bb), l = (M + mn) / 2; let h = 0, s = 0; if (M !== mn) { const dd = M - mn; s = l > 0.5 ? dd / (2 - M - mn) : dd / (M + mn); h = M === r ? (g - bb) / dd + (g < bb ? 6 : 0) : M === g ? (bb - r) / dd + 2 : (r - g) / dd + 4; h *= 60; } return [h, s, l]; };
    const rgb = (h, s, l) => { const cc = (1 - Math.abs(2 * l - 1)) * s, hp = h / 60, X = cc * (1 - Math.abs(hp % 2 - 1)), mm = l - cc / 2; const [r, g, bb] = hp < 1 ? [cc, X, 0] : hp < 2 ? [X, cc, 0] : hp < 3 ? [0, cc, X] : hp < 4 ? [0, X, cc] : hp < 5 ? [X, 0, cc] : [cc, 0, X]; return [(r + mm) * 255, (g + mm) * 255, (bb + mm) * 255]; };
    const hist = {}; let changed = 0;
    for (let k = 0; k < W * H; k++) {
      if (d[k * 4 + 3] < 16) continue;
      const [h, s, l] = hsl(d[k * 4], d[k * 4 + 1], d[k * 4 + 2]);
      if (s > 0.25) { const bin = Math.floor(h / 15) * 15; hist[bin] = (hist[bin] || 0) + 1; }
      if (probe) continue;
      // Violet band: move hue toward plum (315) and cap saturation; full effect from 262 to 300 and saturation 26% up.
      if (h > 250 && h < 312 && s > 0.16) {
        const w = Math.min(1, (h - 250) / 12, (312 - h) / 12) * Math.min(1, (s - 0.16) / 0.1);
        const [r, g, bb] = rgb(h + (322 - h) * 0.85, Math.min(s, 0.2 + (s - 0.2) * 0.45), l * 0.96);
        d[k * 4] += (r - d[k * 4]) * w; d[k * 4 + 1] += (g - d[k * 4 + 1]) * w; d[k * 4 + 2] += (bb - d[k * 4 + 2]) * w;
        changed++;
      }
    }
    if (!probe) x.putImageData(im, 0, 0);
    return { size: `${W}x${H}`, crop: [a / W0, b / H0, sw / W0, sh / H0], hist, changed, url: c.toDataURL('image/webp', Q) };
  }, { url: 'data:image/png;base64,' + fs.readFileSync(file).toString('base64'), width: p.width, Q, probe });
  let kb = null;
  if (!probe) {
    const buf = Buffer.from(r.url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(out, `prop-${p.id}.webp`), buf);
    kb = Math.round(buf.length / 1024);
  }
  results.push({ id: p.id, size: r.size, kb, crop: r.crop, violetChanged: r.changed, hueHist: r.hist });
}
await browser.close();
if (!probe) {
  const jsonFile = path.join(here, 'images.json');
  const store = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  store.props = results.map(({ hueHist, ...rest }) => rest);
  fs.writeFileSync(jsonFile, JSON.stringify(store, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v), 2));
}
console.log(JSON.stringify(results, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
