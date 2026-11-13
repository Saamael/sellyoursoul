// A stub AnthropicClient for tests (MODEL_STUB=1). No network. Outcomes are scripted in order.
// Pure TypeScript: node --test and workerd tests can both import it.
import type { AnthropicClient, CountResult, MessageResult, StreamOptions, StreamResult } from "../../../src/anthropic/client.ts";
import { AnthropicError } from "../../../src/anthropic/errors.ts";
import type { ErrorKind } from "../../../src/anthropic/errors.ts";
import type { Usage } from "../../../src/anthropic/cost.ts";
import type { MessagesRequest } from "../../../src/anthropic/prompt.ts";

export interface StubReply {
  /** Model text. For structured output this is the JSON string. */
  text: string;
  usage?: Usage;
  stopReason?: string;
  /** Pieces for streaming. Default: the whole text in one piece. */
  deltas?: string[];
  firstTokenMs?: number;
  totalMs?: number;
}
export interface StubFailure {
  error: ErrorKind;
  status?: number;
}
export type StubOutcome = StubReply | StubFailure;

export interface StubCall {
  method: "message" | "stream" | "countTokens";
  model: string;
}

export interface StubClient extends AnthropicClient {
  /** Every call so far: method and model only. Prompts are not kept. */
  readonly calls: StubCall[];
  /** Outcomes not used yet. */
  readonly remaining: number;
  /** Add outcomes to the end of the script. */
  push(...outcomes: StubOutcome[]): void;
}

export const DEFAULT_USAGE: Usage = { input_tokens: 1000, output_tokens: 200 };

function isFailure(o: StubOutcome): o is StubFailure {
  return "error" in o;
}

const NO_LIMITS = {
  requests_remaining: null,
  input_tokens_remaining: null,
  output_tokens_remaining: null,
  input_tokens_limit: null,
  output_tokens_limit: null
};

/** `script` is used in order. A call with no outcome left throws, so a test never passes by accident. */
export function createStubClient(script: StubOutcome[] = []): StubClient {
  const queue = [...script];
  const calls: StubCall[] = [];

  function next(method: StubCall["method"], model: string): StubReply {
    calls.push({ method, model });
    const o = queue.shift();
    if (!o) throw new Error(`stub client: no outcome scripted for call ${calls.length} (${method})`);
    if (isFailure(o)) throw new AnthropicError({ kind: o.error, status: o.status ?? null, attempts: 1 });
    return o;
  }

  function meta(totalMs: number) {
    return { requestId: "req_stub", attempts: 1, totalMs, rateLimit: NO_LIMITS };
  }

  return {
    calls,
    get remaining() {
      return queue.length;
    },
    push(...outcomes) {
      queue.push(...outcomes);
    },
    async message(req: MessagesRequest): Promise<MessageResult> {
      const o = next("message", req.model);
      const usage = o.usage ?? DEFAULT_USAGE;
      return {
        text: o.text,
        stopReason: o.stopReason ?? "end_turn",
        usage,
        message: { content: [{ type: "text", text: o.text }], usage },
        ...meta(o.totalMs ?? 1)
      };
    },
    async stream(req: MessagesRequest, opts: StreamOptions = {}): Promise<StreamResult> {
      const o = next("stream", req.model);
      const deltas = o.deltas ?? [o.text];
      for (const d of deltas) opts.onText?.(d);
      return {
        text: deltas.join(""),
        stopReason: o.stopReason ?? "end_turn",
        usage: o.usage ?? DEFAULT_USAGE,
        firstEventMs: o.firstTokenMs ?? 1,
        ttftMs: o.firstTokenMs ?? 1,
        textDeltas: deltas.length,
        deltaSizes: deltas.map((d) => d.length),
        eventCounts: {},
        ...meta(o.totalMs ?? 1)
      };
    },
    async countTokens(req): Promise<CountResult> {
      calls.push({ method: "countTokens", model: req.model });
      return { inputTokens: 1000, ...meta(1) };
    }
  };
}

/** True when the Worker should use the stub instead of calling Anthropic. */
export function modelStubOn(env: { MODEL_STUB?: string }): boolean {
  return env.MODEL_STUB === "1";
}
