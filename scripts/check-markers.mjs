// Fails when a leftover buyer-key placeholder marker is in a page or script (task 3.7, task 5.7).
// The name is chosen (the summoning candle), so any marker left behind is a bug. Run: npm run check:markers
// The marker is built at runtime, so this file never matches itself. Specs and docs may name the marker; they are
// not scanned.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const MARKER = ['BUYER', 'KEY', 'NAME'].join('-');
const roots = ['design/round-2/landing', 'scripts', 'src', 'prompts'];
const skipDirs = new Set(['node_modules', 'shots', 'img', 'fonts', '.wrangler']);
const exts = /\.(html|css|js|mjs|ts|md|json|xml|txt)$/;
const found = [];

function walk(dir) {
  let names;
  try { names = readdirSync(dir); } catch { return; }
  for (const name of names) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { if (!skipDirs.has(name)) walk(p); continue; }
    if (!exts.test(name)) continue;
    const lines = readFileSync(p, 'utf8').split('\n');
    lines.forEach((l, i) => { if (l.includes(MARKER)) found.push(`${p}:${i + 1}`); });
  }
}
for (const r of roots) walk(r);

if (found.length) {
  console.error(`Leftover ${MARKER} marker in ${found.length} place(s). Replace it with the summoning candle wording:`);
  for (const f of found) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`No ${MARKER} marker in ${roots.join(', ')}.`);
