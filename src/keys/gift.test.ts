// Gift candles (src/keys/gift.ts) on the real schema: every file in migrations/, applied to node:sqlite one
// transaction per file, as D1 applies them. Keys are generated at runtime. No key-shaped literal is in this file.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';import fc from 'fast-check';
import type { Db, Stmt } from './db.ts';
import { centsToMicro, GIFT_MAX_CENTS, GIFT_MIN_CENTS, GIFT_PER_SOUL_MAX, GIFT_PER_SOUL_MIN, mintGiftKey } from './gift.ts';
import type { KeyHasher } from './hash.ts';
import { lookupApiKey } from './store.ts';

const MIGRATIONS = join(import.meta.dirname, '..', '..', 'migrations');
const hasher: KeyHasher = { pepper: 'test-pepper-' + crypto.randomUUID(), version: 1 };

function makeDb() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys = ON');
  for (const f of readdirSync(MIGRATIONS).filter((n) => /^\d{4}_.*\.sql$/.test(n)).sort()) {
    sql.exec(`BEGIN; ${readFileSync(join(MIGRATIONS, f), 'utf8')}; COMMIT;`);
  }
  type SyncStmt = Stmt & { sync(): unknown };
  const mk = (text: string, values: unknown[] = []): SyncStmt => ({
    sync: () => sql.prepare(text).run(...(values as never[])),
    bind: (...v: unknown[]) => mk(text, v),
    first: async <T>() => (sql.prepare(text).get(...(values as never[])) as T | undefined) ?? null,
    run: async () => ({ meta: { changes: Number(sql.prepare(text).run(...(values as never[])).changes) } }),
  });
  const db: Db = {
    prepare: (text: string) => mk(text),
    batch: async (stmts: Stmt[]) => {
      sql.exec('BEGIN');
      try {
        const out = stmts.map((s) => (s as SyncStmt).sync());
        sql.exec('COMMIT');
        return out;
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
  };
  const one = <T>(q: string, ...v: unknown[]) => sql.prepare(q).get(...(v as never[])) as T;
  const count = (t: string) => one<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`).n;
  const promo = () => one<{ amount: number }>("SELECT amount FROM balances WHERE id = 'promo'").amount;
  return { db, one, count, promo };
}

const idemArb = fc.stringMatching(/^[A-Za-z0-9_-]{8,64}$/);

describe('mintGiftKey', () => {
  it('any amount and limit in range mints one key with exactly that free credit and limit; the same request id never mints twice', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: GIFT_MIN_CENTS, max: GIFT_MAX_CENTS }),
        fc.integer({ min: GIFT_PER_SOUL_MIN, max: GIFT_PER_SOUL_MAX }),
        idemArb,
        async (cents, perSoulMax, idemKey) => {
          const { db, one, count, promo } = makeDb();
          const pool = promo();
          const amountMicro = centsToMicro(cents);
          const res = await mintGiftKey({ db, hasher, idemKey, amountMicro, perSoulMax, now: 1 });
          assert.equal(res.ok, true);
          if (!res.ok) return;
          assert.deepEqual(await lookupApiKey(db, hasher, res.apiKey), { found: true, keyId: res.keyId, balanceId: `buyer:${res.keyId}`, kind: 'demo' });
          assert.equal(one<{ amount: number }>('SELECT amount FROM balances WHERE id = ?', `free:${res.keyId}`).amount, amountMicro);
          assert.equal(one<{ amount: number }>('SELECT amount FROM balances WHERE id = ?', `buyer:${res.keyId}`).amount, 0);
          assert.equal(promo(), pool - amountMicro);
          const row = one<Record<string, unknown>>('SELECT per_soul_max, candle_ref_micro, edition FROM api_keys WHERE id = ?', res.keyId);
          assert.deepEqual({ ...row }, { per_soul_max: perSoulMax, candle_ref_micro: amountMicro, edition: null });
          assert.equal(count('quotas'), 0, 'no public-door quota and no starter edition counter');
          assert.equal(count('key_origins'), 0);

          const keys = count('api_keys');
          const again = await mintGiftKey({ db, hasher, idemKey, amountMicro: centsToMicro(GIFT_MIN_CENTS), perSoulMax, now: 2 });
          assert.deepEqual(again, { ok: false, reason: 'idem_used' });
          assert.equal(count('api_keys'), keys);
          assert.equal(promo(), pool - amountMicro);
        },
      ),
      { numRuns: 25 },
    );
  });

  it('a pool smaller than the gift mints nothing and reports what the pool holds', async () => {
    const { db, count, promo } = makeDb();
    // Spend the whole pool with gifts of US$50.
    let n = 0;
    while (promo() >= centsToMicro(GIFT_MAX_CENTS)) {
      const r = await mintGiftKey({ db, hasher, idemKey: `drain-${String(n++).padStart(4, '0')}`, amountMicro: centsToMicro(GIFT_MAX_CENTS), perSoulMax: 5, now: 1 });
      assert.equal(r.ok, true);
    }
    assert.equal(promo(), 0, 'US$500 is ten gifts of US$50');
    const keys = count('api_keys');
    assert.deepEqual(await mintGiftKey({ db, hasher, idemKey: 'short-pool-1', amountMicro: centsToMicro(GIFT_MIN_CENTS), perSoulMax: 5, now: 1 }), {
      ok: false,
      reason: 'pool_short',
      poolMicro: 0,
    });
    assert.equal(count('api_keys'), keys);
  });

  it('refuses arguments out of range before touching the database', async () => {
    const { db, count } = makeDb();
    const base = { db, hasher, idemKey: 'request-0001', amountMicro: centsToMicro(1000), perSoulMax: 10, now: 1 };
    for (const bad of [
      { amountMicro: centsToMicro(GIFT_MIN_CENTS) - 1 },
      { amountMicro: centsToMicro(GIFT_MAX_CENTS) + 1 },
      { amountMicro: 1.5 },
      { perSoulMax: GIFT_PER_SOUL_MIN - 1 },
      { perSoulMax: GIFT_PER_SOUL_MAX + 1 },
      { idemKey: 'short' },
      { idemKey: 'has:colon' },
    ]) {
      await assert.rejects(mintGiftKey({ ...base, ...bad }), RangeError, JSON.stringify(bad));
    }
    assert.equal(count('api_keys'), 0);
  });
});
