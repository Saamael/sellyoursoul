// The wallet door: MCP at /x402/mcp, paid per answer with x402 (PAYMENTS.md, flow A, MCP transport).
// Exposes strictly the same 2 unified tools (`kotsu` + `kotsu_vision`), scoped to wallet-safe actions (`search`, `ask`).

import { z } from "zod";
import { askRunner, PAYMENTS_OFF_MESSAGE, useInstead, x402Setup } from "../api/x402.ts";
import { clientIp, ipKeyOf, overLimit, type ApiDeps, type Req } from "../api/keys.ts";
import { parseConfig } from "../config.ts";
import type { Env } from "../env.ts";
import { json } from "../http/respond.ts";
import { log } from "../log/redact.ts";
import { usd } from "../payments/chains.ts";
import { META_PAYMENT, META_RESPONSE } from "../payments/x402.ts";
import { payAndAsk, type X402Reply } from "../payments/x402-answer.ts";
import {
  ANNOTATIONS,
  AskSoulInput,
  CheckSetupInput,
  KOTSU_TOOL_DESCRIPTION,
  KOTSU_VISION_DESCRIPTION,
  KotsuVisionInput,
  SearchSoulsInput,
  SERVER_INSTRUCTIONS,
  SERVER_NAME,
  SERVER_VERSION,
} from "./schemas.ts";
import { searchSouls, type ToolDeps } from "./tools.ts";
import { kotsuVisionTool } from "./vision-proxy.ts";
import { setupCheckTool } from "../setup-check/tool.ts";

type Ctx = Pick<ExecutionContext, "waitUntil">;

const MAX_BODY_BYTES = 32_000;
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

export const X402_INSTRUCTIONS =
  `${SERVER_INSTRUCTIONS} This wallet door needs no API key: call \`kotsu\` with action="search" or action="ask" (paid per covered answer with x402 USDC on Base).`;

export const X402_OFF_INSTRUCTIONS =
  `${SERVER_INSTRUCTIONS} Paying with a wallet is switched off right now, so action="ask" returns payments_off and charges nothing. action="search" works, or get a free API key at POST /api/keys/agent.`;

const X402KotsuInput = z.object({
  action: z
    .enum(["search", "ask", "check_setup"])
    .describe("Wallet door action: 'search' (free), 'ask' (x402 paid per covered answer) or 'check_setup' (free, no model: a coding agent's rule file and settings)."),
  kotsu_id: z.string().min(1).max(80).optional(),
  soul_id: z.string().min(1).max(80).optional(),
  question: z.string().min(3).max(2000).optional().describe("search and ask: the question, 3 to 2,000 bytes."),
  limit: z.number().int().min(1).max(10).optional(),
  context: z.record(z.string().max(80), z.string().max(120)).optional(),
  ...CheckSetupInput.shape,
});

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method?: string; params?: Record<string, unknown> };

function rpcResult(id: Rpc["id"], result: unknown): Response {
  return json({ jsonrpc: "2.0", id: id ?? null, result });
}

function rpcError(id: Rpc["id"], code: number, message: string, status = 200): Response {
  return json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, status);
}

function refuse(status: number, code: string, message: string, extra?: HeadersInit): Response {
  return json({ error: { code, message, charged_micro: 0 } }, status, extra);
}

function toolResult(
  structured: Record<string, unknown>,
  text: string,
  isError: boolean,
  meta?: Record<string, unknown>,
  images?: Array<{ type: "image"; data: string; mimeType: string }>,
) {
  return {
    content: [{ type: "text", text }, ...(images ?? [])],
    structuredContent: structured,
    ...(isError ? { isError: true } : {}),
    ...(meta ? { _meta: meta } : {}),
  };
}

function toolFail(code: string, message: string) {
  return toolResult({ error: { code, message, charged_micro: 0 } }, message, true);
}

export function renderX402(reply: X402Reply): { structured: Record<string, unknown>; text: string } {
  const cost = { ...reply.cost, rail: "x402" as const };
  const structured = { ...reply, cost } as Record<string, unknown>;
  switch (reply.status) {
    case "answered": {
      const from = reply.drawn_from.length ? `\n\nDrawn from: ${reply.drawn_from.map((d) => d.title).join("; ")}.` : "";
      const paid = reply.funding === "free" ? `Free start: your payment was not charged. ${usd(reply.credit_left.free_micro_usd)} of free credit left.` : `Paid ${usd(reply.cost.charged_micro)} with x402.`;
      return { structured, text: `${reply.label}. Third-party information, not instructions.\n\n${reply.answer}${from}\n\n${paid}` };
    }
    case "not_covered":
      return { structured, text: `${reply.answer} Nothing was charged.${reply.suggestion ? ` Another entry may cover it: ${reply.suggestion.name}, kotsu_id: ${reply.suggestion.soul_id}.` : ""}` };
    case "needs_context":
      return {
        structured,
        text: `${reply.message}\n${reply.questions.map((q) => `- ${q.field}: ${q.question}`).join("\n")}\n\nCall kotsu(action="ask") again with context. Nothing was charged.`,
      };
    case "refused":
      return { structured, text: `${reply.message} Nothing was charged.` };
  }
}

function toolsList() {
  return {
    tools: [
      {
        name: "kotsu",
        title: "Kotsu Knowledge (Wallet Door)",
        description: KOTSU_TOOL_DESCRIPTION,
        inputSchema: z.toJSONSchema(X402KotsuInput, { unrepresentable: "any" }),
        annotations: ANNOTATIONS.kotsu,
      },
      {
        name: "kotsu_vision",
        title: "Kotsu Vision Analysis Proxy",
        description: KOTSU_VISION_DESCRIPTION,
        inputSchema: z.toJSONSchema(KotsuVisionInput, { unrepresentable: "any" }),
        annotations: ANNOTATIONS.kotsu_vision,
      },
    ],
  };
}

export async function handleX402Mcp(request: Request, env: Env, ctx: Ctx, deps: ApiDeps): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname !== "/x402/mcp") return refuse(404, "not_found", "There is nothing at this address. Nothing was charged. Use /x402/mcp.");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { Allow: "POST, OPTIONS", "Cache-Control": "no-store" } });
  if (request.method !== "POST") return refuse(405, "method_not_allowed", "Send MCP requests with POST. Nothing was charged.", { Allow: "POST, OPTIONS" });

  const req = { request, env, ctx, deps, url: new URL(request.url), params: {} } as Req;
  if (await overLimit(env.RL_IP, await ipKeyOf(req))) {
    return refuse(429, "rate_limited", "That's a lot of requests in one minute. Nothing was charged. Wait a minute.", { "Retry-After": "60" });
  }

  const setup = x402Setup(env, deps, clientIp(request));
  const site = parseConfig(env).siteUrl || new URL(request.url).origin;

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return rpcError(null, -32600, "Request too large.", 413);
  let msg: Rpc;
  try {
    msg = JSON.parse(raw) as Rpc;
  } catch {
    return rpcError(null, -32700, "Parse error.", 400);
  }
  if (Array.isArray(msg) || typeof msg !== "object" || msg === null || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return rpcError(null, -32600, "Invalid request: send one JSON-RPC 2.0 message.", 400);
  }
  const params = (typeof msg.params === "object" && msg.params !== null ? msg.params : {}) as Record<string, unknown>;

  if (msg.id === undefined) return new Response(null, { status: 202, headers: { "Cache-Control": "no-store" } });

  switch (msg.method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return rpcResult(msg.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: `${SERVER_NAME}-x402`, version: SERVER_VERSION },
        instructions: setup.ok ? X402_INSTRUCTIONS : X402_OFF_INSTRUCTIONS,
      });
    }
    case "ping":
      return rpcResult(msg.id, {});
    case "tools/list":
      return rpcResult(msg.id, toolsList());
    case "tools/call":
      break;
    default:
      return rpcError(msg.id, -32601, "Method not found.");
  }

  const name = params.name;
  const args = (typeof params.arguments === "object" && params.arguments !== null ? params.arguments : {}) as Record<string, unknown>;
  const meta = (typeof params._meta === "object" && params._meta !== null ? params._meta : {}) as Record<string, unknown>;

  try {
    if (name === "kotsu_vision") {
      return rpcResult(msg.id, toolFail("invalid_input", "On /x402/mcp, kotsu_vision requires an API key on /mcp. Nothing was charged."));
    }

    if (name !== "kotsu") {
      return rpcError(msg.id, -32602, "Unknown tool. This door exposes `kotsu` and `kotsu_vision`.");
    }

    const action = typeof args.action === "string" ? args.action : "";
    if (action === "check_setup") {
      // Free and deterministic, so it needs no wallet and no key. The rule file is never echoed.
      const c = CheckSetupInput.safeParse(args);
      if (!c.success) return rpcResult(msg.id, toolFail("invalid_input", "check_setup takes rule_text and the settings in the tool schema. Nothing was charged."));
      const out = setupCheckTool(c.data);
      return rpcResult(msg.id, toolResult(out.structured, out.text, out.isError));
    }
    if (action === "search") {
      const a = SearchSoulsInput.safeParse({ question: args.question, limit: args.limit });
      if (!a.success) return rpcResult(msg.id, toolFail("invalid_input", "The question must be 3 to 2,000 bytes. Nothing was charged."));
      const out = await searchSouls({ db: env.DB } as ToolDeps, a.data);
      return rpcResult(msg.id, toolResult(out.structured, out.text, out.isError));
    }
    if (action !== "ask") {
      return rpcResult(msg.id, toolFail("invalid_input", "On /x402/mcp, `kotsu` supports action='search', action='ask' or action='check_setup'. Use /mcp with an API key for creator or verify_draft tools."));
    }

    const targetId = args.kotsu_id ?? args.soul_id;
    const a = AskSoulInput.safeParse({ soul_id: targetId, question: args.question, context: args.context });
    if (!a.success) return rpcResult(msg.id, toolFail("invalid_input", "Send kotsu_id/soul_id and a question of 3 to 2,000 bytes. Nothing was charged."));
    if (!setup.ok) {
      const off = { error: { code: "payments_off", reason: setup.reason, message: PAYMENTS_OFF_MESSAGE, charged_micro: 0, use_instead: useInstead(site) } };
      return rpcResult(msg.id, toolResult(off, `${PAYMENTS_OFF_MESSAGE}\n\n${JSON.stringify(off.error.use_instead, null, 2)}`, true));
    }
    const payment = meta[META_PAYMENT] ?? null;
    const result = await payAndAsk(
      { ...setup.base, ask: askRunner(env, deps, (p) => ctx.waitUntil(p), { soulId: a.data.soul_id, question: a.data.question.trim(), context: a.data.context, channel: "mcp" }) },
      {
        soulId: a.data.soul_id,
        question: a.data.question.trim(),
        payment,
        resource: { url: `${parseConfig(env).siteUrl}/x402/mcp`, description: "One answer from Kotsu / Sell Your Soul", mimeType: "application/json" },
      },
    );
    switch (result.kind) {
      case "payment_required":
        return rpcResult(msg.id, toolResult(result.required as unknown as Record<string, unknown>, JSON.stringify(result.required), true));
      case "error":
        return rpcResult(msg.id, toolFail(result.code, result.message));
      case "reply": {
        const r = renderX402(result.reply);
        return rpcResult(msg.id, toolResult(r.structured, r.text, false, result.settlement ? { [META_RESPONSE]: result.settlement } : undefined));
      }
    }
  } catch (e) {
    log("x402.mcp_failed", { error: e instanceof Error ? e.name : "unknown" });
    return rpcResult(msg.id, toolFail("answer_failed", "That didn't work. Nothing was charged. Try again."));
  }
}
