// Reconciles x402 settlements that payAndAsk (src/payments/x402-answer.ts) or payTopup (src/api/topups.ts) left open.
// Runs from the scheduled handler every 10 minutes.
//
//   settling, older than 10 minutes: the Worker was cancelled between taking the lock and saving the facilitator's
//     result (a settle call times out after 30 s, so a live request never holds the lock this long). We keep no payer
//     address and no payment payload, so the chain cannot be asked. Conservative rule: the row is marked failed
//     ('stuck_settling') and an answer's capture is reversed, so no seller stays credited for money that may never
//     have landed. A top-up's credit is only granted after the row leaves 'settling', so a stuck top-up has nothing to
//     undo; its row is closed the same way so the payer can sign again. Each is logged with its nonce and id so the
//     founder can refund by hand if the payment did land.
//   pending answers, older than 15 minutes: with BASE_RPC_URL set, the receipt decides. Success with a USDC transfer
//     to the house wallet of at least the price: settled. A failed receipt, a receipt without that transfer, or no
//     receipt after 24 hours: the capture is reversed and the row marked failed. Anything else waits for a later run.
//     Without an RPC URL pending rows are left alone and counted in one log line per run.
//     Pending top-ups are not touched here: their credit follows credit_topups (confirmed by GET /api/topups/:id).
//   failed answers whose reversal did not commit (the row is claimed first, then the capture is reversed): retried.
//
// Every status change is conditional on the status read (`AND status = 'settling'`), so a settle result written at
// the same moment and this job cannot both win. reverseCapture is idempotent (posting id `x402void:capture:<id>`).

import { log } from '../log/redact.ts';
import { networkByCaip2 } from './chains.ts';
import { checkUsdcTransfer } from './onchain.ts';
import { reverseCapture } from './x402-answer.ts';

export const STUCK_SETTLING_MS = 10 * 60_000;
export const PENDING_CHECK_MS = 15 * 60_000;
export const PENDING_GIVE_UP_MS = 24 * 60 * 60_000;
/** Errors this job writes. A failed row with one of these and an answer still 'answered' gets its reversal retried. */
export const RECONCILE_ERRORS = ['stuck_settling', 'tx_failed', 'tx_no_transfer', 'tx_not_found'] as const;

export interface ReconcileDeps {
  db: D1Database;
  now: number;
  /** A Base JSON-RPC node and the house wallet payments go to. Null: pending rows are not checked. */
  rpc: { url: string; payTo: string } | null;
  fetchImpl?: typeof fetch;
  /** Rows per branch per run. RPC checks take a few calls each, so they get a smaller share. */
  limit?: number;
  rpcLimit?: number;
}

export interface ReconcileResult {
  stuck: number;
  stuckTopups: number;
  settled: number;
  failed: number;
  retried: number;
  waiting: number;
  unchecked: number;
}

interface Row {
  nonce: string;
  network: string;
  purpose: 'answer' | 'topup';
  ref_id: string;
  amount_micro: number;
  tx_hash: string | null;
  created_at: number;
}

async function failAnswer(db: D1Database, row: Row, from: 'settling' | 'pending', error: (typeof RECONCILE_ERRORS)[number], now: number): Promise<boolean> {
  const claimed = await db
    .prepare("UPDATE x402_settlements SET status = 'failed', error = ? WHERE nonce = ? AND status = ?")
    .bind(error, row.nonce, from)
    .run();
  if ((claimed.meta?.changes ?? 0) === 0) return false;
  const reversed = await reverseCapture(db, row.ref_id, now);
  log('x402.reconcile_failed', { error, from, purpose: row.purpose, nonce: row.nonce, ref_id: row.ref_id, amount_micro: row.amount_micro, reversed });
  return true;
}

export async function reconcileX402(deps: ReconcileDeps): Promise<ReconcileResult> {
  const { db, now } = deps;
  const limit = deps.limit ?? 50;
  const out: ReconcileResult = { stuck: 0, stuckTopups: 0, settled: 0, failed: 0, retried: 0, waiting: 0, unchecked: 0 };

  // 1. Stuck in 'settling'.
  const stuck = await db
    .prepare("SELECT nonce, network, purpose, ref_id, amount_micro, tx_hash, created_at FROM x402_settlements WHERE status = 'settling' AND created_at <= ? ORDER BY created_at LIMIT ?")
    .bind(now - STUCK_SETTLING_MS, limit)
    .all<Row>();
  for (const row of stuck.results ?? []) {
    if (row.purpose === 'answer') {
      if (await failAnswer(db, row, 'settling', 'stuck_settling', now)) out.stuck++;
      continue;
    }
    const closed = await db
      .prepare("UPDATE x402_settlements SET status = 'failed', error = 'stuck_settling' WHERE nonce = ? AND status = 'settling'")
      .bind(row.nonce)
      .run();
    if ((closed.meta?.changes ?? 0) === 0) continue;
    out.stuckTopups++;
    log('x402.reconcile_failed', { error: 'stuck_settling', from: 'settling', purpose: 'topup', nonce: row.nonce, ref_id: row.ref_id, amount_micro: row.amount_micro });
  }

  // 2. Pending answers: ask the chain, when there is a node to ask.
  const pendingSql = "FROM x402_settlements WHERE status = 'pending' AND purpose = 'answer' AND tx_hash IS NOT NULL AND created_at <= ?";
  if (!deps.rpc) {
    const n = await db.prepare(`SELECT COUNT(*) AS n ${pendingSql}`).bind(now - PENDING_CHECK_MS).first<{ n: number }>();
    out.unchecked = n?.n ?? 0;
    if (out.unchecked > 0) log('x402.reconcile_pending_unchecked', { count: out.unchecked, reason: 'no_rpc_url' });
  } else {
    const pending = await db
      .prepare(`SELECT nonce, network, purpose, ref_id, amount_micro, tx_hash, created_at ${pendingSql} ORDER BY created_at LIMIT ?`)
      .bind(now - PENDING_CHECK_MS, deps.rpcLimit ?? 20)
      .all<Row>();
    const unclear: Record<string, number> = {};
    for (const row of pending.results ?? []) {
      const network = networkByCaip2(row.network);
      if (!network || !row.tx_hash) {
        unclear.unknown_network = (unclear.unknown_network ?? 0) + 1;
        continue;
      }
      const c = await checkUsdcTransfer({ rpcUrl: deps.rpc.url, network, txHash: row.tx_hash, to: deps.rpc.payTo, fetchImpl: deps.fetchImpl });
      if (c.ok && c.amountMicro >= row.amount_micro) {
        const done = await db
          .prepare("UPDATE x402_settlements SET status = 'settled', settled_at = ? WHERE nonce = ? AND status = 'pending'")
          .bind(now, row.nonce)
          .run();
        if ((done.meta?.changes ?? 0) > 0) out.settled++;
        continue;
      }
      let error: (typeof RECONCILE_ERRORS)[number] | null = null;
      if (c.ok || c.reason === 'no_transfer') error = 'tx_no_transfer';
      else if (c.reason === 'failed') error = 'tx_failed';
      else if (c.reason === 'not_found' && now - row.created_at >= PENDING_GIVE_UP_MS) error = 'tx_not_found';
      if (error) {
        if (await failAnswer(db, row, 'pending', error, now)) out.failed++;
        continue;
      }
      // confirming, not found yet, or a node problem (rpc_error, wrong_chain): ask again next run.
      out.waiting++;
      const reason = c.ok ? 'unknown' : c.reason;
      unclear[reason] = (unclear[reason] ?? 0) + 1;
    }
    if (Object.keys(unclear).length > 0) log('x402.reconcile_pending_waiting', unclear);
  }

  // 3. Rows this job failed whose reversal did not commit.
  const placeholders = RECONCILE_ERRORS.map(() => '?').join(', ');
  const unreversed = await db
    .prepare(
      `SELECT s.ref_id AS ref_id FROM x402_settlements s JOIN answers a ON a.id = s.ref_id WHERE s.status = 'failed' AND s.purpose = 'answer' AND s.error IN (${placeholders}) AND a.status = 'answered' LIMIT ?`,
    )
    .bind(...RECONCILE_ERRORS, limit)
    .all<{ ref_id: string }>();
  for (const r of unreversed.results ?? []) {
    if (await reverseCapture(db, r.ref_id, now)) out.retried++;
  }

  return out;
}
