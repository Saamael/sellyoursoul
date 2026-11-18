// Seller earnings and the monthly payout report (PAYMENTS.md, flow D).
//
// A seller's ledger balance (`seller:<soul>`) is what they earned minus what was paid out. Money earned in the last
// PAYOUT_HOLD_DAYS (default 30) is held, so a refund or a chargeback can still be met before anything leaves.
//   available = max(0, balance - earned in the hold window)
// A payout is possible when the available amount reaches the minimum and nothing blocks it: a tax form on file, a
// payout address that has passed its 7-day wait, not a demo or test soul, no hold from the founder or the farming
// watch (`under_review`), and the sanctions screen (run by the script).
// A soul paid to a bank through Stripe Connect has no address: its Stripe account stands in for it, must be ready
// (`stripe_not_ready` otherwise), and passes the same 7-day wait. Stripe holds that seller's identity and US tax
// number, so no separate tax form is asked for.

import type { Db } from '../keys/db.ts';

export const DAY_MS = 86_400_000;
/** A new or changed payout address waits this long before money can go to it (account-takeover guard). */
export const ADDRESS_WAIT_MS = 7 * DAY_MS;
/** One buyer making more than this share of a soul's paid answers in the window is flagged for a look. */
export const SELF_DEALING_SHARE = 0.5;
export const SELF_DEALING_MIN_ANSWERS = 20;

export type Blocker = 'payouts_off' | 'below_minimum' | 'no_payout_address' | 'address_waiting' | 'no_tax_form' | 'demo_or_test_soul' | 'nothing_available' | 'under_review' | 'stripe_not_ready';

export interface EarningsFacts {
  balanceMicro: number;
  heldMicro: number;
  minMicro: number;
  payoutsEnabled: boolean;
  hasAddress: boolean;
  addressActive: boolean;
  taxFormOk: boolean;
  demoOrTest: boolean;
  /** The founder, or the farming watch, put this soul's payouts on hold (souls.payout_hold_at). */
  onHold?: boolean;
  /** The soul is paid to a bank through Stripe Connect. `hasAddress` then means "has a Stripe account". */
  stripe?: { ready: boolean } | null;
}

export interface Payable {
  availableMicro: number;
  payableMicro: number;
  blockers: Blocker[];
}

/** The payout rule, as one pure function. */
export function payable(f: EarningsFacts): Payable {
  const available = Math.max(0, f.balanceMicro - Math.max(0, f.heldMicro));
  const blockers: Blocker[] = [];
  if (!f.payoutsEnabled) blockers.push('payouts_off');
  if (f.demoOrTest) blockers.push('demo_or_test_soul');
  if (available === 0) blockers.push('nothing_available');
  else if (available < f.minMicro) blockers.push('below_minimum');
  if (!f.hasAddress) blockers.push('no_payout_address');
  else if (!f.addressActive) blockers.push('address_waiting');
  if (f.stripe) {
    if (f.hasAddress && !f.stripe.ready) blockers.push('stripe_not_ready');
  } else if (!f.taxFormOk) blockers.push('no_tax_form');
  if (f.onHold) blockers.push('under_review');
  return { availableMicro: available, payableMicro: blockers.length === 0 ? available : 0, blockers };
}

/** "2026-11" for a time in ms (UTC). */
export function periodOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 7);
}

export interface SoulEarnings extends Payable {
  soul_id: string;
  name: string | null;
  slug: string;
  balance_micro: number;
  held_micro: number;
  lifetime_micro: number;
  paid_out_micro: number;
  paid_answers: number;
  /** Answers paid from a buyer's free credit. They earn the owner nothing; the owner still sees that they happened. */
  free_answers: number;
  payout_address: string | null;
  address_active_from: number | null;
  /** 'usdc_base', 'stripe_connect', or null when the seller has chosen nothing yet. */
  payout_method: string | null;
  /** For a bank payout: the Stripe account, and whether Stripe says it can be paid. Founder-only. */
  stripe_account: string | null;
  stripe_ready: boolean;
  tax_form: string | null;
  top_buyer_share: number;
  flags: string[];
}

interface Row {
  soul_id: string;
  name: string | null;
  slug: string;
  is_demo: number;
  is_test: number;
  balance: number | null;
  held: number | null;
  lifetime: number | null;
  paid_out: number | null;
  paid_answers: number | null;
  free_answers: number | null;
  address: string | null;
  active_from: number | null;
  tax_form: string | null;
  tax_status: string | null;
  payout_hold_at: number | null;
  method: string | null;
  stripe_account: string | null;
  stripe_ready: number | null;
}

const EARNED = "a.soul_id = s.id AND a.status = 'answered' AND a.funding IN ('paid','x402') AND COALESCE(a.seller_micro, 0) > 0";

const SELECT = `
SELECT s.id AS soul_id, s.name, s.slug, s.is_demo, s.is_test,
  (SELECT amount FROM balances WHERE id = s.seller_balance_id) AS balance,
  (SELECT COALESCE(SUM(a.seller_micro), 0) FROM answers a WHERE ${EARNED} AND COALESCE(a.settled_at, a.created_at) >= ?1) AS held,
  (SELECT COALESCE(SUM(a.seller_micro), 0) FROM answers a WHERE ${EARNED}) AS lifetime,
  (SELECT COALESCE(SUM(p.amount_micro), 0) FROM payouts p WHERE p.soul_id = s.id AND p.status = 'sent') AS paid_out,
  (SELECT COUNT(*) FROM answers a WHERE ${EARNED}) AS paid_answers,
  s.free_tastes_count AS free_answers,
  pm.address, pm.active_from, tp.form AS tax_form, tp.status AS tax_status, s.payout_hold_at,
  pm.kind AS method, sa.account_id AS stripe_account, sa.ready AS stripe_ready
FROM souls s
LEFT JOIN payout_methods pm ON pm.soul_id = s.id
LEFT JOIN tax_profiles tp ON tp.soul_id = s.id
LEFT JOIN stripe_accounts sa ON sa.soul_id = s.id AND pm.kind = 'stripe_connect'`;

async function topBuyerShare(db: Db, soulId: string, since: number): Promise<{ share: number; answers: number }> {
  const r = await db
    .prepare(
      `SELECT MAX(n) AS top, SUM(n) AS total FROM (SELECT COUNT(*) AS n FROM answers a
       WHERE a.soul_id = ?1 AND a.status = 'answered' AND a.funding IN ('paid','x402') AND a.created_at >= ?2 GROUP BY a.api_key_id)`,
    )
    .bind(soulId, since)
    .first<{ top: number | null; total: number | null }>();
  const total = r?.total ?? 0;
  return { share: total > 0 ? (r?.top ?? 0) / total : 0, answers: total };
}

function shape(row: Row, now: number, cfg: { holdDays: number; minMicro: number; enabled: boolean }, share: { share: number; answers: number }): SoulEarnings {
  const p = payable({
    balanceMicro: row.balance ?? 0,
    heldMicro: row.held ?? 0,
    minMicro: cfg.minMicro,
    payoutsEnabled: cfg.enabled,
    hasAddress: row.method === 'stripe_connect' ? row.stripe_account !== null : row.address !== null,
    addressActive: row.active_from !== null && row.active_from <= now,
    stripe: row.method === 'stripe_connect' ? { ready: row.stripe_ready === 1 } : null,
    taxFormOk: row.tax_form !== null && row.tax_status === 'received',
    demoOrTest: row.is_demo === 1 || row.is_test === 1,
    onHold: row.payout_hold_at !== null && row.payout_hold_at !== undefined,
  });
  const flags: string[] = [];
  if (share.answers >= SELF_DEALING_MIN_ANSWERS && share.share > SELF_DEALING_SHARE) flags.push('one_buyer_majority');
  if ((row.balance ?? 0) + (row.paid_out ?? 0) !== (row.lifetime ?? 0)) flags.push('ledger_mismatch_check');
  return {
    soul_id: row.soul_id,
    name: row.name,
    slug: row.slug,
    balance_micro: row.balance ?? 0,
    held_micro: Math.min(row.held ?? 0, row.balance ?? 0),
    lifetime_micro: row.lifetime ?? 0,
    paid_out_micro: row.paid_out ?? 0,
    paid_answers: row.paid_answers ?? 0,
    free_answers: row.free_answers ?? 0,
    payout_address: row.address,
    address_active_from: row.active_from,
    payout_method: row.method,
    stripe_account: row.method === 'stripe_connect' ? row.stripe_account : null,
    stripe_ready: row.method === 'stripe_connect' && row.stripe_ready === 1,
    tax_form: row.tax_status === 'received' ? row.tax_form : null,
    top_buyer_share: Math.round(share.share * 100) / 100,
    flags,
    ...p,
  };
}

export async function soulEarnings(db: Db, soulId: string, now: number, cfg: { holdDays: number; minMicro: number; enabled: boolean }): Promise<SoulEarnings | null> {
  const since = now - cfg.holdDays * DAY_MS;
  const row = await db.prepare(`${SELECT} WHERE s.id = ?2`).bind(since, soulId).first<Row>();
  if (!row) return null;
  return shape(row, now, cfg, await topBuyerShare(db, soulId, since));
}

/** Every soul with a balance, for the founder's monthly payout run. */
export async function payoutReport(db: D1Database, now: number, cfg: { holdDays: number; minMicro: number; enabled: boolean }): Promise<SoulEarnings[]> {
  const since = now - cfg.holdDays * DAY_MS;
  const { results } = await db.prepare(`${SELECT} WHERE (SELECT amount FROM balances WHERE id = s.seller_balance_id) > 0 ORDER BY s.id`).bind(since).all<Row>();
  const out: SoulEarnings[] = [];
  for (const row of results) out.push(shape(row, now, cfg, await topBuyerShare(db as unknown as Db, row.soul_id, since)));
  return out;
}

const CSV_COLS: (keyof SoulEarnings)[] = [
  'soul_id', 'slug', 'name', 'balance_micro', 'held_micro', 'availableMicro', 'payableMicro', 'payout_method', 'payout_address', 'stripe_account', 'tax_form', 'top_buyer_share', 'paid_answers', 'blockers', 'flags',
];

function csvCell(v: unknown): string {
  let s = Array.isArray(v) ? v.join(' ') : v === null || v === undefined ? '' : String(v);
  // A cell that a spreadsheet would run as a formula is quoted with a leading apostrophe.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function reportCsv(rows: SoulEarnings[]): string {
  return [CSV_COLS.join(','), ...rows.map((r) => CSV_COLS.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n';
}
