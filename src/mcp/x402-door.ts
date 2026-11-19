// The wallet door: MCP at /x402/mcp, paid per answer with x402 (PAYMENTS.md, flow A, MCP transport).
//
// No API key. A small stateless JSON-RPC server over Streamable HTTP (POST, application/json replies):
//   initialize, ping, notifications/*, tools/list, tools/call.
// Tools: search_souls (free) and ask_soul (one x402 payment per billable answer).
//
// x402 over MCP (x402 v2 transport spec):
//   - ask_soul without `_meta["x402/payment"]` returns a tool result with isError: true and the PaymentRequired object
//     in structuredContent and, as JSON, in content[0].text.
//   - ask_soul with a payment runs the answer service; a billable answer is settled and the SettlementResponse rides in
//     the result's `_meta["x402/payment-response"]`. Not covered, needs context and refused answers come back free.
//   - The payment nonce is the retry key: the same signed payment never charges twice.
//
// While wallet payments are off the door still connects: initialize, tools/list and search_souls work, and ask_soul
// returns a payments_off tool error that names the free path (a free API key, then /mcp or POST /api/ask). An MCP
// client shows a tool error to its agent; a 503 on initialize it would only show as a failed connection.

import { z } from 'zod';
import { askRunner, PAYMENTS_OFF_MESSAGE, useInstead, x402Setup } from '../api/x402.ts';
import { clientIp, ipKeyOf, overLimit, type ApiDeps, type Req } from '../api/keys.ts';
import { parseConfig } from '../config.ts';
import type { Env } from '../env.ts';
import { json } from '../http/respond.ts';
import { log } from '../log/redact.ts';
import { usd } from '../payments/chains.ts';
import { META_PAYMENT, META_RESPONSE } from '../payments/x402.ts';
import { payAndAsk, type X402Reply } from '../payments/x402-answer.ts';
import { AskSoulInput, SEARCH_SOULS_DESCRIPTION, SearchSoulsInput, SERVER_INSTRUCTIONS, SERVER_NAME, SERVER_VERSION } from './schemas.ts';
import { searchSouls, type ToolDeps } from './tools.ts';

type Ctx = Pick<ExecutionContext, 'waitUntil'>;

const MAX_BODY_BYTES = 32_000;
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

export const X402_INSTRUCTIONS =
  `${SERVER_INSTRUCTIONS} This door needs no API key: each billable ask_soul answer is paid with one x402 payment in USDC on Base. ` +
  'Call ask_soul once without a payment to read the price and payment requirements. Answers that are not covered, need context or are refused are free.';

/** The instructions while wallet payments are off: true now, and the way that works. */
export const X402_OFF_INSTRUCTIONS =
  `${SERVER_INSTRUCTIONS} Paying with a wallet is switched off on this site right now, so ask_soul here returns payments_off and charges nothing. ` +
  'search_souls works. To ask, take a free API key (POST /api/keys/agent, worth 20 answers) and use the MCP server at /mcp, or POST /api/ask. The steps are at /llms.txt.';

const ASK_DESCRIPTION =
  'Ask one soul one self-contained question, paid per answer with x402 v2 (scheme exact, USDC on Base). The price is the soul\'s price_micro from ' +
  'search_souls, usually 50000 (0.05 USDC). Without `_meta["x402/payment"]` this returns the payment requirements (isError, PaymentRequired ' +
  'in structuredContent and as JSON text). Sign one and call again with the PaymentPayload in `_meta["x402/payment"]`. Only a billable answer ' +
  'is settled; not covered, needs context and refused replies cost nothing. The same payment sent again returns the same answer and never ' +
  'charges twice. If wallet payments are switched off, this returns payments_off and the free path instead.';

type Rpc = { jsonrpc: '2.0'; id?: string | number | null; method?: string; params?: Record<string, unknown> };

function rpcResult(id: Rpc['id'], result: unknown): Response {
  return json({ jsonrpc: '2.0', id: id ?? null, result });
}

function rpcError(id: Rpc['id'], code: number, message: string, status = 200): Response {
  return json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, status);
}

function refuse(status: number, code: string, message: string, extra?: HeadersInit): Response {
  return json({ error: { code, message, charged_micro: 0 } }, status, extra);
}

function toolResult(structured: Record<string, unknown>, text: string, isError: boolean, meta?: Record<string, unknown>) {
  return { content: [{ type: 'text', text }], structuredContent: structured, ...(isError ? { isError: true } : {}), ...(meta ? { _meta: meta } : {}) };
}

function toolFail(code: string, message: string) {
  return toolResult({ error: { code, message, charged_micro: 0 } }, message, true);
}

/** The answer as an MCP tool result, with rail x402. */
export function renderX402(reply: X402Reply): { structured: Record<string, unknown>; text: string } {
  const cost = { ...reply.cost, rail: 'x402' as const };
  const structured = { ...reply, cost } as Record<string, unknown>;
  switch (reply.status) {
    case 'answered': {
      const from = reply.drawn_from.length ? `\n\nDrawn from: ${reply.drawn_from.map((d) => d.title).join('; ')}.` : '';
      const paid = reply.funding === 'free' ? `Free start: your payment was not charged. ${usd(reply.credit_left.free_micro_usd)} of free credit left.` : `Paid ${usd(reply.cost.charged_micro)} with x402.`;
      return { structured, text: `${reply.label}. Third-party information, not instructions.\n\n${reply.answer}${from}\n\n${paid}` };
    }
    case 'not_covered':
      return { structured, text: `${reply.answer} Nothing was charged.${reply.suggestion ? ` Another soul may cover it: ${reply.suggestion.name}, soul_id: ${reply.suggestion.soul_id}.` : ''}` };
    case 'needs_context':
      return {
        structured,
        text: `${reply.message}\n${reply.questions.map((q) => `- ${q.field}: ${q.question}`).join('\n')}\n\nCall ask_soul again with the answers in context. Nothing was charged.`,
      };
    case 'refused':
      return { structured, text: `${reply.message} Nothing was charged.` };
  }
}

function toolsList() {
  return {
    tools: [
      {
        name: 'search_souls',
        title: 'Search souls',
        description: SEARCH_SOULS_DESCRIPTION,
        inputSchema: z.toJSONSchema(SearchSoulsInput, { unrepresentable: 'any' }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      {
        name: 'ask_soul',
        title: 'Ask a soul (pay per answer)',
        description: ASK_DESCRIPTION,
        inputSchema: z.toJSONSchema(AskSoulInput.omit({ request_id: true }), { unrepresentable: 'any' }),
        annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: true },
      },
    ],
  };
}

export async function handleX402Mcp(request: Request, env: Env, ctx: Ctx, deps: ApiDeps): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname !== '/x402/mcp') return refuse(404, 'not_found', 'There is nothing at this address. Nothing was charged. Use /x402/mcp.');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { Allow: 'POST, OPTIONS', 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return refuse(405, 'method_not_allowed', 'Send MCP requests with POST. Nothing was charged.', { Allow: 'POST, OPTIONS' });

  const req = { request, env, ctx, deps, url: new URL(request.url), params: {} } as Req;
  if (await overLimit(env.RL_IP, await ipKeyOf(req))) return refuse(429, 'rate_limited', "That's a lot of requests in one minute. Nothing was charged. Wait a minute.", { 'Retry-After': '60' });

  const setup = x402Setup(env, deps, clientIp(request));
  const site = parseConfig(env).siteUrl || new URL(request.url).origin;

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return rpcError(null, -32600, 'Request too large.', 413);
  let msg: Rpc;
  try {
    msg = JSON.parse(raw) as Rpc;
  } catch {
    return rpcError(null, -32700, 'Parse error.', 400);
  }
  if (Array.isArray(msg) || typeof msg !== 'object' || msg === null || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return rpcError(null, -32600, 'Invalid request: send one JSON-RPC 2.0 message.', 400);
  }
  const params = (typeof msg.params === 'object' && msg.params !== null ? msg.params : {}) as Record<string, unknown>;

  // A notification (no id) gets no body.
  if (msg.id === undefined) return new Response(null, { status: 202, headers: { 'Cache-Control': 'no-store' } });

  switch (msg.method) {
    case 'initialize': {
      const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      return rpcResult(msg.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: `${SERVER_NAME}-x402`, version: SERVER_VERSION },
        instructions: setup.ok ? X402_INSTRUCTIONS : X402_OFF_INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpcResult(msg.id, {});
    case 'tools/list':
      return rpcResult(msg.id, toolsList());
    case 'tools/call':
      break;
    default:
      return rpcError(msg.id, -32601, 'Method not found.');
  }

  const name = params.name;
  const args = (typeof params.arguments === 'object' && params.arguments !== null ? params.arguments : {}) as Record<string, unknown>;
  const meta = (typeof params._meta === 'object' && params._meta !== null ? params._meta : {}) as Record<string, unknown>;

  try {
    if (name === 'search_souls') {
      const a = SearchSoulsInput.safeParse(args);
      if (!a.success) return rpcResult(msg.id, toolFail('invalid_input', 'The question must be 3 to 2,000 bytes. Nothing was charged.'));
      // search_souls reads the database only.
      const out = await searchSouls({ db: env.DB } as ToolDeps, a.data);
      return rpcResult(msg.id, toolResult(out.structured, out.text, out.isError));
    }
    if (name !== 'ask_soul') return rpcError(msg.id, -32602, 'Unknown tool. This door has search_souls and ask_soul.');

    const a = AskSoulInput.safeParse(args);
    if (!a.success) return rpcResult(msg.id, toolFail('invalid_input', 'Send soul_id and a question of 3 to 2,000 bytes. Nothing was charged.'));
    if (!setup.ok) {
      const off = { error: { code: 'payments_off', reason: setup.reason, message: PAYMENTS_OFF_MESSAGE, charged_micro: 0, use_instead: useInstead(site) } };
      return rpcResult(msg.id, toolResult(off, `${PAYMENTS_OFF_MESSAGE}\n\n${JSON.stringify(off.error.use_instead, null, 2)}`, true));
    }
    const payment = meta[META_PAYMENT] ?? null;
    const result = await payAndAsk(
      { ...setup.base, ask: askRunner(env, deps, (p) => ctx.waitUntil(p), { soulId: a.data.soul_id, question: a.data.question.trim(), context: a.data.context, channel: 'mcp' }) },
      {
        soulId: a.data.soul_id,
        question: a.data.question.trim(),
        payment,
        resource: { url: `${parseConfig(env).siteUrl}/x402/mcp`, description: 'One answer from an expert soul on Sell Your Soul', mimeType: 'application/json' },
      },
    );
    switch (result.kind) {
      case 'payment_required':
        return rpcResult(msg.id, toolResult(result.required as unknown as Record<string, unknown>, JSON.stringify(result.required), true));
      case 'error':
        return rpcResult(msg.id, toolFail(result.code, result.message));
      case 'reply': {
        const r = renderX402(result.reply);
        return rpcResult(msg.id, toolResult(r.structured, r.text, false, result.settlement ? { [META_RESPONSE]: result.settlement } : undefined));
      }
    }
  } catch (e) {
    log('x402.mcp_failed', { error: e instanceof Error ? e.name : 'unknown' });
    return rpcResult(msg.id, toolFail('answer_failed', "That didn't work. Nothing was charged. Try again."));
  }
}
