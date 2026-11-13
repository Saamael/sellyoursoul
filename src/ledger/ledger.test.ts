// P1 (split) and the source rule: nothing updates or deletes ledger_entries, postings or posting_seals.
// The database properties P2 to P7, P43 to P47 run in workerd: test/worker/ledger.test.ts.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import fc from 'fast-check';
import { split } from './split.ts';

describe('P1 split', () => {
  it('seller + house = p, both >= 0, and 0 <= seller - 0.7p < 1', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1_000_000_000 }), (p) => {
        const { seller, house } = split(p);
        assert.equal(seller + house, p);
        assert.ok(seller >= 0 && house >= 0);
        // Compare in integers: 0 <= seller - 7p/10 < 1  <=>  0 <= 10*seller - 7p < 10.
        const diff = 10 * seller - 7 * p;
        assert.ok(diff >= 0 && diff < 10, `p=${p} diff=${diff}`);
      }),
      { numRuns: 2000 },
    );
  });

  it('is exact at every multiple of 10,000', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000 }), (k) => {
        const p = k * 10_000;
        assert.deepEqual(split(p), { seller: 7 * k * 1_000, house: 3 * k * 1_000 });
      }),
    );
  });

  it('5¢ is 35,000 to the soul and 15,000 to the house', () => {
    assert.deepEqual(split(50_000), { seller: 35_000, house: 15_000 });
  });

  it('rejects fractions and negatives', () => {
    assert.throws(() => split(0.5));
    assert.throws(() => split(-1));
  });
});

describe('ledger source rules', () => {
  it('no UPDATE or DELETE on ledger_entries, postings or posting_seals', () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    assert.ok(files.length >= 4);
    const bad = /(UPDATE|DELETE\s+FROM)\s+(ledger_entries|postings|posting_seals)\b/i;
    for (const f of files) {
      const text = readFileSync(`${dir}/${f}`, 'utf8');
      assert.ok(!bad.test(text), `${f} changes an append-only table`);
    }
  });
});
