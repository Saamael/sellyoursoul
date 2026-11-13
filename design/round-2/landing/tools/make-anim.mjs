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
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const range = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => (a <= b ? a + i : a - i));
const CLIPS = {
  'skeleton-closet': {
    src: 'skeleton-closet/frames', count: 48, W: 624, Q: 0.66, stillQ: 0.84,
    plate: 1,              // the closed wardrobe
    still: 36,             // "shh"
    // Frames 2 to 7 repeat frame 1 (closed) and are cut. The hold keeps "shh" about 1.2 s, with the one
    // blink at 43. Until the real exit clip arrives, the exit is the opening played backwards.
    seq: { enter: [1, ...range(8, 36)], hold: [...range(37, 48), 48, 48], exit: [...range(36, 8), 1] },
    play: { view: ['enter', 'hold', 'exit'], poke: ['enter', 'hold', 'exit'] },
    // Never-moving parts used to register: the left of the wardrobe, its top arch and its feet.
    STATIC: (x, y) => x < 0.46 || y < 0.15 || y > 0.9,
  },
};
const name = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'skeleton-closet';
const C = CLIPS[name];
if (!C) { console.error(`Unknown clip ${name}`); process.exit(1); }
const probe = process.argv.includes('--probe');
const src = path.resolve(here, '../../mascot/anim', C.src);
const out = path.resolve(here, '../assets/img/anim', name);
const used = [...new Set([C.plate, C.still, ...Object.values(C.seq).flat()])].sort((a, b) => a - b);
const DILATE = 8, FEATHER = 6, SEARCH = 4;

const pad = (n) => String(n).padStart(3, '0');
if (!fs.existsSync(path.join(src, 'frame-001.png'))) {
  console.error(`Frames missing in ${src}. Make them from alpha.webm (see design/round-2/ANIM-1-SKELETON.md).`);
  process.exit(1);
}
const server = http.createServer((req, res) => {
  const f = path.basename(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (f === 'tool') { res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>make-anim</title>'); return; }
  const p = path.join(src, f);
  if (!/^frame-\d{3}\.png$/.test(f) || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': 'image/png' }).end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
page.on('console', (m) => process.stdout.write(`  ${m.text()}\n`));
await page.goto(base + '/tool');
await page.addScriptTag({ path: path.join(here, 'plum.js') });

const r = await page.evaluate(async ({ base, count, used, W, Q, stillQ, plateN, stillN, staticSrc, DILATE, FEATHER, SEARCH }) => {
  const STATIC = new Function('return ' + staticSrc)();   // our own config function, passed as text
  const pad = (n) => String(n).padStart(3, '0');
  const bm = {};
  for (let n = 1; n <= count; n++) bm[n] = await createImageBitmap(await (await fetch(`${base}/frame-${pad(n)}.png`)).blob());
  const W0 = bm[1].width, H0 = bm[1].height;
  // 1. Crop box: the union of every frame's alpha, plus a margin.
  const c0 = new OffscreenCanvas(W0, H0), x0 = c0.getContext('2d', { willReadFrequently: true });
  let a = W0, b = H0, e = 0, f = 0;
  for (let n = 1; n <= count; n++) {
    x0.clearRect(0, 0, W0, H0); x0.drawImage(bm[n], 0, 0);
    const d = x0.getImageData(0, 0, W0, H0).data;
    for (let y = 0; y < H0; y++) for (let i = 0; i < W0; i++) if (d[(y * W0 + i) * 4 + 3] > 24) {
      if (i < a) a = i; if (i > e) e = i; if (y < b) b = y; if (y > f) f = y;
    }
  }
  const m = Math.round(0.012 * W0);
  a = Math.max(0, a - m); b = Math.max(0, b - m); e = Math.min(W0 - 1, e + m); f = Math.min(H0 - 1, f + m);
  const sw = e - a + 1, sh = f - b + 1, H = Math.round((W * sh) / sw / 4) * 4, P = W * H;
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
  const plateIm = frame(plateN);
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
  const motion = new Uint8Array(P);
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
    for (let k = 0; k < P; k++) if (B[k] > 60) motion[k] = 1;
  }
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
  const er = new Uint8Array(P); for (let k = 0; k < P; k++) er[k] = d0[k] > 3 ? 1 : 0;   // erode 3
  let d1 = dist(er, 1);
  const mask0 = new Uint8Array(P); for (let k = 0; k < P; k++) mask0[k] = d1[k] <= 3 + DILATE ? 1 : 0;   // re-grow 3, dilate DILATE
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
  const plate = await toB64(fullCanvas(plateIm), stillQ);
  const stillIm = new ImageData(W, H);
  { const sd = stillIm.data, fd = reg[stillN].data;
    for (let k = 0; k < P; k++) { const w = M[k]; for (let c = 0; c < 4; c++) sd[k * 4 + c] = plateD[k * 4 + c] * (1 - w) + fd[k * 4 + c] * w; } }
  const still = await toB64(fullCanvas(stillIm), stillQ);
  const files = {}, overlays = [];
  let prev = null;
  for (const n of used) {
    if (n === plateN) continue;
    const o = new ImageData(box.w, box.h), od = o.data, fd = reg[n].data;
    for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) {
      const k = (box.y + y) * W + box.x + x, q = (y * box.w + x) * 4;
      od[q] = fd[k * 4]; od[q + 1] = fd[k * 4 + 1]; od[q + 2] = fd[k * 4 + 2]; od[q + 3] = fd[k * 4 + 3] * M[k];
    }
    if (prev) {                        // an exact repeat of the previous frame (within 0.6 levels)?
      let s = 0, c = 0; const pd = prev.im.data;
      for (let q = 0; q < od.length; q += 4) if (od[q + 3] > 128) { s += Math.abs(od[q] - pd[q]) + Math.abs(od[q + 1] - pd[q + 1]) + Math.abs(od[q + 2] - pd[q + 2]); c += 3; }
      if (c && s / c < 0.6) { files[n] = prev.file; continue; }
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
    W, H, crop: [a, b, sw, sh], box, maskArea: area, plate, still, files, overlays, maskPng,
    raw, resid, gains, selfTest,
    rawMax: Math.max(...Object.values(raw).map(mag)), residMax: Math.max(...Object.values(resid).map(mag)),
    staticSamples: Sop.length,
  };
}, { base, count: C.count, used, W: C.W, Q: C.Q, stillQ: C.stillQ, plateN: C.plate, stillN: C.still, staticSrc: C.STATIC.toString(), DILATE, FEATHER, SEARCH });
await browser.close();
server.close();

const motion = r.overlays.reduce((s, o) => s + o.bytes, 0);
const total = motion + r.plate.bytes + r.still.bytes;
const round2 = (v) => +v.toFixed(2);
const summary = {
  clip: name, size: `${r.W}x${r.H}`, box: r.box, overlays: r.overlays.length, sharedRepeats: Object.keys(r.files).length - r.overlays.length,
  plateKB: round2(r.plate.bytes / 1024), stillKB: round2(r.still.bytes / 1024), motionKB: round2(motion / 1024), totalKB: round2(total / 1024),
  registration: { rawShiftMaxPx: round2(r.rawMax), residualMaxPx: round2(r.residMax), selfTestFound: r.selfTest.map(round2), selfTestTrue: [1.6, -2.3], gainRange: [Math.min(...Object.values(r.gains).flat()), Math.max(...Object.values(r.gains).flat())].map((v) => +v.toFixed(3)), staticSamples: r.staticSamples },
  perFrame: Object.fromEntries(Object.keys(r.raw).map((n) => [n, { raw: r.raw[n].map(round2), resid: r.resid[n].map(round2) }])),
};
if (!probe) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'plate.webp'), Buffer.from(r.plate.b64, 'base64'));
  fs.writeFileSync(path.join(out, 'still.webp'), Buffer.from(r.still.b64, 'base64'));
  for (const o of r.overlays) fs.writeFileSync(path.join(out, o.file), Buffer.from(o.b64, 'base64'));
  const manifest = {
    note: 'Made by tools/make-anim.mjs; do not edit by hand. Frame 1 is the plate; other frames are overlays drawn at "box" over it.',
    fps: 12, w: r.W, h: r.H, plate: 'plate.webp', still: 'still.webp', plateFrame: C.plate, box: r.box,
    files: r.files, seq: C.seq, play: C.play, bytes: total,
  };
  fs.writeFileSync(path.join(out, 'anim.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(here, '..', 'shots', `anim-mask-${name}.png`), Buffer.from(r.maskPng, 'base64'));
  const jsonFile = path.join(here, 'images.json');
  const store = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  store.anim = store.anim || {};
  const { perFrame, ...keep } = summary;
  store.anim[name] = { ...keep, crop: r.crop };
  fs.writeFileSync(jsonFile, JSON.stringify(store, null, 2));
}
console.log(JSON.stringify(summary));
