// The unified 2-tool MCP server (`kotsu` + `kotsu_vision`) over stateless Streamable HTTP at /mcp.
// Bearer is an API key (`sak_...`) or a key-door OAuth 2.1 token (`door.ts`); `/x402/mcp` routes to `x402-door.ts`.
// Preserves P13 (no key echoed), P14 (auth before tool execution), and P34 (coded tool errors).

import { createMcpHandler } from "agents/mcp/server";
import { McpServer } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { ConfigError, parseConfig, type Config } from "../config.ts";
import type { Env } from "../env.ts";
import { json } from "../http/respond.ts";
import { hasherFromEnv, type KeyHasher } from "../keys/hash.ts";
import { originNet } from "../keys/origin.ts";
import { lookupApiKey } from "../keys/store.ts";
import { createAnthropicClient, type AnthropicClient } from "../anthropic/client.ts";
import { clientSupportsFormElicitation, type ElicitRequest, type ElicitResult } from "../anthropic/intake.ts";
import { log } from "../log/redact.ts";
import {
  ANNOTATIONS,
  AskSoulInput,
  DeleteSoulInput,
  KEY_SERVER_INSTRUCTIONS,
  KOTSU_TOOL_DESCRIPTION,
  KOTSU_VISION_DESCRIPTION,
  KotsuInput,
  KotsuOutput,
  KotsuVisionInput,
  KotsuVisionOutput,
  PublishSoulVersionInput,
  RateAnswerInput,
  SearchSoulsInput,
  SERVER_INSTRUCTIONS,
  SERVER_NAME,
  SERVER_VERSION,
  UploadSoulInput,
} from "./schemas.ts";
import { deleteMySoul, getSellerPrompt, listMySouls, publishSoulVersion, uploadSoul } from "./seller-tools.ts";
import { handleX402Mcp } from "./x402-door.ts";
import { doorKeyId, mcpChallenge } from "./door.ts";
import { isFrozen } from "../payments/topups.ts";
import { parsePayments, topUpsOpen, type TopUpsState } from "../payments/config.ts";
import { askSoulTool, getBalance, rateAnswer, searchSouls, toolError, type ToolDeps, type ToolOutput } from "./tools.ts";
import { verifyDraftTool } from "./verify-draft.ts";
import { kotsuVisionTool } from "./vision-proxy.ts";
import { setupCheckTool } from "../setup-check/tool.ts";

export interface McpOptions {
  client?: AnthropicClient;
  now?: () => number;
  fetchImpl?: typeof fetch;
}

type Ctx = Pick<ExecutionContext, "waitUntil">;

const WRONG_KEY_MESSAGE =
  "That key doesn't open anything here. Nothing was charged. Send an API key in the Authorization header as `Bearer <key>`. " +
  "No key yet? Ask for a free key for this computer at POST /api/keys/agent.";

function refuse(status: number, code: string, message: string, extra?: HeadersInit): Response {
  return json({ error: { code, message, charged_micro: 0 } }, status, extra);
}

const unavailableClient: AnthropicClient = {
  async message() {
    throw new Error("model client not configured");
  },
  async stream() {
    throw new Error("model client not configured");
  },
  async countTokens() {
    throw new Error("model client not configured");
  },
};

function modelClient(env: Env, options: McpOptions): AnthropicClient {
  if (options.client) return options.client;
  if (env.MODEL_STUB === "1" || !env.ANTHROPIC_API_KEY) return unavailableClient;
  return createAnthropicClient({ apiKey: env.ANTHROPIC_API_KEY });
}

function topUpsLabel(env: Env): TopUpsState {
  return topUpsOpen(parsePayments(env)).state;
}

function bearerOf(request: Request): string | null {
  const h = request.headers.get("authorization");
  if (!h) return null;
  const m = /^Bearer[ \t]+(\S+)[ \t]*$/i.exec(h);
  return m ? m[1]! : null;
}

const KEY_TEXT = /\b(?:ssk|sak)_[0-9a-z]{20,}/gi;

function stripKeys(body: string, bearer: string | null): string {
  let out = body.replace(KEY_TEXT, "[redacted]");
  if (bearer && bearer.length >= 8) out = out.split(bearer).join("[redacted]");
  return out;
}

function codedInvalidInput(body: string): string {
  const fix = (rawJson: string): string => {
    try {
      const msg = JSON.parse(rawJson) as { result?: { isError?: boolean; structuredContent?: unknown; content?: unknown } };
      if (!msg.result?.isError || msg.result.structuredContent !== undefined) return rawJson;
      const e = toResult(toolError("invalid_input"));
      msg.result = { ...msg.result, ...e };
      return JSON.stringify(msg);
    } catch {
      return rawJson;
    }
  };
  if (body.startsWith("{")) return fix(body);
  return body
    .split("\n")
    .map((l) => (l.startsWith("data:") ? `data: ${fix(l.slice(5).trim())}` : l))
    .join("\n");
}

function toResult(o: ToolOutput) {
  return {
    content: [{ type: "text" as const, text: o.text }, ...(o.images ?? [])],
    structuredContent: o.structured,
    ...(o.isError ? { isError: true } : {}),
  };
}

/** Build the unified 2-tool server (`kotsu` + `kotsu_vision`). */
function buildServer(deps: ToolDeps, env: Env, fetchImpl?: typeof fetch): McpServer {
  const instructions = deps.seller ? KEY_SERVER_INSTRUCTIONS : SERVER_INSTRUCTIONS;
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION }, { instructions });

  const guarded = async (name: string, run: () => Promise<ToolOutput>) => {
    try {
      return toResult(await run());
    } catch (e) {
      log("mcp.tool_failed", { tool: name, error: e instanceof Error ? e.name : "unknown" });
      return toResult(toolError("answer_failed"));
    }
  };

  server.registerTool(
    "kotsu",
    {
      title: "Kotsu Knowledge & Verification",
      description: KOTSU_TOOL_DESCRIPTION,
      inputSchema: KotsuInput,
      outputSchema: KotsuOutput,
      annotations: ANNOTATIONS.kotsu,
    },
    (args: z.infer<typeof KotsuInput>, ctx) => {
      const targetId = args.kotsu_id ?? args.soul_id;
      const caps = server.server.getClientCapabilities();
      const elicit =
        clientSupportsFormElicitation(caps) && typeof ctx?.mcpReq?.elicitInput === "function"
          ? async (req: ElicitRequest): Promise<ElicitResult> => {
              try {
                const r = await ctx.mcpReq.elicitInput({ mode: "form", message: req.params.message, requestedSchema: req.params.requestedSchema } as never);
                return r.action === "accept" ? { action: "accept", content: (r.content ?? {}) as Record<string, unknown> } : { action: r.action === "decline" ? "decline" : "cancel" };
              } catch {
                return { action: "cancel" };
              }
            }
          : undefined;

      return guarded(`kotsu.${args.action}`, async (): Promise<ToolOutput> => {
        switch (args.action) {
          case "search": {
            const p = SearchSoulsInput.safeParse({ question: args.question, limit: args.limit });
            if (!p.success) return toolError("invalid_input");
            return searchSouls(deps, p.data);
          }
          case "ask": {
            const p = AskSoulInput.safeParse({ soul_id: targetId, question: args.question, context: args.context, request_id: args.request_id });
            if (!p.success) return toolError("invalid_input");
            return askSoulTool({ ...deps, elicit }, p.data);
          }
          case "verify_draft": {
            if (!targetId || !args.draft_text) return toolError("invalid_input");
            return verifyDraftTool(deps, {
              soul_id: targetId,
              draft_text: args.draft_text,
              artifact_type: args.artifact_type,
              mode: args.mode,
            });
          }
          case "get_balance":
            return getBalance(deps);
          case "rate": {
            const p = RateAnswerInput.safeParse({ answer_id: args.answer_id, rating: args.rating, note: args.note });
            if (!p.success) return toolError("invalid_input");
            return rateAnswer(deps, p.data);
          }
          case "get_prompt":
            if (!deps.seller) return toolError("invalid_input", "Creator actions require an API key connection on /mcp.");
            return getSellerPrompt(deps);
          case "upload": {
            if (!deps.seller) return toolError("invalid_input", "Creator actions require an API key connection on /mcp.");
            const p = UploadSoulInput.safeParse({ soul_markdown: args.soul_markdown, soul_id: targetId });
            if (!p.success) return toolError("invalid_input");
            return uploadSoul(deps, p.data);
          }
          case "list_mine":
            if (!deps.seller) return toolError("invalid_input", "Creator actions require an API key connection on /mcp.");
            return listMySouls(deps);
          case "publish_version": {
            if (!deps.seller) return toolError("invalid_input", "Creator actions require an API key connection on /mcp.");
            const p = PublishSoulVersionInput.safeParse({ soul_id: targetId, version: args.version });
            if (!p.success) return toolError("invalid_input");
            return publishSoulVersion(deps, p.data);
          }
          case "delete": {
            if (!deps.seller) return toolError("invalid_input", "Creator actions require an API key connection on /mcp.");
            const p = DeleteSoulInput.safeParse({ soul_id: targetId, confirm: args.confirm });
            if (!p.success) return toolError("invalid_input");
            return deleteMySoul(deps, p.data);
          }
          case "check_setup":
            // Free and deterministic: no model call, no ledger, no soul. The rule file is never echoed.
            return setupCheckTool({
              rule_text: args.rule_text,
              effort: args.effort,
              mcp_servers: args.mcp_servers,
              mcp_servers_used: args.mcp_servers_used,
              skills: args.skills,
              plugins: args.plugins,
              task: args.task,
            });
        }
      });
    }
  );

  server.registerTool(
    "kotsu_vision",
    {
      title: "Kotsu Vision Analysis Proxy",
      description: KOTSU_VISION_DESCRIPTION,
      inputSchema: KotsuVisionInput,
      outputSchema: KotsuVisionOutput,
      annotations: ANNOTATIONS.kotsu_vision,
    },
    (args: z.infer<typeof KotsuVisionInput>) =>
      guarded(`kotsu_vision.${args.action}`, () =>
        kotsuVisionTool(env, args, { fetchImpl, db: deps.db, keyId: deps.keyId, now: deps.now })
      )
  );

  return server;
}

export async function handleMcp(request: Request, env: Env, ctx: Ctx, options: McpOptions = {}): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (pathname === "/x402/mcp" || pathname.startsWith("/x402/mcp/")) {
    return handleX402Mcp(request, env, ctx, { client: options.client, now: options.now, fetchImpl: options.fetchImpl });
  }
  if (pathname !== "/mcp") return refuse(404, "not_found", "There is nothing at this address. Nothing was charged. Use /mcp.");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { Allow: "POST, OPTIONS", "Cache-Control": "no-store" } });
  }
  if (request.method !== "POST") {
    return refuse(405, "method_not_allowed", "Send MCP requests with POST. Nothing was charged.", { Allow: "POST, OPTIONS" });
  }

  let config: Config;
  let hasher: KeyHasher;
  try {
    config = parseConfig(env);
    hasher = hasherFromEnv(env);
  } catch (e) {
    log("mcp.config", { error: e instanceof ConfigError ? "config" : "secret" });
    return refuse(503, "not_live", "The server is not ready. Nothing was charged. Try again in a minute.", { "Retry-After": "60" });
  }

  const bearer = bearerOf(request);
  const here = new URL(request.url);
  let keyId: string | null = null;
  if (bearer && /^sak_/i.test(bearer)) {
    const found = await lookupApiKey(env.DB, hasher, bearer);
    if (found.found) keyId = found.keyId;
  } else if (bearer) {
    try {
      keyId = await doorKeyId(env, here, bearer);
    } catch (e) {
      log("mcp.door_failed", { error: e instanceof Error ? e.name : "unknown" });
      return refuse(503, "not_live", "The server is not ready. Nothing was charged. Try again in a minute.", { "Retry-After": "60" });
    }
  }
  if (!keyId) {
    return refuse(401, "wrong_key", WRONG_KEY_MESSAGE, { "WWW-Authenticate": mcpChallenge(env, here) });
  }
  if (await isFrozen(env.DB as never, keyId)) {
    return refuse(403, "key_frozen", "Paid credit on this key is on hold while a payment dispute is open. Nothing was charged. Write to support to sort it out.");
  }

  if (env.RL_KEY?.limit) {
    const { success } = await env.RL_KEY.limit({ key: `mcp:${keyId}` });
    if (!success) {
      return refuse(429, "rate_limited", "That's a lot of questions in one minute. Nothing was charged. Wait a minute and ask again.", { "Retry-After": "60" });
    }
  }

  const deps: ToolDeps = {
    db: env.DB,
    client: modelClient(env, options),
    config,
    keyId,
    topUps: topUpsLabel(env),
    seller: {
      bucket: env.SOULS,
      hasher,
      readPrompt: async () => {
        try {
          const res = await env.ASSETS.fetch(new Request(new URL("/sell-your-soul.md", request.url)));
          if (!res.ok) return null;
          const text = await res.text();
          return text.trim() === "" ? null : text;
        } catch {
          return null;
        }
      },
    },
    waitUntil: (p) => ctx.waitUntil(p),
    now: options.now,
    originNet: await originNet(env.IP_SALT ?? "", request.headers.get("CF-Connecting-IP") ?? request.headers.get("X-Real-IP") ?? "local").catch(() => undefined),
  };

  const handler = createMcpHandler(() => buildServer(deps, env, options.fetchImpl), {
    route: "/mcp",
    corsOptions: false,
    onerror: (e) => log("mcp.error", { error: e.name }),
  });
  const response = await handler(request, env, ctx as ExecutionContext);

  const type = response.headers.get("content-type") ?? "";
  if (!/json|text/.test(type)) return response;
  const body = stripKeys(codedInvalidInput(await response.text()), bearer);
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.set("Cache-Control", "no-store");
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}
