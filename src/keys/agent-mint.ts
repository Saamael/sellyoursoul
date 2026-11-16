// A free key an agent asks for itself: POST /api/keys/agent, no browser and no browser check.
//
// The same candle as the browser's free key (the same grant, from the same promo pool, with an edition
// number), behind limits that hold without a person in the loop:
//
//   one key per computer on a network      per 30-day window   (the computer's name, as the agent gives it)
//   AGENT_KEYS_PER_NETWORK per network     per 30-day window   (a home or a small office: a few computers)
//   AGENT_KEYS_PER_DAY for everyone        per UTC day         (the bound that holds against many networks)
//   the promo pool                         in all              (shared with the browser's free keys)
//
// A computer's name cannot be checked: an agent can send any name. It keeps an honest agent from taking a
// second key, and it is not what stops abuse. The network limit and the daily limit are.
//
// Nothing about the computer is stored in the clear. The name and the network go into the quota bucket names
// as HMAC(IP_SALT, ...) with the window number mixed in, so a hash means nothing after its window.
//
// All limits and the grant run in ONE batch: over any limit, or with an empty pool, the whole batch rolls back
// and no key row, balance or posting exists.

import { generateKey, newHandle } from './codec.ts';
import type { Db, Stmt } from './db.ts';
import { CANDLE_REF_DEFAULT_MICRO, candleRefStatement, editionStatements } from './edition.ts';
import { hashScoped, networkOf, type KeyHasher } from './hash.ts';
import type { GrantLedger } from './mint.ts';
import { originNet } from './origin.ts';
import { quotaBumpPeriod, utcDay } from './quota.ts';
import { apiKeyInsert } from './store.ts';

export const AGENT_WINDOW_MS = 30 * 86_400_000;
export const AGENT_KEYS_PER_NETWORK = 3;
export const AGENT_KEYS_PER_DAY_DEFAULT = 25;

/** A computer's name as an agent may send it: 2 to 64 letters, digits, spaces, dots, underscores or hyphens. */
export const DEVICE_NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,63}$/u;

/** The same computer written two ways ("My-Laptop", " my-laptop ") is one computer. */
export function normaliseDevice(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface AgentMintArgs {
  db: Db;
  hasher: KeyHasher;
  ledger: GrantLedger;
  ipSalt: string;
  ip: string;
  deviceName: string;
  now: Date;
  grantMicro: number;
  /** Keys for everyone per UTC day. 0 switches the door off. */
  maxPerDay: number;
  /** request.cf.asn, for the key_origins row. */
  asn?: number | null;
}

export type AgentMintResult =
  | { ok: true; keyId: string; apiKey: string; edition: number | null; freeBalanceId: string; paidBalanceId: string }
  // `error` is the row of the table in src/http/errors.ts.
  | { ok: false; reason: 'device_has_key' | 'network_full'; error: 'agent_key_taken' }
  | { ok: false; reason: 'day_full' | 'off'; error: 'agent_keys_paused' }
  | { ok: false; reason: 'pool_empty'; error: 'promo_empty' };

export async function mintAgentKey(a: AgentMintArgs): Promise<AgentMintResult> {
  if (!Number.isInteger(a.maxPerDay) || a.maxPerDay < 1) return { ok: false, reason: 'off', error: 'agent_keys_paused' };

  const nowMs = a.now.getTime();
  const window = `w${Math.floor(nowMs / AGENT_WINDOW_MS)}`;
  const network = networkOf(a.ip);
  const netBucket = `agentnet:${await hashScoped(a.ipSalt, `agent-net|${network}|${window}`)}`;
  const devBucket = `agentdev:${await hashScoped(a.ipSalt, `agent-dev|${network}|${normaliseDevice(a.deviceName)}|${window}`)}`;
  const dayBucket = 'agentday';

  const keyId = newHandle('key');
  const paidBalanceId = `buyer:${keyId}`;
  const freeBalanceId = `free:${keyId}`;
  const apiKey = generateKey('sak');
  const insertKey = await apiKeyInsert(a.db, a.hasher, { keyId, balanceId: paidBalanceId, kind: 'demo', canonicalKey: apiKey, now: nowMs });

  const statements: Stmt[] = [
    // The limits first: each is a CHECK (count <= max) that fails the batch when it is full.
    quotaBumpPeriod(a.db, devBucket, window, 1),
    quotaBumpPeriod(a.db, netBucket, window, AGENT_KEYS_PER_NETWORK),
    quotaBumpPeriod(a.db, dayBucket, utcDay(a.now), a.maxPerDay),
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'buyer', 0, ?)").bind(paidBalanceId, nowMs),
    a.db.prepare("INSERT INTO balances (id, kind, amount, created_at) VALUES (?, 'free', 0, ?)").bind(freeBalanceId, nowMs),
    insertKey,
    // Where the key came from, for the farming watch (src/keys/origin.ts). An agent sends no device mark.
    a.db
      .prepare("INSERT INTO key_origins (key_id, door, net, mark, asn, created_at) VALUES (?, 'agent', ?, NULL, ?, ?)")
      .bind(keyId, await originNet(a.ipSalt, a.ip), a.asn ?? null, nowMs),
    ...editionStatements(a.db, keyId),
    ...(a.grantMicro !== CANDLE_REF_DEFAULT_MICRO ? [candleRefStatement(a.db, keyId, a.grantMicro)] : []),
    // The grant goes to the free balance. Never to buyer:<keyId> (P44).
    ...a.ledger.grantStatements({ db: a.db, keyId, balanceId: freeBalanceId, amountMicro: a.grantMicro, now: nowMs }),
  ];

  try {
    await a.db.batch(statements);
  } catch {
    // The batch rolled back as a whole. Find which limit was full, narrowest first, then the pool.
    const count = async (bucket: string, period: string): Promise<number> =>
      (await a.db.prepare('SELECT count FROM quotas WHERE bucket = ? AND day = ?').bind(bucket, period).first<{ count: number }>())?.count ?? 0;
    if ((await count(devBucket, window)) >= 1) return { ok: false, reason: 'device_has_key', error: 'agent_key_taken' };
    if ((await count(netBucket, window)) >= AGENT_KEYS_PER_NETWORK) return { ok: false, reason: 'network_full', error: 'agent_key_taken' };
    if ((await count(dayBucket, utcDay(a.now))) >= a.maxPerDay) return { ok: false, reason: 'day_full', error: 'agent_keys_paused' };
    const pool = await a.db.prepare("SELECT amount FROM balances WHERE id = 'promo'").first<{ amount: number }>();
    if (!pool || pool.amount < a.grantMicro) return { ok: false, reason: 'pool_empty', error: 'promo_empty' };
    throw new Error('Agent mint failed for a reason that is none of its limits and not the promo pool.');
  }

  const row = await a.db.prepare('SELECT edition FROM api_keys WHERE id = ?').bind(keyId).first<{ edition: number | null }>();
  return { ok: true, keyId, apiKey, edition: row?.edition ?? null, freeBalanceId, paidBalanceId };
}
