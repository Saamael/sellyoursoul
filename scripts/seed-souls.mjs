// Load souls into a deployed Worker through the real pipeline (task 2.9), as the founder.
//
//   SYS_ADMIN_SECRET=... node scripts/seed-souls.mjs <base-url> [--demo] <file.soul.md> [more files...]
//
// Each file goes to POST /api/admin/souls (the same scan as the drop page, without the daily upload
// quota), then its first version is published, so the soul is live and askable. --demo labels the souls
// "Demo soul" (use it for demo/*.soul.md, not for your own soul).
//
// Each soul key is written to .soul-keys/<slug>.soulkey (git-ignored) and never printed. Keep that folder:
// the key is the only way to change or delete the soul later. The admin secret is read from the
// environment, never from an argument, so it stays out of your shell history.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const demo = args.includes('--demo');
const [baseRaw, ...files] = args.filter((a) => a !== '--demo');
const base = (baseRaw ?? '').replace(/\/$/, '');
const secret = process.env.SYS_ADMIN_SECRET ?? '';
if (!/^https?:\/\//.test(base) || files.length === 0) {
  console.error('usage: SYS_ADMIN_SECRET=... node scripts/seed-souls.mjs <base-url> [--demo] <file.soul.md> [...]');
  process.exit(2);
}
if (secret.length < 32) {
  console.error('Set SYS_ADMIN_SECRET to the ADMIN_SECRET you gave the Worker (at least 32 characters).');
  process.exit(2);
}

const keysDir = path.resolve('.soul-keys');
mkdirSync(keysDir, { recursive: true, mode: 0o700 });
let failed = 0;

for (const file of files) {
  const body = readFileSync(file);
  const res = await fetch(`${base}/api/admin/souls${demo ? '?demo=1' : ''}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${secret}`, 'content-type': 'text/markdown; charset=utf-8', accept: 'application/json' },
    body,
  });
  let out = null;
  try { out = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || !out || !out.soul_key) {
    failed++;
    const e = (out && out.error) || {};
    console.log(`FAIL ${file}: ${res.status} ${e.code ?? ''} ${e.message ?? ''}`.trim());
    continue;
  }
  const keyFile = path.join(keysDir, `${out.slug}.soulkey`);
  writeFileSync(keyFile, out.key_file?.content ?? `soul_key: ${out.soul_key}\n`, { mode: 0o600 });
  const pub = await fetch(`${base}/api/soul/versions/${out.version}/publish`, {
    method: 'POST',
    headers: { authorization: `Bearer ${out.soul_key}`, accept: 'application/json' },
  });
  if (!pub.ok) {
    failed++;
    let pe = {};
    try { pe = (await pub.json()).error ?? {}; } catch { /* not JSON */ }
    console.log(`FAIL ${file}: uploaded as ${out.slug}, but publishing answered ${pub.status} ${pe.code ?? ''}. Key saved to ${path.relative(process.cwd(), keyFile)}.`);
    continue;
  }
  console.log(`ok   ${file} -> ${base}/summon?soul=${out.slug} (${out.chunk_count} chunks, key in ${path.relative(process.cwd(), keyFile)})`);
}
process.exit(failed ? 1 : 0);
