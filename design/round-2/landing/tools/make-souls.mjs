// Makes the web copies of the soul cut-outs for the hanging rail and measures their eyes.
// Run from the repo root:  node design/round-2/landing/tools/make-souls.mjs
//
// For every soul in souls.mjs it looks for, in design/round-2/mascot/cutout/:
//   soul-<id>.png          the cut-out with eyes (required)
//   soul-<id>-noeyes.png   the same framing without eyes (optional)
// and writes assets/img/soul-<id>.webp (+ -noeyes.webp), all cropped with ONE shared box
// (the union of every soul's bounds), so every ghost body is the same size on the rail.
//
// It measures, as fractions of the cropped image:
//   eyes:   two ellipses {cx, cy, rx (of width), ry (of height), rot (deg)} for EyeRig.
//           With an eyeless twin it uses the difference (dark here, cream there), which ignores dark
//           props such as a vinyl record; without one it pairs the two dark blobs that look like eyes.
//   anchor: {x, y} where the thread meets the top of the head (or hat), above the eyes.
// It also paints felt over the old stitched ring under each eye in the eyeless WebP (patched[]),
// and moves Kerning's violet swatch to coral in both of Kerning's files (recolor).
// Results go to tools/images.json under "souls". Writes nothing outside the landing folder.

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { SOULS } from './souls.mjs';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const cutout = path.resolve(here, '../../mascot/cutout');
const out = path.resolve(here, '../assets/img');
const WIDTH = 560, Q = 0.8;

const b64 = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.setContent('<body></body>');

const have = SOULS.map((s) => {
  const eyed = path.join(cutout, `soul-${s.id}.png`);
  const noeyes = path.join(cutout, `soul-${s.id}-noeyes.png`);
  return { ...s, eyed: fs.existsSync(eyed) ? eyed : null, noeyes: fs.existsSync(noeyes) ? noeyes : null };
});

// Pass 1: alpha bounds of every eyed cut-out, as fractions; union them.
const bounds = [];
for (const s of have) {
  if (!s.eyed) continue;
  const b = await page.evaluate(async (url) => {
    const img = new Image(); img.src = url; await img.decode();
    const W = 512, H = Math.round(img.height * W / img.width);
    const c = new OffscreenCanvas(W, H); const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) if (d[(y * W + i) * 4 + 3] > 40) {
      if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { x0: x0 / W, y0: y0 / H, x1: (x1 + 1) / W, y1: (y1 + 1) / H };
  }, b64(s.eyed));
  bounds.push({ id: s.id, ...b });
}
const m = 0.012;
const box = {
  x0: Math.max(0, Math.min(...bounds.map((b) => b.x0)) - m), y0: Math.max(0, Math.min(...bounds.map((b) => b.y0)) - m),
  x1: Math.min(1, Math.max(...bounds.map((b) => b.x1)) + m), y1: Math.min(1, Math.max(...bounds.map((b) => b.y1)) + m),
};

// Pass 2: crop, encode, measure.
const souls = [];
for (const s of have) {
  if (!s.eyed) { souls.push({ id: s.id, status: 'missing' }); continue; }
  const r = await page.evaluate(async ({ id, eyedUrl, noUrl, box, WIDTH, Q }) => {
    const load = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; };
    const eyed = await load(eyedUrl);
    const no = noUrl ? await load(noUrl) : null;
    const sx = box.x0 * eyed.width, sy = box.y0 * eyed.height, sw = (box.x1 - box.x0) * eyed.width, sh = (box.y1 - box.y0) * eyed.height;
    const W = WIDTH, H = Math.round(W * sh / sw);
    const draw = (img) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
      x.drawImage(img, sx * img.width / eyed.width, sy * img.height / eyed.height, sw * img.width / eyed.width, sh * img.height / eyed.height, 0, 0, W, H);
      return { c, d: x.getImageData(0, 0, W, H).data };
    };
    const A = draw(eyed), B = no ? draw(no) : null;
    const L = (d, i) => 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];

    const mask = new Uint8Array(W * H);
    for (let y = 0; y < H * 0.75; y++) for (let i = 0; i < W; i++) {
      const k = y * W + i;
      if (A.d[k * 4 + 3] < 200) continue;
      const le = L(A.d, k);
      if (B) { if (le < 90 && L(B.d, k) - le > 55) mask[k] = 1; }
      else if (le < 45) mask[k] = 1;
    }
    // Connected blobs, holes filled row by row (the bead highlight is bright, so it makes a hole).
    const seen = new Uint8Array(W * H);
    const blobs = [];
    for (let k0 = 0; k0 < W * H; k0++) {
      if (!mask[k0] || seen[k0]) continue;
      const rows = new Map(); let n = 0; const st = [k0]; seen[k0] = 1;
      while (st.length) {
        const k = st.pop(); const px = k % W, py = (k / W) | 0; n++;
        const r = rows.get(py); if (r) { r[0] = Math.min(r[0], px); r[1] = Math.max(r[1], px); } else rows.set(py, [px, px]);
        for (const j of [k - 1, k + 1, k - W, k + W]) if (j >= 0 && j < W * H && mask[j] && !seen[j]) { seen[j] = 1; st.push(j); }
      }
      if (n < 25) continue;
      let N = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
      for (const [y, [a, b]] of rows) for (let x = a; x <= b; x++) { N++; mx += x; my += y; xx += x * x; yy += y * y; xy += x * y; }
      mx /= N; my /= N;
      const cxx = xx / N - mx * mx, cyy = yy / N - my * my, cxy = xy / N - mx * my;
      const tr = cxx + cyy, det = cxx * cyy - cxy * cxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
      const l1 = tr / 2 + disc, l2 = tr / 2 - disc; // major, minor
      // Major axis direction (ux, uy), pointing down.
      let ux = cxy, uy = l1 - cxx; if (Math.abs(ux) + Math.abs(uy) < 1e-6) { ux = 0; uy = 1; }
      const len = Math.hypot(ux, uy); ux /= len; uy /= len; if (uy < 0) { ux = -ux; uy = -uy; }
      blobs.push({ N, x: mx, y: my, a: 2 * Math.sqrt(l1), b: 2 * Math.sqrt(Math.max(l2, 0.25)), rot: Math.atan2(-ux, uy) * 180 / Math.PI });
    }
    // Best pair: similar height on the face, similar size, a sensible distance apart.
    blobs.sort((p, q) => q.N - p.N);
    const cand = blobs.slice(0, 8);
    let best = null;
    for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
      const p = cand[i], q = cand[j];
      const dx = Math.abs(p.x - q.x), dy = Math.abs(p.y - q.y), ratio = Math.max(p.N, q.N) / Math.min(p.N, q.N);
      if (dy > H * 0.06 || ratio > 3.2 || dx < W * 0.04 || dx > W * 0.32) continue;
      if (p.a / p.b > 3.5 || q.a / q.b > 3.5) continue;
      const score = p.N + q.N;
      if (!best || score > best.score) best = { score, e: [p, q].sort((u, v) => u.x - v.x) };
    }
    const eyes = best ? best.e.map((e) => ({ cx: e.x / W, cy: e.y / H, rx: e.b / W, ry: e.a / H, rot: e.rot })) : null;

    // Anchor: above the eyes' midpoint, walk up through the head (and any hat sewn to it) until the
    // first gap. A ribbon or prop floating above the head is past the gap, so it is never the anchor.
    let anchor = null;
    if (eyes) {
      const ax = Math.round(((eyes[0].cx + eyes[1].cx) / 2) * W);
      let y = Math.round(Math.min(eyes[0].cy - eyes[0].ry, eyes[1].cy - eyes[1].ry) * H) - 2;
      const solid = (yy) => { let n = 0; for (let i = ax - 2; i <= ax + 2; i++) if (A.d[(yy * W + i) * 4 + 3] > 140) n++; return n >= 3; };
      while (y > 0 && solid(y - 1)) y--;
      anchor = { x: ax / W, y: y / H };
    }

    // Felt patch (eyeless image only). The eyeless renders keep a faint stitched ring where each
    // bead was; a blink would show it. Repaint each eye's area out to ~1.3x its size with felt:
    // the colour is a plane fitted to the cream just outside the eye (so it keeps the face's
    // shading), and the texture is borrowed from the cleanest nearby patch of the same body.
    const patched = [];
    if (B && eyes) {
      const x = B.c.getContext('2d', { willReadFrequently: true });
      const img = x.getImageData(0, 0, W, H), d = img.data, src = new Uint8ClampedArray(d);
      const CORE = 1.15, EDGE = 1.45;
      for (const e of eyes) {
        const cx = e.cx * W, cy = e.cy * H, rx = e.rx * W, ry = e.ry * H, a = e.rot * Math.PI / 180;
        const co = Math.cos(a), si = Math.sin(a);
        const rho = (px, py) => { const u = (px - cx) * co + (py - cy) * si, v = -(px - cx) * si + (py - cy) * co; return Math.hypot(u / rx, v / ry); };
        const R = Math.ceil(Math.max(rx, ry) * 1.8);
        const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(W - 1, Math.ceil(cx + R));
        const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(H - 1, Math.ceil(cy + R));
        // Ring of felt just outside the patch.
        const ring = [];
        for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
          const q = rho(px, py); if (q < EDGE || q > EDGE + 0.3) continue;
          const k = (py * W + px) * 4; if (src[k + 3] < 230) continue;
          ring.push([px - cx, py - cy, src[k], src[k + 1], src[k + 2]]);
        }
        if (ring.length < 40) continue;
        const med = [2, 3, 4].map((c) => ring.map((r) => r[c]).sort((p, q) => p - q)[ring.length >> 1]);
        const good = ring.filter((r) => Math.abs(r[2] - med[0]) + Math.abs(r[3] - med[1]) + Math.abs(r[4] - med[2]) < 60);
        // Least squares plane per channel: c = p0 + p1*dx + p2*dy.
        let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; const sc = [0, 0, 0], scx = [0, 0, 0], scy = [0, 0, 0];
        for (const [dx, dy, ...c] of good) { n++; sx += dx; sy += dy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; for (let j = 0; j < 3; j++) { sc[j] += c[j]; scx[j] += c[j] * dx; scy[j] += c[j] * dy; } }
        const M = [[n, sx, sy], [sx, sxx, sxy], [sy, sxy, syy]];
        const solve = (b) => { // Cramer's rule, 3x3
          const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
          const D = det(M); if (Math.abs(D) < 1e-9) return [b[0] / n, 0, 0];
          return [0, 1, 2].map((col) => det(M.map((row, i) => row.map((v, j) => (j === col ? b[i] : v)))) / D);
        };
        const plane = [0, 1, 2].map((j) => solve([sc[j], scx[j], scy[j]]));
        // Texture donor: the nearby offset whose patch is fully opaque and closest to plain felt.
        let donor = null;
        for (const [ox, oy] of [[-2.9, 0], [2.9, 0], [0, -2.9], [0, 2.9], [-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2], [0, 3.6], [0, -3.6]]) {
          const dx = Math.round(ox * rx), dy = Math.round(oy * ry);
          let cnt = 0, s1 = 0, s2 = 0, bad = false;
          for (let py = y0; py <= y1 && !bad; py++) for (let px = x0; px <= x1; px++) {
            if (rho(px, py) > EDGE) continue;
            const qx = px + dx, qy = py + dy;
            if (qx < 0 || qy < 0 || qx >= W || qy >= H) { bad = true; break; }
            const k = (qy * W + qx) * 4; if (src[k + 3] < 240) { bad = true; break; }
            const dl = (src[k] - med[0]) + (src[k + 1] - med[1]) + (src[k + 2] - med[2]);
            cnt++; s1 += dl; s2 += dl * dl;
          }
          if (bad || !cnt) continue;
          const mean = s1 / cnt, score = s2 / cnt; // variance plus offset from the felt colour
          if (!donor || score < donor.score) donor = { dx, dy, score, mean };
        }
        // Keep only the donor's fine felt texture: subtract a local 9x9 box blur (this drops any
        // shading edge in the donor) and clamp what is left.
        const local = (qx, qy, j) => {
          let s = 0, c = 0;
          for (let yy = Math.max(0, qy - 4); yy <= Math.min(H - 1, qy + 4); yy++) for (let xx = Math.max(0, qx - 4); xx <= Math.min(W - 1, qx + 4); xx++) { s += src[(yy * W + xx) * 4 + j]; c++; }
          return s / c;
        };
        for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
          const q = rho(px, py); if (q > EDGE) continue;
          const k = (py * W + px) * 4; if (src[k + 3] < 10) continue;
          const t = q <= CORE ? 1 : 1 - (q - CORE) / (EDGE - CORE), m = t * t * (3 - 2 * t);
          const kd = donor ? ((py + donor.dy) * W + px + donor.dx) * 4 : -1;
          for (let j = 0; j < 3; j++) {
            const base = plane[j][0] + plane[j][1] * (px - cx) + plane[j][2] * (py - cy);
            const tex = kd >= 0 ? Math.max(-14, Math.min(14, src[kd + j] - local(px + donor.dx, py + donor.dy, j))) : 0;
            d[k + j] = src[k + j] * (1 - m) + (base + tex) * m;
          }
        }
        const hex = '#' + med.map((v) => v.toString(16).padStart(2, '0')).join('');
        patched.push({ felt: hex, donor: donor ? [donor.dx, donor.dy] : null });
      }
      x.putImageData(img, 0, 0);
    }

    // Kerning only: the front swatch of the colour fan is violet, off the brand palette. Move just
    // that swatch to coral (#ef6a4c, hsl 11 84% 62%), keeping its shading. Limited to the fan's box
    // and to saturated violet, so the body's lavender rim light stays as it is.
    let recolor = null;
    if (id === 'kerning') {
      const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2; let h = 0, s = 0; if (M !== m) { const dd = M - m; s = l > 0.5 ? dd / (2 - M - m) : dd / (M + m); h = M === r ? (g - b) / dd + (g < b ? 6 : 0) : M === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h *= 60; } return [h, s, l]; };
      const rgb = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, hp = h / 60, X = c * (1 - Math.abs(hp % 2 - 1)), m = l - c / 2; const [r, g, b] = hp < 1 ? [c, X, 0] : hp < 2 ? [X, c, 0] : hp < 3 ? [0, c, X] : hp < 4 ? [0, X, c] : hp < 5 ? [X, 0, c] : [c, 0, X]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; };
      const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
      const bx0 = Math.round(0.13 * W), bx1 = Math.round(0.27 * W), by0 = Math.round(0.39 * H), by1 = Math.round(0.66 * H);
      const weight = (h, s) => Math.min(ramp(h, 240, 256), 1 - ramp(h, 314, 324)) * ramp(s, 0.18, 0.32);
      const fix = (c) => {
        const x = c.getContext('2d', { willReadFrequently: true });
        const img = x.getImageData(0, 0, W, H), d = img.data;
        const ls = [], ss = [];
        for (let y = by0; y <= by1; y++) for (let i = bx0; i <= bx1; i++) {
          const k = (y * W + i) * 4; if (d[k + 3] < 200) continue;
          const [h, s, l] = hsl(d[k], d[k + 1], d[k + 2]); if (weight(h, s) > 0.9) { ls.push(l); ss.push(s); }
        }
        if (ls.length < 200) return null;
        ls.sort((p, q) => p - q); ss.sort((p, q) => p - q);
        const mL = ls[ls.length >> 1], mS = ss[ss.length >> 1];
        let n = 0;
        for (let y = by0; y <= by1; y++) for (let i = bx0; i <= bx1; i++) {
          const k = (y * W + i) * 4; if (d[k + 3] < 8) continue;
          const [h, s, l] = hsl(d[k], d[k + 1], d[k + 2]); const w = weight(h, s); if (!w) continue;
          const [r, g, b] = rgb(11, Math.min(1, s * 0.84 / mS), Math.min(0.95, l * 0.62 / mL));
          d[k] = d[k] * (1 - w) + r * w; d[k + 1] = d[k + 1] * (1 - w) + g * w; d[k + 2] = d[k + 2] * (1 - w) + b * w; n++;
        }
        x.putImageData(img, 0, 0);
        return { pixels: n, medianL: +mL.toFixed(3), medianS: +mS.toFixed(3) };
      };
      recolor = fix(A.c); if (B) fix(B.c);
    }
    return {
      patched, recolor,
      w: W, h: H, eyes, anchor, method: B ? 'diff' : 'dark-blobs',
      eyed: A.c.toDataURL('image/webp', Q), noeyes: B ? B.c.toDataURL('image/webp', Q) : null,
    };
  }, { id: s.id, eyedUrl: b64(s.eyed), noUrl: s.noeyes ? b64(s.noeyes) : null, box, WIDTH, Q });

  const write = (name, url) => { const buf = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(path.join(out, name), buf); return Math.round(buf.length / 1024); };
  const kb = write(`soul-${s.id}.webp`, r.eyed);
  const kbNo = r.noeyes ? write(`soul-${s.id}-noeyes.webp`, r.noeyes) : null;
  if (!r.noeyes && fs.existsSync(path.join(out, `soul-${s.id}-noeyes.webp`))) fs.rmSync(path.join(out, `soul-${s.id}-noeyes.webp`));
  souls.push({ id: s.id, size: `${r.w}x${r.h}`, kb, kbNoeyes: kbNo, method: r.method, eyes: r.eyes, anchor: r.anchor, patched: r.patched, recolor: r.recolor });
}
await browser.close();

const jsonFile = path.join(here, 'images.json');
let store = {};
try { store = JSON.parse(fs.readFileSync(jsonFile, 'utf8')); } catch { /* new */ }
if (Array.isArray(store)) store = { hero: store };
store.soulBox = box;
store.souls = souls;
const fmt = (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v);
fs.writeFileSync(jsonFile, JSON.stringify(store, fmt, 2));
console.log(JSON.stringify({ box, souls }, fmt, 2));
