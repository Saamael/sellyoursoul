// Writes the hanging-souls markup into index.html, between <!-- rail:start --> and <!-- rail:end -->.
// Run after make-souls.mjs:  node design/round-2/landing/tools/build-rail.mjs
// The cast, names, trades, badges, alt text and hang points come from assets/js/souls-data.js, the
// same file summon.html reads, so the rail and the app pages cannot drift apart. rail.js reads the
// eye positions from that file at run time too. Only the thread lengths are the rail's own (souls.mjs).
// It also warns if the eye data in souls-data.js no longer matches what make-souls.mjs measured.
// A soul whose image is missing gets a clearly marked stand-in. Pass --skip id,id to leave souls out.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { LENGTHS } from './souls.mjs';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '..');
const htmlFile = path.join(root, 'index.html');

// souls-data.js is a browser script (it sets window.SoulsData). Run our own repo file in an empty
// sandbox to read it; it touches nothing but the `window` object it is given.
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/js/souls-data.js'), 'utf8'), sandbox, { filename: 'souls-data.js' });
const { SOULS, BADGE, money } = sandbox.window.SoulsData;

const store = JSON.parse(fs.readFileSync(path.join(here, 'images.json'), 'utf8'));
const measured = Object.fromEntries((store.souls || []).map((s) => [s.id, s]));
const skipArg = process.argv.indexOf('--skip');
const skip = new Set(skipArg > -1 ? process.argv[skipArg + 1].split(',') : []);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const n4 = (v) => +(+v).toFixed(4);
const price = `${money.cents(money.PRICE)} an answer`;
const ask = `Ask for ${money.cents(money.PRICE)} →`;
const warn = [];
const items = [];
let i = 0, size = null;
for (const s of SOULS) {
  if (skip.has(s.id)) continue;
  const ok = fs.existsSync(path.join(root, s.art)) && !!s.eyes;
  if (ok && !size) size = [s.w, s.h];
  const m = measured[s.id];
  if (ok && m && m.eyes) {
    const a = s.eyes.split('|').map((e) => e.trim().split(/\s+/).map(Number));
    const b = m.eyes.map((e) => [e.cx, e.cy, e.rx, e.ry]);
    if (a.length !== b.length || a.some((e, k) => e.slice(0, 4).some((v, j) => Math.abs(v - b[k][j]) > 0.002))) warn.push(s.id);
  }
  const len = LENGTHS[i % LENGTHS.length];
  const label = BADGE[s.badge] || BADGE.demo;
  const aria = `${s.name}, ${s.trade.toLowerCase()}, ${label.toLowerCase()}. Ask for 5 cents.`;
  const art = ok
    ? `<img src="${s.art}" width="${s.w}" height="${s.h}" alt="${esc(s.alt)}" loading="lazy" decoding="async"><canvas class="soul-eyes" aria-hidden="true"></canvas>`
    : `<span class="standin" role="img" aria-label="${esc(`${s.name}: picture coming soon`)}"><span>Stand-in</span></span>`;
  items.push(`        <li class="soul${ok ? '' : ' is-standin'}" style="--len:${len}px;--ax:${n4(s.ax)};--ay:${n4(s.ay)}" data-soul="${esc(s.slug)}">
          <a class="hit" href="summon.html?soul=${encodeURIComponent(s.slug)}" aria-label="${esc(aria)}"></a>
          <span class="ring" aria-hidden="true"></span>
          <div class="swing" aria-hidden="true">
            <span class="thread"></span>
            <div class="body">
              <span class="art">${art}</span>
              <span class="tag">
                <span class="tag-name">${esc(s.name)}</span>
                <span class="tag-trade">${esc(s.trade)}</span>
                <span class="tag-row"><span class="price">${price}</span><span class="badge ${esc(s.badge)}">${esc(label)}</span></span>
                <span class="ask">${ask}</span>
              </span>
            </div>
          </div>
        </li>`);
  i++;
}
const len = LENGTHS[i % LENGTHS.length];
items.push(`        <li class="soul is-empty" style="--len:${len}px;--ax:.5;--ay:0">
          <a class="hit" href="#sell" aria-label="Your soul here. This hook is free. Sell yours."></a>
          <span class="ring" aria-hidden="true"></span>
          <div class="swing" aria-hidden="true">
            <span class="thread"></span>
            <div class="body">
              <span class="tag">
                <span class="eyelet"></span>
                <span class="tag-name">Your soul here</span>
                <span class="tag-trade">This hook is free. Your know-how could hang here.</span>
                <span class="sell-yours">Sell yours →</span>
              </span>
              <span class="art hook"><svg viewBox="0 0 40 60"><path d="M28 6v20c0 11-16 11-16 2" fill="none" stroke="#9a6a28" stroke-width="5.5" stroke-linecap="round"/><path d="M28 6v20c0 11-16 11-16 2" fill="none" stroke="#e2b04f" stroke-width="3.2" stroke-linecap="round"/><circle cx="28" cy="4" r="3.6" fill="#d9a441"/></svg></span>
            </div>
          </div>
        </li>`);

const [w, h] = size || [560, 529];
let html = fs.readFileSync(htmlFile, 'utf8');
const a = html.indexOf('<!-- rail:start -->'), b = html.indexOf('<!-- rail:end -->');
if (a < 0 || b < 0) throw new Error('rail markers not found in index.html');
html = html.slice(0, a) + '<!-- rail:start -->\n' + items.join('\n') + '\n        ' + html.slice(b);
html = html.replace(/(<ul class="track"[^>]*style=")[^"]*(")/, `$1--ar:${n4(h / w)}$2`);
fs.writeFileSync(htmlFile, html);
console.log(`rail: ${items.length - 1} souls from souls-data.js (${items.filter((x) => x.includes('is-standin')).length} stand-ins) + the empty hook; art ${w}x${h}`);
if (warn.length) console.warn(`eye data in souls-data.js differs from images.json for: ${warn.join(', ')}`);
