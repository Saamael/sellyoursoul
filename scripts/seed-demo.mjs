// Load the Demo souls in demo/*.soul.md into a deployed Worker (task 2.9).
// Usage: ADMIN_SECRET=<secret> node scripts/seed-demo.mjs <base-url>
// The secret comes from the environment only, never from argv, and is never printed.
// One soul per call. Each prints: slug, result, chunk count. Safe to run again: unchanged files answer "unchanged".
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = (process.argv[2] ?? '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(base) || process.argv.length > 3) {
  console.error('usage: ADMIN_SECRET=<secret> node scripts/seed-demo.mjs <base-url>');
  process.exit(2);
}
const secret = process.env.ADMIN_SECRET;
if (!secret) {
  console.error('ADMIN_SECRET is not set in the environment.');
  process.exit(2);
}

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'demo');
const files = readdirSync(dir).filter((f) => f.endsWith('.soul.md')).sort();
let failed = 0;

for (const f of files) {
  const slug = f.slice(0, -'.soul.md'.length);
  const text = readFileSync(join(dir, f), 'utf8');
  try {
    const res = await fetch(`${base}/api/admin/demo-souls`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
      body: JSON.stringify({ slug, text }),
    });
    const body = await res.json().catch(() => null);
    if (res.ok && body) {
      console.log(`${slug}\t${body.result}\t${body.chunk_count} chunks`);
    } else {
      failed++;
      // Status and error code only. Never the body, which could name lines of soul text.
      console.log(`${slug}\tFAILED ${res.status}\t${body?.error?.code ?? 'no_code'}`);
    }
  } catch {
    failed++;
    console.log(`${slug}\tFAILED\tno_response`);
  }
}
console.log(`${files.length - failed} of ${files.length} souls ok`);
process.exit(failed === 0 ? 0 : 1);
