// Reads one USDC transfer from a Base JSON-RPC node, with no SDK (PAYMENTS.md, "Checking a transfer onchain").
//
// A transfer counts only when all of these hold:
//   - the node is on the expected chain (eth_chainId), so a misconfigured RPC URL can never credit test money;
//   - the receipt exists and succeeded (status 0x1);
//   - it has a Transfer(address,address,uint256) log emitted by the network's USDC contract to the expected address
//     (several logs to that address are summed; logs from any other contract are ignored, so a fake "USDC" never counts);
//   - it has enough confirmations for the network;
//   - its block is not older than `notBefore` (a transfer from before the top-up was opened is someone else's).

import type { UsdcNetwork } from './chains.ts';

export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const TX_RE = /^0x[0-9a-fA-F]{64}$/;

export type TransferCheck =
  | { ok: true; from: `0x${string}`; amountMicro: number; blockNumber: number; blockTime: number; confirmations: number }
  | {
      ok: false;
      reason: 'bad_hash' | 'rpc_error' | 'wrong_chain' | 'not_found' | 'failed' | 'no_transfer' | 'confirming' | 'too_old' | 'too_large';
      confirmations?: number;
    };

export interface TransferQuery {
  rpcUrl: string;
  network: UsdcNetwork;
  txHash: string;
  to: string;
  /** Unix ms. The block must be at or after this time (with a minute of slack for clocks). */
  notBefore?: number;
  /** Only count logs from this sender (payouts: the house wallet). */
  from?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const pad = (addr: string) => `0x${addr.slice(2).toLowerCase().padStart(64, '0')}`;
const unpad = (topic: string) => `0x${topic.slice(-40).toLowerCase()}` as `0x${string}`;

class RpcError extends Error {}

async function rpc<T>(q: TransferQuery, method: string, params: unknown[]): Promise<T> {
  const f = q.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await f(q.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(q.timeoutMs ?? 8000),
    });
  } catch {
    throw new RpcError('unreachable');
  }
  if (!res.ok) throw new RpcError(`http ${res.status}`);
  let body: { result?: T; error?: unknown };
  try {
    body = (await res.json()) as { result?: T; error?: unknown };
  } catch {
    throw new RpcError('bad json');
  }
  if (body.error !== undefined || !('result' in body)) throw new RpcError('rpc error');
  return body.result as T;
}

interface Receipt {
  status?: string;
  blockNumber?: string;
  logs?: { address?: string; topics?: string[]; data?: string; removed?: boolean }[];
}

export async function checkUsdcTransfer(q: TransferQuery): Promise<TransferCheck> {
  if (!TX_RE.test(q.txHash)) return { ok: false, reason: 'bad_hash' };
  try {
    const chain = await rpc<string>(q, 'eth_chainId', []);
    if (typeof chain !== 'string' || Number.parseInt(chain, 16) !== q.network.chainId) return { ok: false, reason: 'wrong_chain' };

    const receipt = await rpc<Receipt | null>(q, 'eth_getTransactionReceipt', [q.txHash]);
    if (!receipt || !receipt.blockNumber) return { ok: false, reason: 'not_found' };
    if (receipt.status !== '0x1') return { ok: false, reason: 'failed' };

    const usdc = q.network.usdc.toLowerCase();
    const toTopic = pad(q.to);
    const fromTopic = q.from ? pad(q.from) : null;
    let total = 0n;
    let from: `0x${string}` | null = null;
    for (const log of receipt.logs ?? []) {
      if (log.removed) continue;
      if ((log.address ?? '').toLowerCase() !== usdc) continue;
      const t = log.topics ?? [];
      if (t.length !== 3 || (t[0] ?? '').toLowerCase() !== TRANSFER_TOPIC) continue;
      if ((t[2] ?? '').toLowerCase() !== toTopic) continue;
      if (fromTopic && (t[1] ?? '').toLowerCase() !== fromTopic) continue;
      if (!/^0x[0-9a-fA-F]{1,64}$/.test(log.data ?? '')) continue;
      total += BigInt(log.data!);
      from ??= unpad(t[1]!);
    }
    if (total === 0n || !from) return { ok: false, reason: 'no_transfer' };
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) return { ok: false, reason: 'too_large' };

    const blockNumber = Number.parseInt(receipt.blockNumber, 16);
    const latest = Number.parseInt(await rpc<string>(q, 'eth_blockNumber', []), 16);
    const confirmations = latest - blockNumber + 1;
    if (!(confirmations >= q.network.confirmations)) return { ok: false, reason: 'confirming', confirmations: Math.max(0, confirmations) };

    const block = await rpc<{ timestamp?: string } | null>(q, 'eth_getBlockByNumber', [receipt.blockNumber, false]);
    const blockTime = block?.timestamp ? Number.parseInt(block.timestamp, 16) * 1000 : NaN;
    if (!Number.isFinite(blockTime)) return { ok: false, reason: 'rpc_error' };
    if (q.notBefore !== undefined && blockTime < q.notBefore - 60_000) return { ok: false, reason: 'too_old' };

    return { ok: true, from, amountMicro: Number(total), blockNumber, blockTime, confirmations };
  } catch (e) {
    if (e instanceof RpcError) return { ok: false, reason: 'rpc_error' };
    throw e;
  }
}
