#!/usr/bin/env node
// Web copies of the props used by the app pages (key.html for now).
// Run from the repo root:  node design/round-2/landing/tools/pages-images.mjs [name ...]
//
// Reads the BiRefNet cut-outs in design/round-2/mascot/cutout/ and writes ONLY these files
// (owned by the pages designer) to design/round-2/landing/assets/img/:
//   prop-soul-key.webp, prop-soul-door.webp, prop-soul-door-open.webp, prop-soul-door-leaf.webp
// Crops to the opaque pixels, scales to the target width, saves WebP with alpha.
// The closed and open doors share one crop box so they line up exactly when swapped.
// Uses headless Chrome and a canvas, so no image packages are needed.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const cutouts = path.resolve(here, '../../mascot/cutout');
const out = path.resolve(here, '../assets/img');
const only = process.argv.slice(2);
const JOBS = [
  { name: 'prop-soul-key', width: 520, q: 0.86 },
  { name: 'prop-soul-door', width: 820, q: 0.86 },
  { name: 'prop-soul-door-open', width: 820, q: 0.86, cropFrom: 'prop-soul-door' },
  { name: 'prop-soul-door-leaf', width: 820, q: 0.86, cropFrom: 'prop-soul-door' },   // same box: the leaf sits exactly in the frame
  // drop.html: the sealed jar is the larger shape (lid and ruffle), so the open body takes its box and they cross-fade to the pixel
  { name: 'prop-jar-sealed', width: 760, q: 0.86 },
  { name: 'prop-jar-body', width: 760, q: 0.86, cropFrom: 'prop-jar-sealed' },
  { name: 'prop-jar-lid', width: 520, q: 0.86 },
  // the summoning candle (task 1.20): the full candle is the tallest shape, so half and empty take its box
  // and the three cross-fade to the pixel; the edition-tag anchor (the handle ring) is then the same on each.
  { name: 'prop-buyer-candle-full', width: 560, q: 0.84 },
  { name: 'prop-buyer-candle-half', width: 560, q: 0.84, cropFrom: 'prop-buyer-candle-full' },
  { name: 'prop-buyer-candle-empty', width: 560, q: 0.84, cropFrom: 'prop-buyer-candle-full' },
  { name: 'prop-buyer-candle-full-sm', width: 96, q: 0.9 },
  { name: 'prop-buyer-candle-half-sm', width: 96, q: 0.9, cropFrom: 'prop-buyer-candle-full-sm' },
  { name: 'prop-buyer-candle-empty-sm', width: 96, q: 0.9, cropFrom: 'prop-buyer-candle-full-sm' },
  { name: 'prop-buyer-candle-ghost-hero', width: 720, q: 0.84 },
];
const OWNED = new Set(JOBS.map((j) => j.name + '.webp'));

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const page = await browser.newPage();
const crops = {};
for (const job of JOBS) {
  if (only.length && !only.includes(job.name)) continue;
  const src = path.join(cutouts, job.name + '.png');
  if (!fs.existsSync(src)) { console.log(`${job.name}: missing ${path.relative(process.cwd(), src)}`); continue; }
  const dataUrl = 'data:image/png;base64,' + fs.readFileSync(src).toString('base64');
  const r = await page.evaluate(async ({ dataUrl, job, crop }) => {
    const img = new Image(); img.src = dataUrl; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    let box = crop;
    if (!box) {
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y += 2) for (let i = 0; i < c.width; i += 2) {
        if (d[(y * c.width + i) * 4 + 3] > 24) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      const pad = Math.round(c.width * 0.012);
      box = { x: Math.max(0, x0 - pad), y: Math.max(0, y0 - pad), w: Math.min(c.width, x1 + pad) - Math.max(0, x0 - pad), h: Math.min(c.height, y1 + pad) - Math.max(0, y0 - pad), W: c.width };
    }
    const k = c.width / box.W;   // same box on a source of another size
    const bx = { x: box.x * k, y: box.y * k, w: box.w * k, h: box.h * k };
    const W = job.width, H = Math.round(bx.h * (W / bx.w));
    const o = document.createElement('canvas'); o.width = W; o.height = H;
    const ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high';
    ox.drawImage(c, bx.x, bx.y, bx.w, bx.h, 0, 0, W, H);
    return { url: o.toDataURL('image/webp', job.q), W, H, box };
  }, { dataUrl, job, crop: job.cropFrom ? crops[job.cropFrom] : null });
  crops[job.name] = r.box;
  const file = path.join(out, job.name + '.webp');
  if (!OWNED.has(path.basename(file))) throw new Error('refusing to write a file this tool does not own');
  fs.writeFileSync(file, Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(`${job.name}.webp ${r.W}x${r.H} ${Math.round(fs.statSync(file).size / 1024)} KB`);
}
await browser.close();
