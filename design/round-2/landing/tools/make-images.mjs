// Makes the web copies of the mascot art for the landing page.
// Run from the repo root:  node design/round-2/landing/tools/make-images.mjs
//
// Uses headless Chrome (Playwright) and a canvas, so no image packages are needed.
// For each source it:
//   1. keys out the dark purple studio background (luminance key + hole fill, so
//      dark parts inside the ghost such as eyes and mouth stay opaque),
//   2. crops to the character, scales to the target width and saves WebP with alpha,
//   3. optionally measures the bead eyes (dark blobs inside the face box) and prints
//      them as percentages of the cropped image, for the code-drawn eyes.
// If a ready-made transparent cut-out exists in mascot/cutout/, it is used instead of the key.
//
// Reads from design/round-2/mascot/ and writes only to design/round-2/landing/assets/img/.

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const mascot = path.resolve(here, '../../mascot');
const out = path.resolve(here, '../assets/img');
fs.mkdirSync(out, { recursive: true });

const only = process.argv.slice(2);
const SOUL_BOX = { x0: 0.105, y0: 0.055, x1: 0.93, y1: 0.825 };
const JOBS = [
  // name, source file (without extension), target width, quality, measure eyes?, crop box from (another job's crop)
  { name: 'ghost-eyes', src: 'house-ghost-b-felt', width: 1100, q: 0.84, eyes: true },
  { name: 'ghost', src: 'house-ghost-felt-noeyes', width: 1100, q: 0.84, cropFrom: 'ghost-eyes' },
  // Souls share one crop box (the union of their bounds), so every ghost body is the same size on the cards.
  { name: 'soul-lightkeeper', src: 'soul-lightkeeper', width: 720, q: 0.8, box: SOUL_BOX },
  { name: 'soul-bevel', src: 'soul-bevel', width: 720, q: 0.8, box: SOUL_BOX },
  { name: 'soul-funnel-keeper', src: 'soul-funnel-keeper', width: 720, q: 0.8, box: SOUL_BOX },
  { name: 'soul-quiet-ledger', src: 'soul-quiet-ledger', width: 720, q: 0.8, box: SOUL_BOX },
  { name: 'soul-easing', src: 'soul-easing', width: 720, q: 0.8, box: SOUL_BOX },
];

function findSource(base) {
  for (const dir of [path.join(mascot, 'cutout'), mascot]) {
    for (const ext of ['.png', '.webp', '.jpg', '.jpeg']) {
      const f = path.join(dir, base + ext);
      if (fs.existsSync(f)) return { file: f, cutout: dir.endsWith('cutout') };
    }
  }
  return null;
}

const mime = (f) => (f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg');

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<canvas id=c></canvas>');
const crops = {};
const results = [];

for (const job of JOBS) {
  if (only.length && !only.includes(job.name)) continue;
  const src = findSource(job.src);
  if (!src) { results.push({ name: job.name, status: 'missing ' + job.src }); continue; }
  const dataUrl = `data:${mime(src.file)};base64,` + fs.readFileSync(src.file).toString('base64');
  const r = await page.evaluate(async ({ dataUrl, job, cutout, crop }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    // Work at 1600 px to keep the flood fill quick.
    const W = 1600, H = Math.round(img.height * (W / img.width));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, W, H);
    const id = x.getImageData(0, 0, W, H);
    const d = id.data;
    const N = W * H;
    const lum = new Float32Array(N);
    for (let i = 0; i < N; i++) lum[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];

    if (!cutout) {
      // Background luminance: median of the border pixels, per row band (the backdrop is a gradient).
      const bandBg = new Float32Array(H);
      for (let y = 0; y < H; y++) {
        const s = [];
        for (let k = 0; k < 40; k++) { s.push(lum[y * W + k]); s.push(lum[y * W + W - 1 - k]); }
        s.sort((a, b) => a - b);
        bandBg[y] = s[s.length >> 1];
      }
      const a = new Float32Array(N);
      const lo = 22, hi = 70; // luminance above the backdrop: 22 = fully clear, 70 = fully solid
      for (let y = 0; y < H; y++) for (let i = y * W, e = i + W; i < e; i++) {
        const t = (lum[i] - bandBg[y] - lo) / (hi - lo);
        a[i] = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
      }
      // Hole fill: background is whatever low-alpha region touches the border.
      const bg = new Uint8Array(N);
      const stack = [];
      const push = (i) => { if (!bg[i] && a[i] < 0.5) { bg[i] = 1; stack.push(i); } };
      for (let xx = 0; xx < W; xx++) { push(xx); push((H - 1) * W + xx); }
      for (let yy = 0; yy < H; yy++) { push(yy * W); push(yy * W + W - 1); }
      while (stack.length) {
        const i = stack.pop();
        const px = i % W;
        if (px > 0) push(i - 1);
        if (px < W - 1) push(i + 1);
        if (i >= W) push(i - W);
        if (i < N - W) push(i + W);
      }
      // Pixels not reached from the border are inside the character: solid.
      for (let i = 0; i < N; i++) if (!bg[i]) a[i] = Math.max(a[i], 1);
      // Soften: one box blur pass on alpha, and lift edge colour slightly toward cream (de-purple the fringe).
      const b = new Float32Array(N);
      for (let y = 1; y < H - 1; y++) for (let xx = 1; xx < W - 1; xx++) {
        const i = y * W + xx;
        b[i] = (a[i] * 4 + a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) / 8;
      }
      for (let i = 0; i < N; i++) {
        d[i * 4 + 3] = Math.round(b[i] * 255);
        if (b[i] > 0 && b[i] < 0.9) {
          const k = 1 - b[i];
          d[i * 4] = Math.min(255, d[i * 4] + 40 * k);
          d[i * 4 + 1] = Math.min(255, d[i * 4 + 1] + 34 * k);
          d[i * 4 + 2] = Math.min(255, d[i * 4 + 2] + 10 * k);
        }
      }
      x.putImageData(id, 0, 0);
    }

    // Crop box: alpha > 0.1 bounds, plus a margin. Reuse another job's box if asked (same framing).
    let box = crop;
    if (!box) {
      const dd = x.getImageData(0, 0, W, H).data;
      let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
        if (dd[(y * W + xx) * 4 + 3] > 25) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      const m = 12;
      box = { x0: Math.max(0, x0 - m) / W, y0: Math.max(0, y0 - m) / H, x1: Math.min(W, x1 + m) / W, y1: Math.min(H, y1 + m) / H };
    }
    const cx = box.x0 * W, cy = box.y0 * H, cw = (box.x1 - box.x0) * W, ch = (box.y1 - box.y0) * H;
    const ow = Math.min(job.width, Math.round(cw * (img.width / W)));
    const oh = Math.round(ow * (ch / cw));
    const o = document.createElement('canvas');
    o.width = ow; o.height = oh;
    const ox = o.getContext('2d');
    ox.imageSmoothingQuality = 'high';
    ox.drawImage(c, cx, cy, cw, ch, 0, 0, ow, oh);

    // Eye measurement: dark, low-saturation blobs in the upper middle of the crop.
    let eyes = null;
    if (job.eyes) {
      const ed = ox.getImageData(0, 0, ow, oh).data;
      const dark = new Uint8Array(ow * oh);
      for (let y = Math.round(oh * 0.15); y < oh * 0.55; y++) for (let xx = Math.round(ow * 0.2); xx < ow * 0.85; xx++) {
        const i = y * ow + xx;
        const L = 0.2126 * ed[i * 4] + 0.7152 * ed[i * 4 + 1] + 0.0722 * ed[i * 4 + 2];
        if (ed[i * 4 + 3] > 200 && L < 45) dark[i] = 1;
      }
      const seen = new Uint8Array(ow * oh);
      const blobs = [];
      for (let i = 0; i < ow * oh; i++) {
        if (!dark[i] || seen[i]) continue;
        let n = 0, sx = 0, sy = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
        const st = [i]; seen[i] = 1;
        while (st.length) {
          const j = st.pop(); const px = j % ow, py = (j / ow) | 0;
          n++; sx += px; sy += py;
          if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
          for (const k of [j - 1, j + 1, j - ow, j + ow]) if (k >= 0 && k < ow * oh && dark[k] && !seen[k]) { seen[k] = 1; st.push(k); }
        }
        if (n > 200) blobs.push({ n, cx: sx / n / ow, cy: sy / n / oh, w: (x1 - x0 + 1) / ow, h: (y1 - y0 + 1) / oh });
      }
      blobs.sort((p, q) => q.n - p.n);
      eyes = blobs.slice(0, 2).sort((p, q) => p.cx - q.cx);
    }
    return { url: o.toDataURL('image/webp', job.q), w: ow, h: oh, box, eyes };
  }, { dataUrl, job, cutout: src.cutout, crop: job.box || (job.cropFrom ? crops[job.cropFrom] : null) });

  crops[job.name] = r.box;
  const buf = Buffer.from(r.url.split(',')[1], 'base64');
  fs.writeFileSync(path.join(out, job.name + '.webp'), buf);
  results.push({ name: job.name, from: path.relative(mascot, src.file), cutout: src.cutout, size: `${r.w}x${r.h}`, kb: Math.round(buf.length / 1024), box: r.box, eyes: r.eyes });
}

await browser.close();
const fmt = (v) => (typeof v === 'number' ? +v.toFixed(4) : v);
console.log(JSON.stringify(results, (k, v) => fmt(v), 2));
fs.writeFileSync(path.join(here, 'images.json'), JSON.stringify(results, (k, v) => fmt(v), 2));
