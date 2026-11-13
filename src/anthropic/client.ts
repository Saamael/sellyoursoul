// Minimal Anthropic client: fetch only, no SDK.
// The key lives in this closure and travels in one request header. It is never put in an error,
// a result, a log line or a URL. Errors hold a status, a class and a request id, nothing else.

import { AnthropicError } from "./errors.ts";
import type { ErrorKind } from "./errors.ts";
import type { MessagesRequest } from "./prompt.ts";
import type { Usage } from "./cost.ts";

export interface ClientConfig {
  apiKey: string;
  baseUrl?: string;
  /** Header `anthropic-version`. */
  version?: string;
  fetch?: typeof fetch;
  /** Whole-call limit for non-streaming calls and `count_tokens`. Default 60 s. */
  timeoutMs?: number;
  /** Whole-call limit for streaming calls. Default 120 s. */
  streamTimeoutMs?: number;
  /** Retries after the first try, for 429 and 529 only. Default 3. */
  maxRetries?: number;
  /** Injected in tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Injected in tests. Returns a number in [0, 1). */
  random?: () => number;
}

export interface RateLimitInfo {
  requests_remaining: number | null;
  input_tokens_remaining: number | null;
  output_tokens_remaining: number | null;
  input_tokens_limit: number | null;
  output_tokens_limit: number | null;
}

export interface CallMeta {
  requestId: string | null;
  attempts: number;
  totalMs: number;
  rateLimit: RateLimitInfo;
}

export interface MessageResult extends CallMeta {
  text: string;
  stopReason: string | null;
  usage: Usage;
  /** Whole response body, minus nothing. Holds model output, so never log it. */
  message: Record<string, unknown>;
}

export interface StreamResult extends CallMeta {
  text: string;
  stopReason: string | null;
  usage: Usage;
  /** Time to the first event of any kind (message_start). */
  firstEventMs: number | null;
  /** Time to the first text delta. For structured output this is the first piece of the JSON. */
  ttftMs: number | null;
  textDeltas: number;
  /** Characters in each text delta, in order. Shows how the JSON arrives. */
  deltaSizes: number[];
  eventCounts: Record<string, number>;
}

export interface StreamOptions {
  onText?: (delta: string) => void;
}

export interface CountResult extends CallMeta {
  inputTokens: number;
}

export interface AnthropicClient {
  message(req: MessagesRequest): Promise<MessageResult>;
  stream(req: MessagesRequest, opts?: StreamOptions): Promise<StreamResult>;
  countTokens(req: { model: string; messages: unknown[]; system?: unknown }): Promise<CountResult>;
}

const DEFAULT_BASE = "https://api.anthropic.com";
const DEFAULT_VERSION = "2023-06-01";
const MAX_RETRY_WAIT_MS = 60_000;
const ERROR_BODY_CAP = 8192;

function num(h: Headers, name: string): number | null {
  const v = h.get(name);
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function rateLimitOf(h: Headers): RateLimitInfo {
  return {
    requests_remaining: num(h, "anthropic-ratelimit-requests-remaining"),
    input_tokens_remaining: num(h, "anthropic-ratelimit-input-tokens-remaining"),
    output_tokens_remaining: num(h, "anthropic-ratelimit-output-tokens-remaining"),
    input_tokens_limit: num(h, "anthropic-ratelimit-input-tokens-limit"),
    output_tokens_limit: num(h, "anthropic-ratelimit-output-tokens-limit")
  };
}

function kindOf(status: number, apiType: string | null, apiCode: string | null): ErrorKind {
  if (status === 429) return apiCode === "enforced_spend_limit_reached" ? "spend_cap" : "rate_limited";
  if (status === 529) return "overloaded";
  if (status === 401) return "auth";
  if (status === 402) return "billing";
  if (status === 403) return "permission";
  if (status === 404) return "not_found";
  if (status === 413) return "too_large";
  if (status === 504 || apiType === "timeout_error") return "timeout";
  if (status >= 500) return "server";
  return "bad_request";
}

function retryAfterOf(h: Headers): number | null {
  const raw = h.get("retry-after");
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function netCodeOf(e: unknown): string | null {
  if (typeof e === "object" && e !== null) {
    const code = (e as { code?: unknown }).code ?? (e as { cause?: { code?: unknown } }).cause?.code;
    if (typeof code === "string" && /^[A-Z0-9_]{2,40}$/.test(code)) return code;
  }
  return null;
}

export function createAnthropicClient(cfg: ClientConfig): AnthropicClient {
  const apiKey = cfg.apiKey;
  if (typeof apiKey !== "string" || apiKey.length < 8) {
    throw new AnthropicError({ kind: "auth" });
  }
  const base = (cfg.baseUrl ?? DEFAULT_BASE).replace(/\/+$/, "");
  const version = cfg.version ?? DEFAULT_VERSION;
  const doFetch = cfg.fetch ?? fetch;
  const timeoutMs = cfg.timeoutMs ?? 60_000;
  const streamTimeoutMs = cfg.streamTimeoutMs ?? 120_000;
  const maxRetries = cfg.maxRetries ?? 3;
  const sleep = cfg.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const random = cfg.random ?? Math.random;

  function fail(init: ConstructorParameters<typeof AnthropicError>[0]): AnthropicError {
    return new AnthropicError(init, apiKey);
  }

  interface Sent {
    res: Response;
    attempts: number;
    start: number;
    finish: () => void;
  }

  async function send(path: string, body: unknown, limitMs: number): Promise<Sent> {
    const start = performance.now();
    const payload = JSON.stringify(body);
    for (let attempt = 1; ; attempt++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), limitMs);
      const finish = () => clearTimeout(timer);
      let res: Response;
      try {
        res = await doFetch(base + path, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": version
          },
          body: payload,
          signal: ctl.signal
        });
      } catch (e) {
        finish();
        if (ctl.signal.aborted) throw fail({ kind: "timeout", attempts: attempt });
        throw fail({ kind: "network", attempts: attempt, netCode: netCodeOf(e) });
      }
      if (res.ok) return { res, attempts: attempt, start, finish };

      // Error response. Read a capped body for the error class only; never keep the text.
      let apiType: string | null = null;
      let apiCode: string | null = null;
      try {
        const raw = (await res.text()).slice(0, ERROR_BODY_CAP);
        const parsed = JSON.parse(raw) as { error?: { type?: unknown; details?: { error_code?: unknown } } };
        if (typeof parsed.error?.type === "string") apiType = parsed.error.type;
        if (typeof parsed.error?.details?.error_code === "string") apiCode = parsed.error.details.error_code;
      } catch {
        // body was not JSON; the status is enough
      }
      finish();
      const kind = kindOf(res.status, apiType, apiCode);
      const retryAfterSec = retryAfterOf(res.headers);
      const requestId = res.headers.get("request-id");
      const retryable = (kind === "rate_limited" || kind === "overloaded") && attempt <= maxRetries;
      if (!retryable) {
        throw fail({ kind, status: res.status, apiErrorType: apiType, requestId, retryAfterSec, attempts: attempt });
      }
      const backoff = Math.min(8000, 500 * 2 ** (attempt - 1)) * (0.75 + random() * 0.5);
      const wait = Math.min(MAX_RETRY_WAIT_MS, Math.max(backoff, (retryAfterSec ?? 0) * 1000));
      await sleep(Math.ceil(wait));
    }
  }

  function textOf(message: Record<string, unknown>): string {
    const content = message.content;
    if (!Array.isArray(content)) return "";
    return content
      .filter((b): b is { type: string; text: string } => b?.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("");
  }

  async function message(req: MessagesRequest): Promise<MessageResult> {
    const { stream: _ignored, ...rest } = req;
    const sent = await send("/v1/messages", rest, timeoutMs);
    let json: Record<string, unknown>;
    try {
      json = (await sent.res.json()) as Record<string, unknown>;
    } catch {
      sent.finish();
      throw fail({ kind: "protocol", requestId: sent.res.headers.get("request-id"), attempts: sent.attempts });
    }
    sent.finish();
    return {
      text: textOf(json),
      stopReason: typeof json.stop_reason === "string" ? json.stop_reason : null,
      usage: (json.usage ?? {}) as Usage,
      message: json,
      requestId: sent.res.headers.get("request-id"),
      attempts: sent.attempts,
      totalMs: performance.now() - sent.start,
      rateLimit: rateLimitOf(sent.res.headers)
    };
  }

  async function stream(req: MessagesRequest, opts: StreamOptions = {}): Promise<StreamResult> {
    const sent = await send("/v1/messages", { ...req, stream: true }, streamTimeoutMs);
    const requestId = sent.res.headers.get("request-id");
    const out: StreamResult = {
      text: "",
      stopReason: null,
      usage: {},
      firstEventMs: null,
      ttftMs: null,
      textDeltas: 0,
      deltaSizes: [],
      eventCounts: {},
      requestId,
      attempts: sent.attempts,
      totalMs: 0,
      rateLimit: rateLimitOf(sent.res.headers)
    };
    if (!sent.res.body) {
      sent.finish();
      throw fail({ kind: "protocol", requestId, attempts: sent.attempts });
    }

    const handle = (event: string, data: string) => {
      let obj: Record<string, any>;
      try {
        obj = JSON.parse(data);
      } catch {
        throw fail({ kind: "protocol", requestId, attempts: sent.attempts });
      }
      const type = typeof obj.type === "string" ? obj.type : event;
      out.eventCounts[type] = (out.eventCounts[type] ?? 0) + 1;
      if (out.firstEventMs === null && type !== "ping") out.firstEventMs = performance.now() - sent.start;
      if (type === "message_start") {
        Object.assign(out.usage, obj.message?.usage ?? {});
      } else if (type === "content_block_delta") {
        const d = obj.delta;
        if (d?.type === "text_delta" && typeof d.text === "string") {
          if (out.ttftMs === null) out.ttftMs = performance.now() - sent.start;
          out.text += d.text;
          out.textDeltas++;
          out.deltaSizes.push(d.text.length);
          opts.onText?.(d.text);
        }
      } else if (type === "message_delta") {
        if (typeof obj.delta?.stop_reason === "string") out.stopReason = obj.delta.stop_reason;
        Object.assign(out.usage, obj.usage ?? {});
      } else if (type === "error") {
        const apiType = typeof obj.error?.type === "string" ? obj.error.type : null;
        throw fail({
          kind: apiType === "overloaded_error" ? "overloaded" : "stream",
          apiErrorType: apiType,
          requestId,
          attempts: sent.attempts
        });
      }
    };

    try {
      const reader = sent.res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true }).replace(/\r\n?/g, "\n");
        let cut: number;
        while ((cut = buf.indexOf("\n\n")) !== -1) {
          const raw = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          let event = "";
          const data: string[] = [];
          for (const line of raw.split("\n")) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
          }
          if (data.length > 0) handle(event, data.join("\n"));
        }
      }
    } catch (e) {
      sent.finish();
      if (e instanceof AnthropicError) throw e;
      throw fail({ kind: "stream", requestId, attempts: sent.attempts, netCode: netCodeOf(e) });
    }
    sent.finish();
    if (out.stopReason === null) throw fail({ kind: "stream", requestId, attempts: sent.attempts });
    out.totalMs = performance.now() - sent.start;
    return out;
  }

  async function countTokens(req: { model: string; messages: unknown[]; system?: unknown }): Promise<CountResult> {
    const sent = await send("/v1/messages/count_tokens", req, timeoutMs);
    let json: { input_tokens?: unknown };
    try {
      json = (await sent.res.json()) as { input_tokens?: unknown };
    } catch {
      sent.finish();
      throw fail({ kind: "protocol", requestId: sent.res.headers.get("request-id"), attempts: sent.attempts });
    }
    sent.finish();
    if (typeof json.input_tokens !== "number" || !Number.isSafeInteger(json.input_tokens)) {
      throw fail({ kind: "protocol", requestId: sent.res.headers.get("request-id"), attempts: sent.attempts });
    }
    return {
      inputTokens: json.input_tokens,
      requestId: sent.res.headers.get("request-id"),
      attempts: sent.attempts,
      totalMs: performance.now() - sent.start,
      rateLimit: rateLimitOf(sent.res.headers)
    };
  }

  return { message, stream, countTokens };
}
