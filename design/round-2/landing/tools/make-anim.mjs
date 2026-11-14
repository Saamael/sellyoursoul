// Makes the web frames of a stop-motion clip for the shared player (assets/js/anim.js).
// Run from the repo root:  node design/round-2/landing/tools/make-anim.mjs [clip] [--probe]
//
// Input: RGBA master frames (12 fps) in design/round-2/mascot/anim/<clip>/frames/.
// Steps, so nothing wobbles:
//   1. One crop box for the whole clip, scaled to W px wide. Violet pulled to plum (tools/plum.js).
//   2. Register every frame to the plate frame: the x/y shift (up to ±4 px, sub-pixel) that best fits
//      the image gradients on the parts that never move (STATIC), then shift it back. The light drift
//      is matched too: a per-channel gain fitted on the same static parts.
//   3. One static plate: the registered plate frame (the closed wardrobe).
//   4. One fixed, soft mask for the moving region: the union of real motion over all frames after
//      registration, cleaned of specks, dilated DILATE px and feathered FEATHER px.
//   5. Every frame = the plate outside the mask, the frame inside it. Stored as one overlay per frame
//      (frame colour, alpha = frame alpha × mask), all full size, cropped to the mask's bounds, one
//      WebP quality for all. Exact repeats share a file.
// Output, in assets/img/anim/<clip>/: plate.webp, still.webp (the full "shh" frame: the reduced-motion
// and no-JS image), f-NNN.webp and anim.json (frame lists "enter", "hold", "exit" and the stories).
// It also measures the residual registration error on the static parts. --probe writes nothing.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const range = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => (a <= b ? a + i : a - i));
// A clip may join several master takes ("sources"): take k's frame i is clip frame from + i - 1.
// "crop" (master px [x, y, w, h], output W x H) pins the clip to an existing still instead of the alpha union.
// "near" shares a frame's file with the previous one when they differ by less than that many levels.
// "STATIC" (the union of its shapes) is where registration looks; "ROI" (the intersection of its shapes)
// limits where motion counts for the mask. Shapes are data: { x: [lo, hi] }, { y: [lo, hi] } in 0..1 of the
// output, or { dome: [cx, cy, yScale], r: [lo, hi] } for a ring around a centre. "compare" lists frame pairs whose difference inside the
// mask is printed: the joints, so a cut can be chosen where it does not pop.
const CLIPS = {
  'skeleton-closet': {
    sources: [{ dir: 'skeleton-closet/frames', from: 1, count: 48 }, { dir: 'skeleton-closet-exit/frames', from: 101, count: 48 }],
    // near 1.2: frames that move less than 1.2 levels on average (half-blink settles, a held hand) share
    // the previous file. That alone left the joined clip at 1.04 MB with the still; partial alpha in
    // steps of 4 (lossless alpha was the costly part) brings it under 1.0 MB at the same Q 0.66.
    W: 624, Q: 0.66, stillQ: 0.84, near: 1.2, alphaStep: 4,
    plate: 1,              // the closed wardrobe
    still: 36,             // "shh"
    rest: 1,
    label: 'Knock on the closet',
    // Opening: frames 2 to 7 repeat frame 1 (closed) and are cut. Hold: "shh" 37 to 42, then the exit
    // take (101 = exit frame 1) from its own "shh" to the door pulled shut (exit 38), then the closed plate.
    // Hold plus exit 1 to 8 = 14 frames, 1.17 s. The exit is its own list, so a new take swaps in here.
    seq: { enter: [1, ...range(8, 36)], hold: range(37, 42), exit: [...range(101, 138), 1] },
    play: { view: ['enter', 'hold', 'exit'], poke: ['enter', 'hold', 'exit'] },
    // Never-moving parts used to register: the left of the wardrobe, its top arch and its feet.
    STATIC: [{ x: [0, 0.46] }, { y: [0, 0.15] }, { y: [0.9, 1] }],
    compare: [...range(36, 48).map((n) => [n, 101]), [137, 1], [138, 1], [139, 1], [140, 1]],
  },
  'crystal-ball': {
    sources: [{ dir: 'crystal-ball/frames', from: 1, count: 49 }],
    // Pinned to ball b's still (prop-crystal-ball.webp, 640 x 800): scale 0.8082, fitted on the cushion and
    // the dome rim of frame 49 (mean luminance difference 3.9 levels on the cushion).
    // near 2.4: the slowest frames (9, 21, 30: under 2.4 levels of change) are held for 2 frames, on twos.
    // Partial alpha in steps of 4 and Q 0.6 (0.66 elsewhere) fit 700,000 bytes.
    crop: [-4.5485, -0.0597, 791.855, 989.819], W: 640, H: 800, Q: 0.6, stillQ: 0.84, near: 2.4, alphaStep: 4,
    // The felt clouds boil a little from frame to frame. Only the ghost's path goes in the mask: a higher
    // motion threshold, a wider opening, and islands under 15% of the ghost's region dropped.
    thresh: 90, open: 5, minBlob: 0.15,
    plate: 49,             // the ball b pose: the rest after every performance
    // The plate is ball b's still itself (not clip frame 49), so outside the mask the ball is the still,
    // pixel for pixel, with no matte fringe; frame 49 shows the still. Frames register to it.
    plateImage: 'prop-crystal-ball.webp',
    still: null,           // the page keeps ball b's own still (assets/img/prop-crystal-ball.webp)
    rest: 8,               // the hidden frame shown before the first view (swapped in off screen)
    restSeen: 49,          // if the ball is already on screen when the clip is ready, it waits on 49
    // At rest the eyes are live (anim.js): they follow the pointer, so hover plays nothing; a click, a tap,
    // Enter or Space sends the ghost down into the clouds and up again.
    hover: false,
    live: 'ball-rest.json',
    rig: 'ball-rig.json',          // after the rise the whole ghost moves as one felt puppet (anim.js)
    label: 'Dip the ghost',
    // Rise: 9 to 49 (the ghost rises 11 to 16, floats and blinks 17 to 42, settles 43 to 49).
    // Dip: from 49 down the rise in reverse (13, 12, 11, 10), a beat at 9, then the whole rise again.
    seq: { wait: [8], rise: range(9, 49), dip: [49, 13, 12, 11, 10] },
    play: { view: ['wait', 'rise'], poke: ['dip', 'rise'] },
    // Never-moving parts: the cushion and tassel, and the dome's rim. Motion only counts inside the dome.
    STATIC: [{ y: [0.72, 1] }, { dome: [0.5, 0.4, 1.25], r: [0.4, 9] }],
    ROI: [{ y: [0, 0.7] }, { dome: [0.5, 0.4, 1.25], r: [0, 0.43] }],
    compare: [[49, 12], [49, 13], [49, 14], [49, 46], [49, 47], [49, 48], [10, 9], [8, 9]],
  },
};
const name = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'skeleton-closet';
const C = CLIPS[name];
if (!C) { console.error(`Unknown clip ${name}`); process.exit(1); }
const probe = process.argv.includes('--probe');
const out = path.resolve(here, '../assets/img/anim', name);
const used = [...new Set([C.plate, C.still, ...Object.values(C.seq).flat()].filter((n) => n != null))].sort((a, b) => a - b);
const DILATE = 8, FEATHER = 6, SEARCH = 4;

const pad = (n) => String(n).padStart(3, '0');
const masterOf = (n) => {
  const s = C.sources.find((t) => n >= t.from && n < t.from + t.count);
  return s && path.resolve(here, '../../mascot/anim', s.dir, `frame-${pad(n - s.from + 1)}.png`);
};
for (const n of used) if (!masterOf(n) || !fs.existsSync(masterOf(n))) {
  console.error(`Frame ${n} is missing (${masterOf(n)}). Make the frames from alpha.webm (see design/round-2/ANIM-1-SKELETON.md).`);
  process.exit(1);
}
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u === '/tool') { res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>make-anim</title>'); return; }
  if (u === '/still' && C.plateImage) { res.writeHead(200, { 'content-type': 'image/webp' }).end(fs.readFileSync(path.resolve(here, '../assets/img', C.plateImage))); return; }
  const m = /^\/f\/(\d{1,3})$/.exec(u);
  const p = m && masterOf(+m[1]);
  if (!p || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': 'image/png' }).end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
page.on('console', (m) => process.stdout.write(`  ${m.text()}\n`));
await page.goto(base + '/tool');
await page.addScriptTag({ path: path.join(here, 'plum.js') });

const r = await page.evaluate(async ({ base, used, W, H: H1, crop, Q, stillQ, near, thresh, open, minBlob, alphaStep, plateImage, plateN, stillN, staticShapes, roiShapes, compare, DILATE, FEATHER, SEARCH }) => {
  const inShape = (s, x, y) => (s.x ? x >= s.x[0] && x < s.x[1] : s.y ? y >= s.y[0] && y < s.y[1]
    : ((d) => d >= s.r[0] && d < s.r[1])(Math.hypot(x - s.dome[0], (y - s.dome[1]) * s.dome[2])));
  const STATIC = (x, y) => staticShapes.some((s) => inShape(s, x, y));
  const ROI = (x, y) => !roiShapes || roiShapes.every((s) => inShape(s, x, y));
  const pad = (n) => String(n).padStart(3, '0');
  const bm = {};
  for (const n of used) bm[n] = await createImageBitmap(await (await fetch(`${base}/f/${n}`)).blob());
  const W0 = bm[used[0]].width, H0 = bm[used[0]].height;
  // 1. Crop box: pinned, or the union of every used frame's alpha plus a margin.
  let a, b, sw, sh, H;
  if (crop) { [a, b, sw, sh] = crop; H = H1; }
  else {
    const c0 = new OffscreenCanvas(W0, H0), x0 = c0.getContext('2d', { willReadFrequently: true });
    let e = 0, f = 0; a = W0; b = H0;
    for (const n of used) {
      x0.clearRect(0, 0, W0, H0); x0.drawImage(bm[n], 0, 0);
      const d = x0.getImageData(0, 0, W0, H0).data;
      for (let y = 0; y < H0; y++) for (let i = 0; i < W0; i++) if (d[(y * W0 + i) * 4 + 3] > 24) {
        if (i < a) a = i; if (i > e) e = i; if (y < b) b = y; if (y > f) f = y;
      }
    }
    const m = Math.round(0.012 * W0);
    a = Math.max(0, a - m); b = Math.max(0, b - m); e = Math.min(W0 - 1, e + m); f = Math.min(H0 - 1, f + m);
    sw = e - a + 1; sh = f - b + 1; H = Math.round((W * sh) / sw / 4) * 4;
  }
  const P = W * H;
  const cv = new OffscreenCanvas(W, H), cx = cv.getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingQuality = 'high';
  const frame = (n) => { cx.clearRect(0, 0, W, H); cx.drawImage(bm[n], a, b, sw, sh, 0, 0, W, H); const im = cx.getImageData(0, 0, W, H); window.plum(im.data); return im; };

  // 2. Registration on blurred luminance gradients over the static parts.
  const lumOf = (d) => {
    const L = new Float32Array(P);
    for (let k = 0; k < P; k++) L[k] = (0.3 * d[k * 4] + 0.59 * d[k * 4 + 1] + 0.11 * d[k * 4 + 2]) * d[k * 4 + 3] / 255;
    const T = new Float32Array(P);    // 3x3 box blur, to calm the felt grain
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += L[(y + j) * W + x + i];
      T[y * W + x] = s / 9;
    }
    return T;
  };
  const gradOf = (T) => {
    const gx = new Float32Array(P), gy = new Float32Array(P);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const k = y * W + x; gx[k] = T[k + 1] - T[k - 1]; gy[k] = T[k + W] - T[k - W];
    }
    return [gx, gy];
  };
  const S = [];       // sample points on the static parts (every 2nd px), away from the edges
  for (let y = SEARCH + 2; y < H - SEARCH - 2; y += 2) for (let x = SEARCH + 2; x < W - SEARCH - 2; x += 2) if (STATIC(x / W, y / H)) S.push(y * W + x);
  // The plate: the plate frame, or (plateImage) an existing still at W x H. Then every frame, the plate
  // frame included, is registered to it, and the plate frame shows the still itself.
  let plateIm;
  if (plateImage) {
    const sb = await createImageBitmap(await (await fetch(`${base}/still`)).blob());
    if (sb.width !== W || sb.height !== H) throw new Error(`plate image is ${sb.width}x${sb.height}, not ${W}x${H}`);
    const pc = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }); pc.drawImage(sb, 0, 0);
    plateIm = pc.getImageData(0, 0, W, H);
  } else plateIm = frame(plateN);
  const plateD = plateIm.data;
  const [rgx, rgy] = gradOf(lumOf(plateD));
  const Sop = S.filter((k) => plateD[k * 4 + 3] > 230);   // opaque static parts of the plate
  const cost = (gx, gy, dx, dy) => { let s = 0; const o = dy * W + dx; for (const k of Sop) { const u = rgx[k] - gx[k + o], v = rgy[k] - gy[k + o]; s += u * u + v * v; } return s; };
  const findShift = (gx, gy) => {
    let best = Infinity, bx = 0, by = 0; const c = {};
    for (let dy = -SEARCH; dy <= SEARCH; dy++) for (let dx = -SEARCH; dx <= SEARCH; dx++) {
      const v = cost(gx, gy, dx, dy); c[dx + ',' + dy] = v; if (v < best) { best = v; bx = dx; by = dy; }
    }
    const sub = (m1, c0, p1) => { const den = m1 - 2 * c0 + p1; return den > 0 ? Math.max(-0.5, Math.min(0.5, (m1 - p1) / (2 * den))) : 0; };
    const fx = Math.abs(bx) < SEARCH ? sub(c[(bx - 1) + ',' + by], best, c[(bx + 1) + ',' + by]) : 0;
    const fy = Math.abs(by) < SEARCH ? sub(c[bx + ',' + (by - 1)], best, c[bx + ',' + (by + 1)]) : 0;
    return [bx + fx, by + fy];
  };
  const shifted = (im, dx, dy) => {      // the frame moved by (-dx, -dy), sub-pixel
    const t = new OffscreenCanvas(W, H); t.getContext('2d').putImageData(im, 0, 0);
    cx.clearRect(0, 0, W, H); cx.drawImage(t, -dx, -dy);
    return cx.getImageData(0, 0, W, H);
  };
  // Per-channel gain on the static parts, so the light matches the plate.
  const gainOf = (d) => {
    const s = [0, 0, 0], t = [0, 0, 0];
    for (const k of Sop) { if (d[k * 4 + 3] < 230) continue; for (let c = 0; c < 3; c++) { s[c] += plateD[k * 4 + c]; t[c] += d[k * 4 + c]; } }
    return s.map((v, c) => (t[c] ? v / t[c] : 1));
  };
  // Self-test of the estimator: move the plate by a known (1.6, -2.3) px and find it again.
  const selfTest = (() => { const t = shifted(plateIm, -1.6, 2.3); const [gx, gy] = gradOf(lumOf(t.data)); return findShift(gx, gy); })();
  const reg = {}, raw = {}, resid = {}, gains = {};
  reg[plateN] = plateIm;
  for (const n of used) {
    if (n === plateN) { raw[n] = [0, 0]; resid[n] = [0, 0]; gains[n] = [1, 1, 1]; continue; }
    const im = frame(n);
    const [gx, gy] = gradOf(lumOf(im.data));
    const [dx, dy] = findShift(gx, gy);
    const r2 = shifted(im, dx, dy);
    const g = gainOf(r2.data); gains[n] = g;
    for (let k = 0; k < P; k++) for (let c = 0; c < 3; c++) r2.data[k * 4 + c] = Math.min(255, r2.data[k * 4 + c] * g[c]);
    reg[n] = r2; raw[n] = [dx, dy];
    const [hx, hy] = gradOf(lumOf(r2.data));
    resid[n] = findShift(hx, hy);   // what is left after registration
  }
  // 4. Motion mask: where a registered frame still differs from the plate (5x5 box-blurred difference).
  const motion = new Uint8Array(P), roi = new Uint8Array(P);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) roi[y * W + x] = ROI(x / W, y / H) ? 1 : 0;
  const blur = (A, r) => {            // separable box blur, Float32
    const T = new Float32Array(P), O = new Float32Array(P), n = 2 * r + 1;
    for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += A[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { T[y * W + x] = s / n; s += A[y * W + Math.min(W - 1, x + r + 1)] - A[y * W + Math.max(0, x - r)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += T[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { O[y * W + x] = s / n; s += T[Math.min(H - 1, y + r + 1) * W + x] - T[Math.max(0, y - r) * W + x]; } }
    return O;
  };
  for (const n of used) {
    if (n === plateN) continue;
    const d = reg[n].data, D = new Float32Array(P);
    for (let k = 0; k < P; k++) {
      const pa = plateD[k * 4 + 3] / 255, fa = d[k * 4 + 3] / 255;
      D[k] = Math.abs(d[k * 4] * fa - plateD[k * 4] * pa) + Math.abs(d[k * 4 + 1] * fa - plateD[k * 4 + 1] * pa) + Math.abs(d[k * 4 + 2] * fa - plateD[k * 4 + 2] * pa) + Math.abs(d[k * 4 + 3] - plateD[k * 4 + 3]);
    }
    const B = blur(D, 2);
    for (let k = 0; k < P; k++) if (B[k] > thresh && roi[k]) motion[k] = 1;
  }
  const OPEN = open;
  // Clean specks (opening by 3 px), then dilate DILATE px (round), then feather FEATHER px.
  const dist = (src, val) => {         // chamfer distance to the nearest pixel with src === val
    const D = new Float32Array(P).fill(1e9);
    for (let k = 0; k < P; k++) if (src[k] === val) D[k] = 0;
    const s2 = Math.SQRT2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x; let v = D[k];
      if (x > 0) v = Math.min(v, D[k - 1] + 1); if (y > 0) { v = Math.min(v, D[k - W] + 1); if (x > 0) v = Math.min(v, D[k - W - 1] + s2); if (x < W - 1) v = Math.min(v, D[k - W + 1] + s2); } D[k] = v; }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const k = y * W + x; let v = D[k];
      if (x < W - 1) v = Math.min(v, D[k + 1] + 1); if (y < H - 1) { v = Math.min(v, D[k + W] + 1); if (x < W - 1) v = Math.min(v, D[k + W + 1] + s2); if (x > 0) v = Math.min(v, D[k + W - 1] + s2); } D[k] = v; }
    return D;
  };
  let d0 = dist(motion, 0);
  const er = new Uint8Array(P); for (let k = 0; k < P; k++) er[k] = d0[k] > OPEN ? 1 : 0;   // erode OPEN
  if (minBlob > 0) {                   // drop islands smaller than minBlob x the largest (felt boil, not motion)
    const lab = new Int32Array(P), sizes = [0], stack = [];
    for (let k0 = 0; k0 < P; k0++) if (er[k0] && !lab[k0]) {
      const id = sizes.length; let n = 0; stack.push(k0); lab[k0] = id;
      while (stack.length) { const k = stack.pop(); n++; const x = k % W;
        for (const j of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (j >= 0 && j < P && er[j] && !lab[j]) { lab[j] = id; stack.push(j); } }
      sizes.push(n);
    }
    const big = Math.max(...sizes);
    for (let k = 0; k < P; k++) if (er[k] && sizes[lab[k]] < minBlob * big) er[k] = 0;
  }
  let d1 = dist(er, 1);
  const mask0 = new Uint8Array(P); for (let k = 0; k < P; k++) mask0[k] = d1[k] <= OPEN + DILATE ? 1 : 0;   // re-grow OPEN, dilate DILATE
  const mk = new Float32Array(P); for (let k = 0; k < P; k++) mk[k] = mask0[k];
  const soft = blur(blur(mk, FEATHER / 2), FEATHER / 2);
  const M = new Float32Array(P); for (let k = 0; k < P; k++) M[k] = mask0[k] ? Math.max(soft[k], d1[k] <= 3 + DILATE - FEATHER ? 1 : 0) : soft[k];
  let bx0 = W, by0 = H, bx1 = 0, by1 = 0, area = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (M[y * W + x] > 0.004) { area++; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  const box = { x: bx0, y: by0, w: bx1 - bx0 + 1, h: by1 - by0 + 1 };

  // 5. Overlays and the plate, full size, one quality. Exact repeats share a file.
  const toB64 = async (c, q) => {
    const blob = await c.convertToBlob({ type: 'image/webp', quality: q });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { b64: btoa(s), bytes: buf.length };
  };
  const fullCanvas = (im) => { const c = new OffscreenCanvas(W, H); c.getContext('2d').putImageData(im, 0, 0); return c; };
  const plate = plateImage ? { b64: '', bytes: 0 } : await toB64(fullCanvas(plateIm), stillQ);
  let still = null;
  if (stillN != null) {
    const stillIm = new ImageData(W, H), sd = stillIm.data, fd = reg[stillN].data;
    for (let k = 0; k < P; k++) { const w = M[k]; for (let c = 0; c < 4; c++) sd[k * 4 + c] = plateD[k * 4 + c] * (1 - w) + fd[k * 4 + c] * w; }
    still = await toB64(fullCanvas(stillIm), stillQ);
  }
  // The mask itself, for the player: alpha = M over the box. The player cuts the plate by it
  // (destination-out) and adds the overlay (lighter), so inside the mask the frame replaces the plate
  // exactly, alpha included, and outside it the plate's own alpha is kept.
  // One byte per pixel, written as a palette PNG in Node (maskPalettePng below).
  const maskA = new Uint8Array(box.w * box.h);
  for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) maskA[y * box.w + x] = Math.round(M[(box.y + y) * W + box.x + x] * 255);
  let maskB = ''; for (let i = 0; i < maskA.length; i += 0x8000) maskB += String.fromCharCode(...maskA.subarray(i, i + 0x8000));
  const maskFile = { alpha: btoa(maskB) };
  // Joints: mean premultiplied RGB difference (levels) between two registered frames inside the mask core.
  const joints = compare.filter(([p, q]) => reg[p] && reg[q]).map(([p, q]) => {
    const A = reg[p].data, B2 = reg[q].data; let s = 0, c = 0;
    for (let k = 0; k < P; k++) if (M[k] > 0.5) { for (let ch = 0; ch < 3; ch++) s += Math.abs(A[k * 4 + ch] * A[k * 4 + 3] - B2[k * 4 + ch] * B2[k * 4 + 3]) / 255; c += 3; }
    return [p, q, +(s / c).toFixed(2)];
  });
  const files = {}, overlays = [], steps = {};
  let prev = null;
  for (const n of used) {
    if (n === plateN) continue;
    const o = new ImageData(box.w, box.h), od = o.data, fd = reg[n].data;
    for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) {
      const k = (box.y + y) * W + box.x + x, q = (y * box.w + x) * 4;
      od[q] = fd[k * 4]; od[q + 1] = fd[k * 4 + 1]; od[q + 2] = fd[k * 4 + 2];
      // WebP keeps alpha lossless, and the dome's soft alpha is costly; alphaStep rounds partial alpha
      // to steps of that many levels (0 and 255 stay exact). An error of at most alphaStep / 2 levels.
      const av = fd[k * 4 + 3] * M[k];
      // Under half a level it is 0, so where the mask file is 0 the overlay is 0 too (the plate stays exact).
      const ar = Math.round(av);
      od[q + 3] = alphaStep > 1 && ar > 0 && ar < 255 ? Math.min(254, Math.max(1, Math.round(av / alphaStep) * alphaStep)) : ar;
    }
    if (prev) {                        // an exact repeat of the previous frame (within 0.6 levels)?
      let s = 0, c = 0; const pd = prev.im.data;
      for (let q = 0; q < od.length; q += 4) if (od[q + 3] > 128) { s += Math.abs(od[q] - pd[q]) + Math.abs(od[q + 1] - pd[q + 1]) + Math.abs(od[q + 2] - pd[q + 2]); c += 3; }
      if (c) steps[n] = +(s / c).toFixed(2);
      if (c && s / c < near) { files[n] = prev.file; continue; }
    }
    const c = new OffscreenCanvas(box.w, box.h); c.getContext('2d').putImageData(o, 0, 0);
    const enc = await toB64(c, Q);
    const file = `f-${pad(n)}.webp`;
    files[n] = file; prev = { im: o, file };
    overlays.push({ n, file, ...enc });
  }
  // A thumbnail of the mask, to look at.
  const mt = new OffscreenCanvas(W, H), mx = mt.getContext('2d'); mx.putImageData(plateIm, 0, 0);
  const mi = mx.getImageData(0, 0, W, H);
  for (let k = 0; k < P; k++) { const w = M[k] * 0.6; mi.data[k * 4] = mi.data[k * 4] * (1 - w) + 239 * w; mi.data[k * 4 + 1] *= 1 - w; mi.data[k * 4 + 2] *= 1 - w; mi.data[k * 4 + 3] = Math.max(mi.data[k * 4 + 3], M[k] * 255); }
  mx.putImageData(mi, 0, 0);
  const maskPng = await (async () => { const blob = await mt.convertToBlob({ type: 'image/png' }); const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s); })();
  const mag = (v) => Math.hypot(v[0], v[1]);
  return {
    W, H, crop: [a, b, sw, sh], box, maskArea: area, plate, still, maskFile, joints, steps, files, overlays, maskPng,
    raw, resid, gains, selfTest,
    rawMax: Math.max(...Object.values(raw).map(mag)), residMax: Math.max(...Object.values(resid).map(mag)),
    staticSamples: Sop.length,
  };
}, { base, used, W: C.W, H: C.H, crop: C.crop || null, Q: C.Q, stillQ: C.stillQ, near: C.near, thresh: C.thresh ?? 60, open: C.open ?? 3, minBlob: C.minBlob ?? 0, alphaStep: C.alphaStep ?? 1, plateImage: !!C.plateImage, plateN: C.plate, stillN: C.still, staticShapes: C.STATIC, roiShapes: C.ROI || null, compare: C.compare || [], DILATE, FEATHER, SEARCH });
await browser.close();
server.close();

// The mask as an 8-bit palette PNG: palette entry v is black with alpha v (tRNS), one byte per pixel.
function maskPalettePng(alpha, w, h) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3;
  const plte = Buffer.alloc(256 * 3), trns = Buffer.from(Array.from({ length: 256 }, (_, v) => v));
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) {               // PNG filter 2 ("Up"): each row as its change from the row above
    raw[y * (w + 1)] = 2;
    for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = (alpha[y * w + x] - (y ? alpha[(y - 1) * w + x] : 0)) & 255;
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('tRNS', trns),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const maskPng = maskPalettePng(Buffer.from(r.maskFile.alpha, 'base64'), r.box.w, r.box.h);
r.maskFile.bytes = maskPng.length;
const motion = r.overlays.reduce((s, o) => s + o.bytes, 0);
const fetched = motion + r.plate.bytes + r.maskFile.bytes;   // what the player fetches; the still is the page's <img>
const round2 = (v) => +v.toFixed(2);
const summary = {
  clip: name, size: `${r.W}x${r.H}`, box: r.box, overlays: r.overlays.length, sharedRepeats: Object.keys(r.files).length - r.overlays.length,
  plateKB: round2(r.plate.bytes / 1024), maskKB: round2(r.maskFile.bytes / 1024), stillKB: r.still ? round2(r.still.bytes / 1024) : null, motionKB: round2(motion / 1024), clipKB: round2(fetched / 1024),
  joints: r.joints, steps: r.steps, overlayKB: Object.fromEntries(r.overlays.map((o) => [o.n, round2(o.bytes / 1024)])),
  registration: { rawShiftMaxPx: round2(r.rawMax), residualMaxPx: round2(r.residMax), selfTestFound: r.selfTest.map(round2), selfTestTrue: [1.6, -2.3], gainRange: [Math.min(...Object.values(r.gains).flat()), Math.max(...Object.values(r.gains).flat())].map((v) => +v.toFixed(3)), staticSamples: r.staticSamples },
  perFrame: Object.fromEntries(Object.keys(r.raw).map((n) => [n, { raw: r.raw[n].map(round2), resid: r.resid[n].map(round2) }])),
};
if (!probe) {
  // Clear the old frames, but keep files made by other tools (rest-* from make-ball-rest.py, rig-* from make-ball-rig.py).
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (!/^(rest|rig)-/.test(f)) fs.rmSync(path.join(out, f));
  if (!C.plateImage) fs.writeFileSync(path.join(out, 'plate.webp'), Buffer.from(r.plate.b64, 'base64'));
  if (r.still) fs.writeFileSync(path.join(out, 'still.webp'), Buffer.from(r.still.b64, 'base64'));
  fs.writeFileSync(path.join(out, 'mask.png'), maskPng);
  for (const o of r.overlays) fs.writeFileSync(path.join(out, o.file), Buffer.from(o.b64, 'base64'));
  const manifest = {
    note: 'Made by tools/make-anim.mjs; do not edit by hand. "plateFrame" is the plate; other frames are overlays drawn at "box" over it, through "mask".',
    fps: 12, w: r.W, h: r.H, plate: C.plateImage ? `../../${C.plateImage}` : 'plate.webp', mask: 'mask.png', plateFrame: C.plate, box: r.box, label: C.label,
    rest: C.rest, restSeen: C.restSeen ?? C.rest, hover: C.hover ?? true, files: r.files, seq: C.seq, play: C.play, bytes: fetched,
  };
  if (C.live) {                                       // live eyes at rest, from tools/ball-rest.json
    const L = JSON.parse(fs.readFileSync(path.join(here, C.live), 'utf8'));
    for (const f of [L.patch, L.sprite]) if (!fs.existsSync(path.join(out, f))) { console.error(`${f} is missing: run tools/make-ball-rest.py`); process.exit(1); }
    manifest.live = { frame: C.plate, patch: L.patch, sprite: L.sprite, box: L.box, split: L.split, eyes: L.eyes };
  }
  if (C.rig) {                                        // the felt-puppet rig at rest, from tools/ball-rig.json
    const { note, ...G } = JSON.parse(fs.readFileSync(path.join(here, C.rig), 'utf8'));
    for (const f of [G.bg, G.core, G.matte, G.front, G.ext]) if (!fs.existsSync(path.join(out, f))) { console.error(`${f} is missing: run tools/make-ball-rig.py`); process.exit(1); }
    manifest.rig = G;
  }
  fs.writeFileSync(path.join(out, 'anim.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(here, '..', 'shots', `anim-mask-${name}.png`), Buffer.from(r.maskPng, 'base64'));
  const jsonFile = path.join(here, 'images.json');
  const store = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  store.anim = store.anim || {};
  const { perFrame, ...keep } = summary;
  store.anim[name] = { ...keep, crop: r.crop };
  fs.writeFileSync(jsonFile, JSON.stringify(store, null, 2));
}
else fs.writeFileSync(path.join(here, '..', 'shots', `anim-mask-${name}-probe.png`), Buffer.from(r.maskPng, 'base64'));
console.log(JSON.stringify({ ...summary, perFrame: undefined }));
