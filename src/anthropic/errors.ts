// Typed errors for the Anthropic layer.
// Rule: an error never holds the API key, request or response headers, request bodies,
// or the API's own message text. Messages are fixed strings plus a status and an error class.

export type ErrorKind =
  | "bad_request"
  | "auth"
  | "billing"
  | "permission"
  | "not_found"
  | "too_large"
  | "rate_limited"
  | "spend_cap"
  | "overloaded"
  | "server"
  | "timeout"
  | "network"
  | "stream"
  | "protocol";

export interface AnthropicErrorInit {
  kind: ErrorKind;
  status?: number | null;
  requestId?: string | null;
  apiErrorType?: string | null;
  retryAfterSec?: number | null;
  attempts?: number;
  /** Short machine code from the runtime, for example ECONNRESET. Never free text. */
  netCode?: string | null;
}

const NEXT_STEP: Record<ErrorKind, string> = {
  bad_request: "Nothing was stored. Check the request shape.",
  auth: "The key was not logged. Check that the key is set and still active.",
  billing: "Nothing was stored. Check billing for the Anthropic organisation.",
  permission: "Nothing was stored. Check that the key may use this model.",
  not_found: "Nothing was stored. Check the model id and the path.",
  too_large: "Nothing was stored. Send a smaller request.",
  rate_limited: "Nothing was stored. Wait, then try again.",
  spend_cap: "Nothing was stored. The monthly spend cap is reached. Raise it or wait for the next month.",
  overloaded: "Nothing was stored. Try again in a minute.",
  server: "Nothing was stored. Try again in a minute.",
  timeout: "Nothing was stored. Try again.",
  network: "Nothing was stored. Try again.",
  stream: "The answer was cut off. Nothing was released. Try again.",
  protocol: "Nothing was stored. The reply was not in the expected shape."
};

const WHAT: Record<ErrorKind, string> = {
  bad_request: "Anthropic refused the request",
  auth: "Anthropic did not accept the key",
  billing: "Anthropic reported a billing problem",
  permission: "Anthropic refused access to this resource",
  not_found: "Anthropic could not find the resource",
  too_large: "The request was too large",
  rate_limited: "Anthropic rate-limited the request",
  spend_cap: "Anthropic paused the organisation at its spend cap",
  overloaded: "Anthropic is overloaded",
  server: "Anthropic had an internal error",
  timeout: "The call to Anthropic timed out",
  network: "The call to Anthropic could not connect",
  stream: "The stream from Anthropic broke",
  protocol: "Anthropic sent an unexpected reply"
};

/** Remove every 8-character piece of the key from the text. A last line of defence. */
export function scrubKey(text: string, key: string): string {
  if (key.length < 8) return text;
  let out = text;
  for (let i = 0; i + 8 <= key.length; i++) {
    const piece = key.slice(i, i + 8);
    if (out.includes(piece)) out = out.split(piece).join("[removed]");
  }
  return out;
}

function safeToken(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[A-Za-z0-9_.\-]{1,64}$/.test(value) ? value : null;
}

export class AnthropicError extends Error {
  kind: ErrorKind;
  status: number | null;
  requestId: string | null;
  apiErrorType: string | null;
  retryAfterSec: number | null;
  attempts: number;
  netCode: string | null;

  constructor(init: AnthropicErrorInit, key?: string) {
    const status = init.status ?? null;
    const apiErrorType = safeToken(init.apiErrorType);
    const requestId = safeToken(init.requestId);
    const netCode = safeToken(init.netCode);
    const parts = [WHAT[init.kind]];
    if (status !== null) parts.push(`(HTTP ${status}${apiErrorType ? ", " + apiErrorType : ""})`);
    let message = `${parts.join(" ")}. ${NEXT_STEP[init.kind]}`;
    if (key) message = scrubKey(message, key);
    super(message);
    this.name = "AnthropicError";
    this.kind = init.kind;
    this.status = status;
    this.requestId = requestId;
    this.apiErrorType = apiErrorType;
    this.retryAfterSec = init.retryAfterSec ?? null;
    this.attempts = init.attempts ?? 1;
    this.netCode = netCode;
  }

  /** Safe to log: ids, classes and counts only. */
  toLog(): Record<string, unknown> {
    return {
      kind: this.kind,
      status: this.status,
      request_id: this.requestId,
      api_error_type: this.apiErrorType,
      retry_after_s: this.retryAfterSec,
      attempts: this.attempts,
      net_code: this.netCode
    };
  }
}
