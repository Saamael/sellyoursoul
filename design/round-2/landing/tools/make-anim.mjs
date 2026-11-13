// Makes the web frames of the peeking-skeleton clip for the trust section.
// Run from the repo root:  node design/round-2/landing/tools/make-anim.mjs [--probe]
//
// Input: the 48 RGBA master frames (12 fps, 799x1044) in design/round-2/mascot/anim/skeleton-closet/frames/.
// Output, in assets/img/anim/skeleton-closet/:
//   still.webp      the "shh" frame (BASE) at full size: the reduced-motion and no-JS image, and the
//                   base layer the player draws every other frame over;
//   f-NNN.webp      for every kept frame, only the box that differs from the base. Moving frames are
//                   stored at MOVE scale, rest frames (closed, blink, the end) at full scale;
//   anim.json       the manifest: canvas size, frames in play order, their boxes and scales.
// Every frame gets the same violet-to-plum recolour as make-props.mjs (tools/plum.js).
// --probe prints the boxes and sizes without writing.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const src = path.resolve(here, '../../mascot/anim/skeleton-closet/frames');
const out = path.resolve(here, '../assets/img/anim/skeleton-closet');
const probe = process.argv.includes('--probe');

const N = 48;
const KEEP = [1, ...Array.from({ length: N - 7 }, (_, i) => i + 8)];  // frames 2 to 7 repeat frame 1 (closed)
const BASE = 36;            // the "shh" frame the scroll ends on: the still and the base layer
const SHARP = [1, 43, 48];  // rest frames besides the base: closed, the blink, the end of the peekaboo
const W = 624;              // full width in px: 2x the 312 px desktop closet
const MOVE = 0.5;           // scale of the frames that only show while it moves
const Q = { still: 0.84, sharp: 0.8, move: 0.72 };

if (!fs.existsSync(path.join(src, 'frame-001.png'))) {
  console.error(`Frames missing in ${src}. Make them from alpha.webm (see design/round-2/ANIM-1-SKELETON.md).`);
  process.exit(1);
}
const server = http.createServer((req, res) => {
  const name = path.basename(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const p = path.join(src, name);
  if (name === 'tool') { res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>make-anim</title>'); return; }
  if (!/^frame-\d{3}\.png$/.test(name) || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': 'image/png' }).end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.goto(base + '/tool');
await page.addScriptTag({ path: path.join(here, 'plum.js') });
const r = await page.evaluate(async ({ base, N, KEEP, BASE, SHARP, W, MOVE, Q }) => {
  const pad = (n) => String(n).padStart(3, '0');
  const bm = [];
  for (let n = 1; n <= N; n++) bm[n] = await createImageBitmap(await (await fetch(`${base}/frame-${pad(n)}.png`)).blob());
  const W0 = bm[1].width, H0 = bm[1].height;
  // 1. One crop box for the whole clip: the union of every frame's alpha, plus a small margin.
  const c0 = new OffscreenCanvas(W0, H0), x0 = c0.getContext('2d', { willReadFrequently: true });
  let a = W0, b = H0, e = 0, f = 0;
  for (let n = 1; n <= N; n++) {
    x0.clearRect(0, 0, W0, H0); x0.drawImage(bm[n], 0, 0);
    const d = x0.getImageData(0, 0, W0, H0).data;
    for (let y = 0; y < H0; y++) for (let i = 0; i < W0; i++) if (d[(y * W0 + i) * 4 + 3] > 24) {
      if (i < a) a = i; if (i > e) e = i; if (y < b) b = y; if (y > f) f = y;
    }
  }
  const m = Math.round(0.012 * W0);
  a = Math.max(0, a - m); b = Math.max(0, b - m); e = Math.min(W0 - 1, e + m); f = Math.min(H0 - 1, f + m);
  const sw = e - a + 1, sh = f - b + 1, H = Math.round((W * sh) / sw / 4) * 4;
  // 2. Every frame at full size, recoloured.
  const img = [];
  let violet = 0;
  const cv = new OffscreenCanvas(W, H), x = cv.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  for (let n = 1; n <= N; n++) {
    x.clearRect(0, 0, W, H); x.drawImage(bm[n], a, b, sw, sh, 0, 0, W, H);
    const im = x.getImageData(0, 0, W, H);
    violet += window.plum(im.data);
    img[n] = im;
  }
  // 3. The box each frame differs from the base in. Compared on a 4 px grid, and a cell only counts
  //    if no neighbour cell of the base matches it, so the wardrobe's 2 px wobble is ignored.
  const G = 4, gw = W / G | 0, gh = H / G | 0;
  const grid = (d) => {
    const g = new Float32Array(gw * gh * 4);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let r = 0, gg = 0, bb = 0, al = 0;
      for (let yy = 0; yy < G; yy++) for (let xx = 0; xx < G; xx++) {
        const k = ((gy * G + yy) * W + gx * G + xx) * 4, A = d[k + 3] / 255;
        r += d[k] * A; gg += d[k + 1] * A; bb += d[k + 2] * A; al += d[k + 3];
      }
      const o = (gy * gw + gx) * 4, s = G * G;
      g[o] = r / s; g[o + 1] = gg / s; g[o + 2] = bb / s; g[o + 3] = al / s;
    }
    return g;
  };
  const gBase = grid(img[BASE].data);
  const boxes = {};
  for (const n of KEEP) {
    if (n === BASE) continue;
    const g = grid(img[n].data);
    let bx0 = gw, by0 = gh, bx1 = -1, by1 = -1;
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const o = (gy * gw + gx) * 4;
      let best = 1e9;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = gx + dx, Y = gy + dy;
        if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue;
        const p = (Y * gw + X) * 4;
        const dd = Math.abs(g[o] - gBase[p]) + Math.abs(g[o + 1] - gBase[p + 1]) + Math.abs(g[o + 2] - gBase[p + 2]) + Math.abs(g[o + 3] - gBase[p + 3]);
        if (dd < best) best = dd;
      }
      if (best > 30) { if (gx < bx0) bx0 = gx; if (gx > bx1) bx1 = gx; if (gy < by0) by0 = gy; if (gy > by1) by1 = gy; }
    }
    if (bx1 < 0) { boxes[n] = null; continue; }
    // grow by 3 cells, snap to 8 px so half-scale frames land on whole pixels
    const s8 = (v) => Math.round(v / 8) * 8;
    const X0 = Math.max(0, s8((bx0 - 3) * G)), Y0 = Math.max(0, s8((by0 - 3) * G));
    const X1 = Math.min(W, s8((bx1 + 4) * G)), Y1 = Math.min(H, s8((by1 + 4) * G));
    boxes[n] = { x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0 };
  }
  // 4. Encode.
  const enc = async (im, box, scale, q) => {
    const full = new OffscreenCanvas(W, H); full.getContext('2d').putImageData(im, 0, 0);
    const ow = Math.round(box.w * scale), oh = Math.round(box.h * scale);
    const c = new OffscreenCanvas(ow, oh), cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high';
    cx.drawImage(full, box.x, box.y, box.w, box.h, 0, 0, ow, oh);
    const blob = await c.convertToBlob({ type: 'image/webp', quality: q });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { b64: btoa(s), bytes: buf.length, ow, oh };
  };
  const still = await enc(img[BASE], { x: 0, y: 0, w: W, h: H }, 1, Q.still);
  const frames = [];
  for (const n of KEEP) {
    if (n === BASE || !boxes[n]) { frames.push({ n, base: true }); continue; }
    const sharp = SHARP.includes(n);
    const e2 = await enc(img[n], boxes[n], sharp ? 1 : MOVE, sharp ? Q.sharp : Q.move);
    frames.push({ n, ...boxes[n], scale: sharp ? 1 : MOVE, bytes: e2.bytes, b64: e2.b64 });
  }
  return { W, H, crop: [a, b, sw, sh], src: [W0, H0], violet, still, frames };
}, { base, N, KEEP, BASE, SHARP, W, MOVE, Q });
await browser.close();
server.close();

const motion = r.frames.reduce((s, f) => s + (f.bytes || 0), 0);
const summary = {
  size: `${r.W}x${r.H}`, stillKB: +(r.still.bytes / 1024).toFixed(1), motionKB: +(motion / 1024).toFixed(1),
  frames: r.frames.length, violetChanged: r.violet,
  boxes: r.frames.map((f) => (f.base ? `${f.n}:base` : `${f.n}:${f.w}x${f.h}@${f.scale}=${(f.bytes / 1024).toFixed(1)}k`)).join(' '),
};
if (!probe) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'still.webp'), Buffer.from(r.still.b64, 'base64'));
  const manifest = {
    note: 'Peeking skeleton, 12 fps stop-motion. Made by tools/make-anim.mjs; do not edit by hand.',
    fps: 12, w: r.W, h: r.H, base: BASE, still: 'still.webp', scrollEnd: BASE, peekFrom: 14, blink: 43,
    frames: r.frames.map((f) => (f.base ? { n: f.n } : { n: f.n, file: `f-${String(f.n).padStart(3, '0')}.webp`, x: f.x, y: f.y, w: f.w, h: f.h, scale: f.scale })),
    bytes: motion,
  };
  for (const f of r.frames) if (!f.base) fs.writeFileSync(path.join(out, `f-${String(f.n).padStart(3, '0')}.webp`), Buffer.from(f.b64, 'base64'));
  fs.writeFileSync(path.join(out, 'anim.json'), JSON.stringify(manifest));
  const jsonFile = path.join(here, 'images.json');
  const store = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  store.anim = { 'skeleton-closet': { size: summary.size, stillKB: summary.stillKB, motionKB: summary.motionKB, frames: summary.frames, violetChanged: r.violet, crop: r.crop } };
  fs.writeFileSync(jsonFile, JSON.stringify(store, null, 2));
}
console.log(JSON.stringify(summary, null, 1));
