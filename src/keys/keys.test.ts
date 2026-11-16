// Properties P11 (quotas hold), P12 (key codec), P13 (a key is never echoed).
// Keys are generated at runtime. No key-shaped literal appears in this file.
// Generators use a small seeded PRNG until fast-check arrives with task 1.1.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { ALPHABET, crc32, decodeBase32, encodeBase32, formatKey, generateKey, KEY_BYTES, keyRegex, normaliseKeyText, parseKey } from './codec.ts';
import type { Db, Stmt } from './db.ts';
import { hashIp, hashKey, hasherFromEnv, networkOf, type KeyHasher } from './hash.ts';
import { mintDemoKey, type GrantLedger } from './mint.ts';
import { takeQuota } from './quota.ts';
import { apiKeyInsert, lookupApiKey, lookupSoulKey, soulKeyInsert } from './store.ts';
import { verifyTurnstile } from './turnstile.ts';

// ---- seeded generator (mulberry32) -------------------------------------
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randBytes(r: () => number, n: number): Uint8Array {
  return Uint8Array.from({ length: n }, () => Math.floor(r() * 256));
}

// ---- D1-shaped adapter over node:sqlite ---------------------------------
function makeDb() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`
    CREATE TABLE balances (id TEXT PRIMARY KEY, kind TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL, CHECK (kind = 'external' OR amount >= 0));
    CREATE TABLE postings (id TEXT PRIMARY KEY, kind TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE soul_keys (soul_id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, hash_version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
    CREATE TABLE api_keys (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, hash_version INTEGER NOT NULL DEFAULT 1,
      balance_id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL CHECK (kind IN ('demo','standard')),
      created_at INTEGER NOT NULL, last_used_at INTEGER, revoked_at INTEGER, edition INTEGER UNIQUE CHECK (edition BETWEEN 1 AND 500),
      candle_ref_micro INTEGER NOT NULL DEFAULT 1000000);
    CREATE TABLE quotas (bucket TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL, max INTEGER NOT NULL,
      CHECK (count <= max), PRIMARY KEY (bucket, day));
    CREATE TABLE key_origins (key_id TEXT PRIMARY KEY REFERENCES api_keys(id), door TEXT NOT NULL CHECK (door IN ('browser','agent')),
      net TEXT NOT NULL, mark TEXT, asn INTEGER, created_at INTEGER NOT NULL);
  `);
  const reads: string[] = [];
  // D1 runs a batch as one transaction with no interleaving, so batch() here runs synchronously.
  type SyncStmt = Stmt & { sync(): unknown };
  const syncRun = (s: Stmt) => (s as SyncStmt).sync();
  const mk = (text: string, values: unknown[] = []): SyncStmt => ({
    sync: () => sql.prepare(text).run(...(values as never[])),
    bind: (...v: unknown[]) => mk(text, v),
    first: async <T>() => {
      reads.push(text);
      return (sql.prepare(text).get(...(values as never[])) as T | undefined) ?? null;
    },
    run: async () => {
      const r = sql.prepare(text).run(...(values as never[]));
      return { meta: { changes: Number(r.changes) } };
    },
  });
  const db: Db = {
    prepare: (text: string) => mk(text),
    batch: async (stmts: Stmt[]) => {
      sql.exec('BEGIN');
      try {
        const out = stmts.map(syncRun);
        sql.exec('COMMIT');
        return out;
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
  };
  const dump = (): string =>
    ['balances', 'postings', 'soul_keys', 'api_keys', 'quotas'].map((t) => JSON.stringify(sql.prepare(`SELECT * FROM ${t}`).all())).join('\n');
  const one = <T>(q: string, ...v: unknown[]) => sql.prepare(q).get(...(v as never[])) as T;
  return { db, sql, reads, dump, one };
}

// Stub for the ledger interface from task 1.9: moves promo -> buyer in one posting.
const stubLedger: GrantLedger = {
  grantStatements({ db, keyId, balanceId, amountMicro, now }) {
    return [
      db.prepare("INSERT INTO postings (id, kind, created_at) VALUES (?, 'grant', ?)").bind(`grant:${keyId}`, now),
      db.prepare("UPDATE balances SET amount = amount - ? WHERE id = 'promo'").bind(amountMicro),
      db.prepare('UPDATE balances SET amount = amount + ? WHERE id = ?').bind(amountMicro, balanceId),
    ];
  },
};

const hasher: KeyHasher = { pepper: 'test-pepper-' + crypto.randomUUID(), version: 1 };

// ---- helpers for P13 -----------------------------------------------------
const b64 = (s: string) => Buffer.from(s).toString('base64');
const hex = (s: string) => Buffer.from(s).toString('hex');

/** Returns what leaked (any 8-char piece of the random part, or an encoded form), or null. */
function echoes(output: string, key: string): string | null {
  const body = key.slice(4, 36);
  for (let i = 0; i + 8 <= body.length; i++) {
    if (output.includes(body.slice(i, i + 8))) return `8-char piece at ${i}`;
  }
  const lower = output.toLowerCase();
  const forms: Array<[string, string]> = [
    ['key', key],
    ['url-encoded', encodeURIComponent(key)],
    ['base64', b64(key)],
    ['base64 of random part', b64(body)],
    ['hex', hex(key)],
    ['hex of random part', hex(body)],
  ];
  for (const [name, form] of forms) if (lower.includes(form.toLowerCase())) return name;
  return null;
}

describe('P12 key codec', () => {
  it('parse(format(bytes)) = bytes, and every key matches the shared regex', () => {
    const r = rng(12);
    for (let i = 0; i < 500; i++) {
      const bytes = randBytes(r, KEY_BYTES);
      for (const prefix of ['ssk', 'sak'] as const) {
        const key = formatKey(prefix, bytes);
        assert.equal(key.length, 42);
        assert.ok(new RegExp(`^${keyRegex().source}$`).test(key), 'shared regex');
        const p = parseKey(key);
        assert.ok(p.ok);
        assert.equal(p.prefix, prefix);
        assert.deepEqual([...p.bytes], [...bytes]);
        assert.equal(p.canonical, key);
      }
    }
  });

  it('the shared regex finds keys inside surrounding text', () => {
    for (let i = 0; i < 50; i++) {
      const key = generateKey(i % 2 ? 'sak' : 'ssk');
      assert.equal(`before ${key.toUpperCase()}, after`.match(keyRegex())?.length, 1);
      assert.equal(`before ${key}, after`.match(keyRegex())?.length, 1);
    }
  });

  it('any single-character change in the random part or checksum fails', () => {
    // The checksum is affine in the input, so which changes slip through does not
    // depend on the key. Cover all 38 positions x 31 replacements on many keys.
    const r = rng(1212);
    for (let n = 0; n < 20; n++) {
      const key = formatKey(n % 2 ? 'sak' : 'ssk', randBytes(r, KEY_BYTES));
      for (let pos = 4; pos < key.length; pos++) {
        for (const ch of ALPHABET) {
          if (ch === key[pos]) continue;
          const bad = key.slice(0, pos) + ch + key.slice(pos + 1);
          assert.equal(parseKey(bad).ok, false, `change at ${pos} was accepted`);
        }
      }
    }
  });

  it('a changed prefix, a short key and junk are all refused', () => {
    const key = generateKey('ssk');
    assert.equal(parseKey('sak' + key.slice(3)).ok, false);
    assert.equal(parseKey(key.slice(0, -1)).ok, false);
    assert.equal(parseKey(key + 'A').ok, false);
    assert.equal(parseKey('').ok, false);
    assert.equal(parseKey('x'.repeat(5000)).ok, false);
  });

  it('accepts lower case, spaces and hyphens and gives the canonical form', () => {
    const key = generateKey('sak');
    const messy = key.toLowerCase().replace(/(.{6})/g, '$1 - ');
    const p = parseKey(messy);
    assert.ok(p.ok);
    assert.equal(p.canonical, key);
    assert.equal(normaliseKeyText(messy), key);
  });

  it('base32 round trips and crc32 matches the known check value', () => {
    const r = rng(5);
    for (let i = 0; i < 100; i++) {
      const b = randBytes(r, KEY_BYTES);
      assert.deepEqual([...decodeBase32(encodeBase32(b))!], [...b]);
    }
    assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
    assert.equal(decodeBase32('I'), null);
  });
});

describe('store and hash', () => {
  it('finds a stored soul key by hash, and the table holds no key', async () => {
    const t = makeDb();
    const key = generateKey('ssk');
    const p = parseKey(key);
    assert.ok(p.ok);
    await (await soulKeyInsert(t.db, hasher, 'soul_AAAAAAAAAA', p.canonical, 1)).run();
    assert.deepEqual(await lookupSoulKey(t.db, hasher, key), { found: true, soulId: 'soul_AAAAAAAAAA' });
    assert.equal(echoes(t.dump(), key), null);
    assert.equal((await lookupSoulKey(t.db, { ...hasher, pepper: hasher.pepper + 'x' }, key)).found, false);
    assert.equal((await lookupSoulKey(t.db, { ...hasher, version: 2 }, key)).found, false);
    assert.equal((await lookupApiKey(t.db, hasher, key)).found, false, 'a soul key is not an API key');
  });

  it('a bad format or checksum answers wrong_key without reading D1', async () => {
    const t = makeDb();
    const key = generateKey('ssk');
    const bad = key.slice(0, 10) + (key[10] === 'A' ? 'B' : 'A') + key.slice(11);
    for (const input of [bad, 'nonsense', '', key.slice(0, 20), 'sak_' + key.slice(4)]) {
      assert.deepEqual(await lookupSoulKey(t.db, hasher, input), { found: false, reason: 'wrong_key' });
      assert.deepEqual(await lookupApiKey(t.db, hasher, input), { found: false, reason: 'wrong_key' });
    }
    assert.equal(t.reads.length, 0);
    await lookupSoulKey(t.db, hasher, key);
    assert.equal(t.reads.length, 1, 'a well-formed key reads exactly once');
  });

  it('a revoked API key answers wrong_key', async () => {
    const t = makeDb();
    const key = generateKey('sak');
    const p = parseKey(key);
    assert.ok(p.ok);
    await (await apiKeyInsert(t.db, hasher, { keyId: 'key_AAAAAAAAAA', balanceId: 'buyer:key_AAAAAAAAAA', kind: 'demo', canonicalKey: p.canonical, now: 1 })).run();
    assert.equal((await lookupApiKey(t.db, hasher, key)).found, true);
    t.sql.exec('UPDATE api_keys SET revoked_at = 5');
    assert.equal((await lookupApiKey(t.db, hasher, key)).found, false);
  });

  it('hashes are stable, versioned and peppered; the IP hash changes by day', async () => {
    const key = generateKey('sak');
    assert.equal(await hashKey(hasher, key), await hashKey(hasher, key));
    assert.notEqual(await hashKey(hasher, key), await hashKey({ ...hasher, version: 2 }, key));
    assert.notEqual(await hashKey(hasher, key), await hashKey({ ...hasher, pepper: 'other-pepper-value' }, key));
    const same = await hashIp('salt', '203.0.113.9', new Date('2026-11-13T10:00:00Z'));
    assert.equal(same, await hashIp('salt', '203.0.113.9', new Date('2026-11-13T23:00:00Z')));
    assert.notEqual(same, await hashIp('salt', '203.0.113.9', new Date('2026-11-14T10:00:00Z')));
    assert.ok(!same.includes('203.0.113.9'));
  });

  it('limits count per network: an IPv6 address stands for its /64, an IPv4 address for itself', async () => {
    assert.equal(networkOf('203.0.113.9'), '203.0.113.9');
    assert.equal(networkOf('::ffff:203.0.113.9'), '203.0.113.9');
    assert.equal(networkOf('0:0:0:0:0:ffff:203.0.113.9'), '203.0.113.9');
    assert.equal(networkOf('2001:db8:12:3400:aaaa:bbbb:cccc:dddd'), '2001:db8:12:3400::/64');
    assert.equal(networkOf('2001:0DB8:0012:3400::1'), '2001:db8:12:3400::/64');
    assert.equal(networkOf('[2001:db8:12:3400::1]'), '2001:db8:12:3400::/64');
    assert.equal(networkOf('2001:db8::1'), '2001:db8:0:0::/64');
    assert.equal(networkOf('::1'), '0:0:0:0::/64');
    assert.equal(networkOf('fe80::1%eth0'), 'fe80:0:0:0::/64');
    for (const odd of ['local', '', 'not an ip', '1:2:3', '1::2::3', '2001:db8:zz::1', '1:2:3:4:5:6:7:8:9']) assert.equal(networkOf(odd), odd.trim().toLowerCase());

    const day = new Date('2026-11-13T10:00:00Z');
    const a = await hashIp('salt', '2001:db8:12:3400::1', day);
    assert.equal(a, await hashIp('salt', '2001:db8:12:3400:ffff:ffff:ffff:ffff', day), 'two addresses in one /64 share a slot');
    assert.notEqual(a, await hashIp('salt', '2001:db8:12:3401::1', day), 'the next /64 is another network');
    assert.notEqual(await hashIp('salt', '203.0.113.9', day), await hashIp('salt', '203.0.113.10', day));
  });

  it('hasherFromEnv checks the pepper and the version', () => {
    assert.throws(() => hasherFromEnv({}));
    assert.throws(() => hasherFromEnv({ KEY_PEPPER: 'short' }));
    assert.equal(hasherFromEnv({ KEY_PEPPER: 'x'.repeat(32) }).version, 1);
    assert.equal(hasherFromEnv({ KEY_PEPPER: 'x'.repeat(32), KEY_HASH_VERSION: '2' }).version, 2);
  });
});

describe('P11 quotas hold', () => {
  const GRANT = 250_000; // micro-USD
  const salt = 'salt-' + crypto.randomUUID();
  const now = new Date('2026-11-13T12:00:00Z');

  function seeded(poolAnswers: number) {
    const t = makeDb();
    t.sql.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES ('promo', 'promo', ?, 0)").run(GRANT * poolAnswers);
    return t;
  }
  const mint = (t: ReturnType<typeof makeDb>, ip: string, at = now, max = 3) =>
    mintDemoKey({ db: t.db, hasher, ledger: stubLedger, ipSalt: salt, ip, now: at, maxPerDay: max, grantMicro: GRANT });
  const count = (t: ReturnType<typeof makeDb>, table: string) => t.one<{ c: number }>(`SELECT count(*) c FROM ${table}`).c;

  it('N concurrent mints from one IP create at most max keys', async () => {
    for (const n of [1, 3, 4, 10, 40]) {
      const t = seeded(100);
      const results = await Promise.all(Array.from({ length: n }, () => mint(t, '198.51.100.7')));
      const ok = results.filter((r) => r.ok).length;
      assert.equal(ok, Math.min(n, 3));
      assert.equal(count(t, 'api_keys'), ok);
      assert.equal(count(t, 'postings'), ok);
      assert.equal(t.one<{ c: number }>("SELECT count(*) c FROM balances WHERE kind = 'buyer'").c, ok);
      for (const r of results) if (!r.ok) assert.equal(r.reason, 'limit_reached');
    }
  });

  it('promo spending never exceeds the pool, over many IPs', async () => {
    const r = rng(11);
    for (const pool of [0, 1, 5, 7]) {
      const t = seeded(pool);
      const ips = Array.from({ length: 12 }, (_, i) => `192.0.2.${i}`);
      const jobs = Array.from({ length: 60 }, () => mint(t, ips[Math.floor(r() * ips.length)]!));
      const ok = (await Promise.all(jobs)).filter((x) => x.ok).length;
      const promo = t.one<{ amount: number }>("SELECT amount FROM balances WHERE id = 'promo'").amount;
      assert.ok(promo >= 0);
      assert.equal(ok, pool, 'with 12 IPs x 3 a day the pool is the limit');
      assert.equal(promo, (pool - ok) * GRANT);
      const free = t.one<{ s: number | null }>("SELECT sum(amount) s FROM balances WHERE kind = 'free'").s ?? 0;
      const paid = t.one<{ s: number | null }>("SELECT sum(amount) s FROM balances WHERE kind = 'buyer'").s ?? 0;
      assert.equal(free, ok * GRANT);
      assert.equal(paid, 0, 'free credit never lands in a paid balance');
      assert.equal(count(t, 'api_keys'), ok);
    }
  });

  it('a failed mint leaves nothing behind, and the quota resets the next day', async () => {
    const t = seeded(0);
    const empty = await mint(t, '203.0.113.1');
    assert.ok(!empty.ok && empty.reason === 'pool_empty' && empty.error === 'promo_empty');
    assert.equal(count(t, 'quotas'), 0);
    assert.equal(count(t, 'api_keys'), 0);

    const u = seeded(10);
    for (let i = 0; i < 3; i++) assert.ok((await mint(u, '203.0.113.2')).ok);
    const full = await mint(u, '203.0.113.2');
    assert.ok(!full.ok && full.reason === 'limit_reached' && full.error === 'quota_full');
    assert.ok((await mint(u, '203.0.113.2', new Date('2026-11-14T00:00:01Z'))).ok);
  });

  it('the default is 1 free key per IP hash per day, and the error codes are rows of the error table', async () => {
    const { ERRORS } = await import('../http/errors.ts');
    const t = seeded(10);
    const args = { db: t.db, hasher, ledger: stubLedger, ipSalt: salt, ip: '203.0.113.50', now, grantMicro: GRANT };
    const results = await Promise.all(Array.from({ length: 5 }, () => mintDemoKey(args)));
    assert.equal(results.filter((x) => x.ok).length, 1);
    for (const x of results) if (!x.ok) assert.ok(x.error in ERRORS);
    assert.ok('quota_full' in ERRORS && 'promo_empty' in ERRORS);
  });

  it('starter editions run 1 to 500 once each, in order of minting; later keys have none', async () => {
    const t = seeded(1000);
    const editions: number[] = [];
    let after: unknown = null;
    for (let i = 0; i < 510; i++) {
      const res = await mintDemoKey({
        db: t.db, hasher, ledger: stubLedger, ipSalt: salt, ip: `10.${i >> 8}.${i & 255}.1`, now, grantMicro: GRANT, edition: true,
      });
      assert.ok(res.ok);
      if (res.edition !== null) editions.push(res.edition);
      else after = res.edition;
    }
    assert.deepEqual(editions, Array.from({ length: 500 }, (_, i) => i + 1));
    assert.equal(after, null);
    assert.equal(t.one<{ c: number }>('SELECT count(*) c FROM api_keys WHERE edition IS NULL').c, 10);
    assert.equal(count(t, 'api_keys'), 510);
  });

  it('a rolled-back mint does not use up an edition', async () => {
    const t = seeded(1);
    const args = { db: t.db, hasher, ledger: stubLedger, ipSalt: salt, now, grantMicro: GRANT, edition: true };
    assert.equal((await mintDemoKey({ ...args, ip: '203.0.113.60' })).ok, true);
    const dry = await mintDemoKey({ ...args, ip: '203.0.113.61' });
    assert.ok(!dry.ok && dry.reason === 'pool_empty');
    assert.equal(t.one<{ count: number }>("SELECT count FROM quotas WHERE bucket = 'edition:starter'").count, 1);
  });

  it('takeQuota stops at max under concurrency', async () => {
    const t = makeDb();
    const got = await Promise.all(Array.from({ length: 25 }, () => takeQuota(t.db, 'upload:x', now, 3)));
    assert.equal(got.filter(Boolean).length, 3);
  });
});

describe('P13 a key is never echoed', () => {
  const captured: string[] = [];
  const saved: Record<string, (...a: unknown[]) => void> = {};
  const methods = ['log', 'info', 'warn', 'error', 'debug'] as const;
  beforeEach(() => {
    captured.length = 0;
    for (const m of methods) {
      saved[m] = console[m];
      console[m] = (...a: unknown[]) => void captured.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
    }
  });
  afterEach(() => {
    for (const m of methods) console[m] = saved[m]!;
  });

  it('nothing but the minting reply holds a minted key', async () => {
    const t = makeDb();
    t.sql.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES ('promo', 'promo', 100000000, 0)").run();
    const salt = 'salt-' + crypto.randomUUID();
    for (let i = 0; i < 25; i++) {
      const res = await mintDemoKey({ db: t.db, hasher, ledger: stubLedger, ipSalt: salt, ip: `192.0.2.${i}`, now: new Date(), grantMicro: 1000 });
      assert.ok(res.ok);
      const { apiKey, ...rest } = res; // only the reply that creates the key holds it
      const lookup = await lookupApiKey(t.db, hasher, apiKey);
      assert.ok(lookup.found);
      for (const output of [JSON.stringify(rest), JSON.stringify(lookup), t.dump(), captured.join('\n')]) {
        assert.equal(echoes(output, apiKey), null);
      }
    }
  });

  it('lookups and refusals never repeat the input, valid or not', async () => {
    const t = makeDb();
    const r = rng(13);
    const real = generateKey('ssk');
    const p = parseKey(real);
    assert.ok(p.ok);
    await (await soulKeyInsert(t.db, hasher, 'soul_AAAAAAAAAA', p.canonical, 1)).run();
    for (let i = 0; i < 100; i++) {
      const k = formatKey(i % 2 ? 'sak' : 'ssk', randBytes(r, KEY_BYTES));
      const flipped = k.slice(0, -1) + (k.endsWith('A') ? 'B' : 'A');
      for (const input of [k, flipped, k.toLowerCase(), `Bearer ${k}`]) {
        const out = [
          JSON.stringify(await lookupSoulKey(t.db, hasher, input)),
          JSON.stringify(await lookupApiKey(t.db, hasher, input)),
          JSON.stringify(parseKey(input.replace(/^Bearer /, '')).ok ? 'ok' : parseKey(input)),
        ].join('\n');
        assert.equal(echoes(out, k), null);
        assert.equal(echoes(out, flipped), null);
      }
    }
    // Errors thrown by this module name the problem, not the input.
    const key = generateKey('ssk');
    assert.throws(() => formatKey('ssk', new Uint8Array(3)), (e: Error) => echoes(e.message, key) === null);
    assert.equal(captured.length, 0, 'src/keys never writes to the console');
  });

  it('the stored hash does not hold the key or its forms', async () => {
    const key = generateKey('sak');
    assert.equal(echoes(await hashKey(hasher, key), key), null);
  });
});

describe('Turnstile verify', () => {
  const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  it('accepts only an explicit success', async () => {
    assert.equal(await verifyTurnstile('s', 't', '192.0.2.1', reply({ success: true })), true);
    assert.equal(await verifyTurnstile('s', 't', undefined, reply({ success: false })), false);
    assert.equal(await verifyTurnstile('s', 't', undefined, reply({}, 500)), false);
    assert.equal(await verifyTurnstile('s', '', undefined, reply({ success: true })), false);
    const down = (async () => {
      throw new Error('down');
    }) as unknown as typeof fetch;
    assert.equal(await verifyTurnstile('s', 't', undefined, down), false);
  });
});
