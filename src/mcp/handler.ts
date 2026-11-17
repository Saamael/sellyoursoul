// The MCP server (task 1.15, design 8.1): stateless Streamable HTTP at /mcp, built with `createMcpHandler` from the
// Agents SDK and `McpServer` from the MCP SDK v2. The bearer is an API key, or a key door token that stands for one
// (door.ts, task 3.2); /x402/mcp is the wallet door in x402-door.ts.
//
// ---------------------------------------------------------------------------------------------------------------
// INTERFACE
//
//   handleMcp(request, env, ctx, options?): Promise<Response>
//
//   Mounts (src/index.ts, task 1.14):
//     if (path === "/mcp" || path.startsWith("/mcp/") || path === "/x402/mcp" || path.startsWith("/x402/mcp/")) return handleMcp(request, env, ctx);
//
//   Order: /x402/mcp goes to the wallet door (x402-door.ts), OPTIONS answers 204, then the bearer is resolved to a key id (an API
//   key by its hash, a door token through door.ts; wrong or unknown: 401, no tool handler runs, P14), then the per-key rate limit
//   (RL_KEY, when bound), then the MCP handler runs. Every response
//   body is checked once more for key-shaped text before it leaves (P13).
//
//   Tools: the four buyer tools (tools.ts) and the five seller tools (seller-tools.ts: the seller prompt, upload, list,
//   confirm a draft, delete), which act for the API key the bearer stands for. The wallet door has no key, so no seller tools.
//
//   options (tests): { client } replaces the model client, { now } the clock. Production passes nothing.
// ---------------------------------------------------------------------------------------------------------------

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
  ASK_SOUL_FULL_DESCRIPTION,
  AskSoulInput,
  AskSoulOutput,
  DELETE_SOUL_DESCRIPTION,
  DeleteSoulInput,
  DeleteSoulOutput,
  GET_BALANCE_DESCRIPTION,
  GET_SELLER_PROMPT_DESCRIPTION,
  GetBalanceInput,
  GetBalanceOutput,
  GetSellerPromptInput,
  GetSellerPromptOutput,
  KEY_SERVER_INSTRUCTIONS,
  LIST_MY_SOULS_DESCRIPTION,
  ListMySoulsInput,
  ListMySoulsOutput,
  PUBLISH_SOUL_VERSION_DESCRIPTION,
  PublishSoulVersionInput,
  PublishSoulVersionOutput,
  RATE_ANSWER_DESCRIPTION,
  RateAnswerInput,
  RateAnswerOutput,
  SEARCH_SOULS_DESCRIPTION,
  SERVER_NAME,
  SERVER_VERSION,
  SearchSoulsInput,
  SearchSoulsOutput,
  UPLOAD_SOUL_DESCRIPTION,
  UploadSoulInput,
  UploadSoulOutput
} from "./schemas.ts";
import { deleteMySoul, getSellerPrompt, listMySouls, publishSoulVersion, uploadSoul } from "./seller-tools.ts";
import { handleX402Mcp } from "./x402-door.ts";
import { doorKeyId, mcpChallenge } from "./door.ts";
import { isFrozen } from "../payments/topups.ts";
import { parsePayments, topUpsOpen, type TopUpsState } from "../payments/config.ts";
import { askSoulTool, getBalance, rateAnswer, searchSouls, toolError, type ToolDeps, type ToolOutput } from "./tools.ts";

export interface McpOptions {
  client?: AnthropicClient;
  now?: () => number;
}

type Ctx = Pick<ExecutionContext, "waitUntil">;

const WRONG_KEY_MESSAGE =
  "That key doesn't open anything here. Nothing was charged. Send an API key in the Authorization header as `Bearer <key>`. " +
  'No key yet? An agent can take one free key per computer: POST /api/keys/agent on this site with the JSON body {"device_name": "<this computer\'s name>"}, ' +
  "save the key on that computer, and send it in the header from then on. A person can get one in a browser on the Connect page.";

function refuse(status: number, code: string, message: string, extra?: HeadersInit): Response {
  return json({ error: { code, message, charged_micro: 0 } }, status, extra);
}

/** A client that fails every call. Used when the model is stubbed or no Anthropic key is set; search and balance still work. */
const unavailableClient: AnthropicClient = {
  async message() {
    throw new Error("model client not configured");
  },
  async stream() {
    throw new Error("model client not configured");
  },
  async countTokens() {
    throw new Error("model client not configured");
  }
};

function modelClient(env: Env, options: McpOptions): AnthropicClient {
  if (options.client) return options.client;
  if (env.MODEL_STUB === "1" || !env.ANTHROPIC_API_KEY) return unavailableClient;
  return createAnthropicClient({ apiKey: env.ANTHROPIC_API_KEY });
}

/** What get_balance says about top-ups: live when a top-up method can run, "test mode" on test USDC or PayPal sandbox. */
function topUpsLabel(env: Env): TopUpsState {
  return topUpsOpen(parsePayments(env)).state;
}

function bearerOf(request: Request): string | null {
  const h = request.headers.get("authorization");
  if (!h) return null;
  const m = /^Bearer[ \t]+(\S+)[ \t]*$/i.exec(h);
  return m ? m[1]! : null;
}

// Keys that could still be in a body after every other guard: our own two shapes, in any case, and the bearer itself.
const KEY_TEXT = /\b(?:ssk|sak)_[0-9a-z]{20,}/gi;

function stripKeys(body: string, bearer: string | null): string {
  let out = body.replace(KEY_TEXT, "[redacted]");
  if (bearer && bearer.length >= 8) out = out.split(bearer).join("[redacted]");
  return out;
}

/**
 * The SDK answers an input that breaks the schema with a bare `isError` text of its own. Swap it for the coded tool error
 * of design 8.2 (`invalid_input`, charged_micro 0), so every error has the same shape and none repeats the input (P34, P13).
 */
function codedInvalidInput(body: string): string {
  const fix = (json: string): string => {
    try {
      const msg = JSON.parse(json) as { result?: { isError?: boolean; structuredContent?: unknown; content?: unknown } };
      if (!msg.result?.isError || msg.result.structuredContent !== undefined) return json;
      const e = toResult(toolError("invalid_input"));
      msg.result = { ...msg.result, ...e };
      return JSON.stringify(msg);
    } catch {
      return json;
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
    content: [{ type: "text" as const, text: o.text }],
    structuredContent: o.structured,
    ...(o.isError ? { isError: true } : {})
  };
}

/** Build the server for one request. Everything a tool needs is closed over; no state outlives the request. */
function buildServer(deps: ToolDeps): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION }, { instructions: KEY_SERVER_INSTRUCTIONS });

  // A handler never throws into the client: a failure is a tool error with no charge and no detail.
  const guarded = async (name: string, run: () => Promise<ToolOutput>) => {
    try {
      return toResult(await run());
    } catch (e) {
      log("mcp.tool_failed", { tool: name, error: e instanceof Error ? e.name : "unknown" });
      return toResult(toolError("answer_failed"));
    }
  };

  server.registerTool(
    "search_souls",
    {
      title: "Search souls",
      description: SEARCH_SOULS_DESCRIPTION,
      inputSchema: SearchSoulsInput,
      outputSchema: SearchSoulsOutput,
      annotations: ANNOTATIONS.search_souls
    },
    (args: z.infer<typeof SearchSoulsInput>) => guarded("search_souls", () => searchSouls(deps, args))
  );

  server.registerTool(
    "ask_soul",
    {
      title: "Ask a soul",
      description: ASK_SOUL_FULL_DESCRIPTION,
      inputSchema: AskSoulInput,
      outputSchema: AskSoulOutput,
      annotations: ANNOTATIONS.ask_soul
    },
    (args: z.infer<typeof AskSoulInput>, ctx) => {
      // Design 6.4: ask the person only when the client declared elicitation and this request can carry a server request.
      // A stateless POST usually cannot (the capabilities arrive in `initialize`, which this request never saw), so this
      // stays off there and `needs_context` carries the feature. Task 3.3 tests the stateful case.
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
      return guarded("ask_soul", () => askSoulTool({ ...deps, elicit }, args));
    }
  );

  server.registerTool(
    "get_balance",
    {
      title: "Get balance",
      description: GET_BALANCE_DESCRIPTION,
      inputSchema: GetBalanceInput,
      outputSchema: GetBalanceOutput,
      annotations: ANNOTATIONS.get_balance
    },
    () => guarded("get_balance", () => getBalance(deps))
  );

  server.registerTool(
    "rate_answer",
    {
      title: "Rate an answer",
      description: RATE_ANSWER_DESCRIPTION,
      inputSchema: RateAnswerInput,
      outputSchema: RateAnswerOutput,
      annotations: ANNOTATIONS.rate_answer
    },
    (args: z.infer<typeof RateAnswerInput>) => guarded("rate_answer", () => rateAnswer(deps, args))
  );

  // The seller tools (seller-tools.ts): the soul belongs to this key, so they exist only where a key is known.
  if (deps.seller) {
    server.registerTool(
      "get_seller_prompt",
      {
        title: "Get the seller prompt",
        description: GET_SELLER_PROMPT_DESCRIPTION,
        inputSchema: GetSellerPromptInput,
        outputSchema: GetSellerPromptOutput,
        annotations: ANNOTATIONS.get_seller_prompt
      },
      () => guarded("get_seller_prompt", () => getSellerPrompt(deps))
    );

    server.registerTool(
      "upload_soul",
      {
        title: "Upload a soul",
        description: UPLOAD_SOUL_DESCRIPTION,
        inputSchema: UploadSoulInput,
        outputSchema: UploadSoulOutput,
        annotations: ANNOTATIONS.upload_soul
      },
      (args: z.infer<typeof UploadSoulInput>) => guarded("upload_soul", () => uploadSoul(deps, args))
    );

    server.registerTool(
      "list_my_souls",
      {
        title: "List my souls",
        description: LIST_MY_SOULS_DESCRIPTION,
        inputSchema: ListMySoulsInput,
        outputSchema: ListMySoulsOutput,
        annotations: ANNOTATIONS.list_my_souls
      },
      () => guarded("list_my_souls", () => listMySouls(deps))
    );

    server.registerTool(
      "publish_soul_version",
      {
        title: "Make a draft live",
        description: PUBLISH_SOUL_VERSION_DESCRIPTION,
        inputSchema: PublishSoulVersionInput,
        outputSchema: PublishSoulVersionOutput,
        annotations: ANNOTATIONS.publish_soul_version
      },
      (args: z.infer<typeof PublishSoulVersionInput>) => guarded("publish_soul_version", () => publishSoulVersion(deps, args))
    );

    server.registerTool(
      "delete_soul",
      {
        title: "Delete a soul",
        description: DELETE_SOUL_DESCRIPTION,
        inputSchema: DeleteSoulInput,
        outputSchema: DeleteSoulOutput,
        annotations: ANNOTATIONS.delete_soul
      },
      (args: z.infer<typeof DeleteSoulInput>) => guarded("delete_soul", () => deleteMySoul(deps, args))
    );
  }

  return server;
}

export async function handleMcp(request: Request, env: Env, ctx: Ctx, options: McpOptions = {}): Promise<Response> {
  const { pathname } = new URL(request.url);

  // The wallet door: paid per answer with x402, no API key (src/mcp/x402-door.ts). 503 payments_off until configured.
  if (pathname === "/x402/mcp" || pathname.startsWith("/x402/mcp/")) {
    return handleX402Mcp(request, env, ctx, { client: options.client, now: options.now });
  }
  if (pathname !== "/mcp") return refuse(404, "not_found", "There is nothing at this address. Nothing was charged. Use /mcp.");

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { Allow: "POST, OPTIONS", "Cache-Control": "no-store" } });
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

  // P14: nothing runs before the bearer is a live API key, or a key door token that stands for one (design 8.5).
  // A value that starts with `sak_` is looked up as an API key; anything else is asked of the key door.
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
      // The door's storage did not answer. Closed, not open: nothing runs.
      log("mcp.door_failed", { error: e instanceof Error ? e.name : "unknown" });
      return refuse(503, "not_live", "The server is not ready. Nothing was charged. Try again in a minute.", { "Retry-After": "60" });
    }
  }
  if (!keyId) {
    // With the door open the challenge names its metadata, so an agent that cannot send a key finds the door.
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
      // One source for the seller prompt: the file the site build copies to /sell-your-soul.md.
      readPrompt: async () => {
        try {
          const res = await env.ASSETS.fetch(new Request(new URL("/sell-your-soul.md", request.url)));
          if (!res.ok) return null;
          const text = await res.text();
          return text.trim() === "" ? null : text;
        } catch {
          return null;
        }
      }
    },
    waitUntil: (p) => ctx.waitUntil(p),
    now: options.now,
    originNet: await originNet(env.IP_SALT ?? "", request.headers.get("CF-Connecting-IP") ?? request.headers.get("X-Real-IP") ?? "local").catch(() => undefined)
  };

  const handler = createMcpHandler(() => buildServer(deps), {
    route: "/mcp",
    corsOptions: false,
    onerror: (e) => log("mcp.error", { error: e.name })
  });
  const response = await handler(request, env, ctx as ExecutionContext);

  // P13, last line of defence: no key-shaped text leaves in any body, whatever put it there.
  const type = response.headers.get("content-type") ?? "";
  if (!/json|text/.test(type)) return response;
  const body = stripKeys(codedInvalidInput(await response.text()), bearer);
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.set("Cache-Control", "no-store");
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}
