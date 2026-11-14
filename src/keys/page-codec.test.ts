// The pages check a key's checksum before storing or sending it (design/round-2/landing/assets/js/felt.js).
// That copy must agree with this codec, or a real key from the server is refused by the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import vm from 'node:vm';
import { generateKey, parseKey } from './codec.ts';

function pageKeys(): { kind(k: string): string | null; mint(kind: 'api' | 'soul'): string } {
  const lines = readFileSync(decodeURIComponent(new URL('../../design/round-2/landing/assets/js/felt.js', import.meta.url).pathname), 'utf8').split('\n');
  const start = lines.findIndex((l) => /const B32 =/.test(l));
  const open = lines.findIndex((l, i) => i > start && l.includes('const keys = {'));
  const end = lines.findIndex((l, i) => i > open && /^ {2}\};/.test(l));
  assert.ok(start >= 0 && open > start && end > open, 'felt.js key code not found');
  const ctx: Record<string, unknown> = { crypto: webcrypto };
  vm.createContext(ctx);
  vm.runInContext(`${lines.slice(start, end + 1).join('\n')}\nthis.keys = keys;`, ctx);
  return ctx.keys as never;
}

test('the page accepts every key the server makes, and the server accepts keys made the page way', () => {
  const page = pageKeys();
  for (let i = 0; i < 200; i++) {
    assert.equal(page.kind(generateKey('sak')), 'api');
    assert.equal(page.kind(generateKey('ssk')), 'soul');
    const p = parseKey(page.mint('api'));
    assert.equal(p.ok, true);
  }
  const k = generateKey('sak');
  const flipped = k.slice(0, -1) + (k.endsWith('0') ? '1' : '0');
  assert.equal(page.kind(flipped), null);
});
