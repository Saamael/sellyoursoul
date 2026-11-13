// The joints of the clips, as the player draws them (plate, cut by the mask, plus the overlay), from the
// web frames in assets/img/anim/. Run from the repo root:  node design/round-2/landing/tools/anim-wobble.mjs
// Writes shots/anim-wobble.png, one row per joint, with each cut's difference (mean RGB levels inside the
// mask core, 0 to 255) next to an ordinary step of the same clip for scale:
//   skeleton: the end of the "shh" hold (opening 40 to 42) into the exit take (101 to 103, exit frames 1 to 3);
//             the door pulled shut (exit 36 to 38 = 136 to 138) into the closed plate (frame 1);
//   ball:     the rest pose (47 to 49) into the dip (13, 12, 11); the bottom of the dip (11, 10, 9, 10, 11).
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '..');
const dir = path.join(root, 'assets/img/anim');
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u === '/tool') { res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>joints</title>'); return; }
  const m = /^\/(skeleton-closet|crystal-ball)\/([\w.-]+)$/.exec(u);
  const p = m && path.join(dir, m[1], m[2]);
  if (!p || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': p.endsWith('.json') ? 'application/json' : p.endsWith('.png') ? 'image/png' : 'image/webp' }).end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.goto(base + '/tool');
const ROWS = [
  { clip: 'skeleton-closet', title: 'skeleton: end of the "shh" hold (40-42) into the exit take (exit 1-3)', frames: [40, 41, 42, 101, 102, 103], cut: [2, 3], ref: [41, 42], crop: { x: 300, y: 150, w: 300, h: 300 } },
  { clip: 'skeleton-closet', title: 'skeleton: the door pulled shut (exit 36-38) into the closed plate (frame 1)', frames: [135, 136, 137, 138, 1], cut: [3, 4], ref: [136, 137], crop: { x: 300, y: 150, w: 300, h: 500 } },
  { clip: 'crystal-ball', title: 'ball: the rest pose (47-49) into the dip (13, 12, 11)', frames: [47, 48, 49, 13, 12, 11], cut: [2, 3], ref: [12, 13], crop: { x: 190, y: 60, w: 350, h: 350 } },
  { clip: 'crystal-ball', title: 'ball: the bottom of the dip (11, 10, 9) and the rise again (10, 11)', frames: [11, 10, 9, 10, 11], cut: [2, 3], ref: [10, 11], crop: { x: 190, y: 60, w: 350, h: 350 } },
];
const r = await page.evaluate(async (rows) => {
  const cache = {};
  const bm = async (u) => (cache[u] ||= await createImageBitmap(await (await fetch(u)).blob()));
  const man = {};
  async function frame(clip, n) {
    const M = (man[clip] ||= await (await fetch(`/${clip}/anim.json`)).json());
    const c = new OffscreenCanvas(M.w, M.h), x = c.getContext('2d', { willReadFrequently: true }), b = M.box;
    x.drawImage(await bm(`/${clip}/${M.plate}`), 0, 0);
    if (n !== M.plateFrame) {
      x.globalCompositeOperation = 'destination-out'; x.drawImage(await bm(`/${clip}/${M.mask}`), b.x, b.y);
      x.globalCompositeOperation = 'lighter'; x.drawImage(await bm(`/${clip}/${M.files[n]}`), b.x, b.y);
    }
    return c;
  }
  async function diff(clip, p, q) {     // mean premultiplied RGB levels inside the mask core
    const fp = await frame(clip, p), fq = await frame(clip, q);
    const M = man[clip], b = M.box;
    const mk = new OffscreenCanvas(b.w, b.h).getContext('2d', { willReadFrequently: true }); mk.drawImage(await bm(`/${clip}/${M.mask}`), 0, 0);
    const md = mk.getImageData(0, 0, b.w, b.h).data;
    const A = fp.getContext('2d').getImageData(b.x, b.y, b.w, b.h).data, B = fq.getContext('2d').getImageData(b.x, b.y, b.w, b.h).data;
    let s = 0, c = 0;
    for (let k = 0; k < md.length; k += 4) if (md[k + 3] > 128) { for (let j = 0; j < 3; j++) s += Math.abs(A[k + j] * A[k + 3] - B[k + j] * B[k + 3]) / 255; c += 3; }
    return +(s / c).toFixed(2);
  }
  const gap = 8, head = 22, out = [];
  let Wt = 0, Ht = 10;
  for (const row of rows) { Wt = Math.max(Wt, gap + row.frames.length * (row.crop.w + gap)); Ht += head + row.crop.h + 20 + gap; }
  const strip = new OffscreenCanvas(Wt, Ht), s = strip.getContext('2d');
  s.fillStyle = '#fbf1e1'; s.fillRect(0, 0, Wt, Ht);
  let Y = 10;
  for (const row of rows) {
    const cutD = await diff(row.clip, row.frames[row.cut[0]], row.frames[row.cut[1]]);
    const refD = await diff(row.clip, row.ref[0], row.ref[1]);
    out.push({ title: row.title, cut: `${row.frames[row.cut[0]]}->${row.frames[row.cut[1]]}`, cutLevels: cutD, step: `${row.ref[0]}->${row.ref[1]}`, stepLevels: refD });
    s.fillStyle = '#2a1b3d'; s.font = '15px monospace';
    s.fillText(`${row.title}. Cut ${row.frames[row.cut[0]]}→${row.frames[row.cut[1]]}: ${cutD} levels; a step of the take (${row.ref[0]}→${row.ref[1]}): ${refD}`, gap, Y + 15);
    for (let i = 0; i < row.frames.length; i++) {
      const X = gap + i * (row.crop.w + gap), c = row.crop;
      if (i === row.cut[1]) { s.fillStyle = '#ef6a4c'; s.fillRect(X - gap + 2, Y + head, 4, c.h); }
      s.drawImage(await frame(row.clip, row.frames[i]), c.x, c.y, c.w, c.h, X, Y + head, c.w, c.h);
      s.fillStyle = '#5b4a6e'; s.font = '13px monospace';
      const n = row.frames[i];
      s.fillText(row.clip === 'skeleton-closet' && n > 100 ? `exit ${n - 100}` : `frame ${n}`, X, Y + head + c.h + 15);
    }
    Y += head + row.crop.h + 20 + gap;
  }
  const blob = await strip.convertToBlob({ type: 'image/png' });
  const buf = new Uint8Array(await blob.arrayBuffer());
  let str = ''; for (let i = 0; i < buf.length; i += 0x8000) str += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { out, png: btoa(str) };
}, ROWS);
fs.writeFileSync(path.join(root, 'shots', 'anim-wobble.png'), Buffer.from(r.png, 'base64'));
await browser.close();
server.close();
console.log(JSON.stringify(r.out));
