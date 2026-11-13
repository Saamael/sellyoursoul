// Key store: lookup by hash only. A key that fails the format or checksum
// answers `wrong_key` without reading D1.

import { parseKey } from './codec.ts';
import type { Db, Stmt } from './db.ts';
import { hashKey, type KeyHasher } from './hash.ts';

export type SoulKeyLookup = { found: true; soulId: string } | { found: false; reason: 'wrong_key' };
export type ApiKeyLookup =
  | { found: true; keyId: string; balanceId: string; kind: 'demo' | 'standard' }
  | { found: false; reason: 'wrong_key' };

const WRONG = { found: false, reason: 'wrong_key' } as const;

export async function lookupSoulKey(db: Db, hasher: KeyHasher, input: string): Promise<SoulKeyLookup> {
  const k = parseKey(input);
  if (!k.ok || k.prefix !== 'ssk') return WRONG;
  const hash = await hashKey(hasher, k.canonical);
  const row = await db
    .prepare('SELECT soul_id FROM soul_keys WHERE key_hash = ? AND hash_version = ?')
    .bind(hash, hasher.version)
    .first<{ soul_id: string }>();
  return row ? { found: true, soulId: row.soul_id } : WRONG;
}

export async function lookupApiKey(db: Db, hasher: KeyHasher, input: string): Promise<ApiKeyLookup> {
  const k = parseKey(input);
  if (!k.ok || k.prefix !== 'sak') return WRONG;
  const hash = await hashKey(hasher, k.canonical);
  const row = await db
    .prepare('SELECT id, balance_id, kind FROM api_keys WHERE key_hash = ? AND hash_version = ? AND revoked_at IS NULL')
    .bind(hash, hasher.version)
    .first<{ id: string; balance_id: string; kind: 'demo' | 'standard' }>();
  return row ? { found: true, keyId: row.id, balanceId: row.balance_id, kind: row.kind } : WRONG;
}

/** Statement for the upload batch (task 1.11). Stores the hash, never the key. */
export async function soulKeyInsert(db: Db, hasher: KeyHasher, soulId: string, canonicalKey: string, now: number): Promise<Stmt> {
  const hash = await hashKey(hasher, canonicalKey);
  return db
    .prepare('INSERT INTO soul_keys (soul_id, key_hash, hash_version, created_at) VALUES (?, ?, ?, ?)')
    .bind(soulId, hash, hasher.version, now);
}

/** Statement for the mint batch. Stores the hash, never the key. */
export async function apiKeyInsert(
  db: Db,
  hasher: KeyHasher,
  row: { keyId: string; balanceId: string; kind: 'demo' | 'standard'; canonicalKey: string; now: number },
): Promise<Stmt> {
  const hash = await hashKey(hasher, row.canonicalKey);
  return db
    .prepare('INSERT INTO api_keys (id, key_hash, hash_version, balance_id, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(row.keyId, hash, hasher.version, row.balanceId, row.kind, row.now);
}
