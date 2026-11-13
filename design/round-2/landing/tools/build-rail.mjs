// Writes the hanging-souls markup into index.html, between <!-- rail:start --> and <!-- rail:end -->.
// Run after make-souls.mjs:  node design/round-2/landing/tools/build-rail.mjs
// A soul whose image is missing gets a clearly marked stand-in. Pass --skip id,id to leave souls out.
import fs from 'node:fs';
import path from 'node:path';
import { SOULS, LENGTHS } from './souls.mjs';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const root = path.resolve(here, '..');
const htmlFile = path.join(root, 'index.html');
const store = JSON.parse(fs.readFileSync(path.join(here, 'images.json'), 'utf8'));
const byId = Object.fromEntries((store.souls || []).map((s) => [s.id, s]));
const skipArg = process.argv.indexOf('--skip');
const skip = new Set(skipArg > -1 ? process.argv[skipArg + 1].split(',') : []);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const n4 = (v) => +v.toFixed(4);
let size = null;
const items = [];
let i = 0;
for (const s of SOULS) {
  if (skip.has(s.id)) continue;
  const m = byId[s.id];
  const ok = m && !m.status && m.eyes && m.anchor;
  if (ok && !size) size = m.size.split('x').map(Number);
  const len = LENGTHS[i % LENGTHS.length];
  const ax = ok ? n4(m.anchor.x) : 0.4, ay = ok ? n4(m.anchor.y) : 0.18;
  const eyes = ok ? m.eyes.map((e) => [e.cx, e.cy, e.rx, e.ry, e.rot].map(n4).join(' ')).join('|') : '';
  const noeyes = ok && m.kbNoeyes ? ` data-noeyes="assets/img/soul-${s.id}-noeyes.webp"` : '';
  const badge = s.verified ? '<span class="badge verified">Verified</span>' : '<span class="badge demo">Demo soul</span>';
  const label = `${s.name}, ${s.trade.toLowerCase()}${s.verified ? ', verified' : ', demo soul'}. Ask for 5 cents.`;
  const art = ok
    ? `<img src="assets/img/soul-${s.id}.webp" width="${m.size.split('x')[0]}" height="${m.size.split('x')[1]}" alt="${esc(`${s.name}: ${s.alt}`)}" loading="lazy" decoding="async"><canvas class="soul-eyes" aria-hidden="true"></canvas>`
    : `<span class="standin" role="img" aria-label="${esc(`${s.name}: picture coming soon`)}"><span>Stand-in</span></span>`;
  items.push(`        <li class="soul${ok ? '' : ' is-standin'}" style="--len:${len}px;--ax:${ax};--ay:${ay}"${eyes ? ` data-eyes="${eyes}"` : ''}${noeyes}>
          <a class="hit" href="summon.html?soul=${s.slug}" aria-label="${esc(label)}"></a>
          <span class="ring" aria-hidden="true"></span>
          <div class="swing" aria-hidden="true">
            <span class="thread"></span>
            <div class="body">
              <span class="art">${art}</span>
              <span class="tag">
                <span class="tag-name">${esc(s.name)}</span>
                <span class="tag-trade">${esc(s.trade)}</span>
                <span class="tag-row"><span class="price">5¢ an answer</span>${badge}</span>
                <span class="ask">Ask for 5¢ →</span>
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
console.log(`rail: ${items.length - 1} souls (${items.filter((x) => x.includes('is-standin')).length} stand-ins) + the empty hook; art ${w}x${h}`);
