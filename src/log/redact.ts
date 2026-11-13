// The one logger. Logs hold ids, counts, classes, line numbers, token counts and costs.
// They never hold soul text, questions, answers, keys, matched secrets, headers, bodies or IPs.
// This is the only file in src/ that calls console.log (a test greps for the rest).

import { containsSecret } from '../scrub/index.ts';

export type LogValue = string | number | boolean | null | undefined | Array<string | number | boolean | null>;
export type LogFields = Record<string, LogValue>;

// Field names that carry request data. Dropped whatever their value.
const FORBIDDEN_FIELD =
  /^(?:authorization|cookie|set-cookie|headers?|body|payload|ip|cf-connecting-ip|x-forwarded-for|query|question|context|history|answer|text|soul|content|prompt|message|note|notes|key|api_?key|soul_?key|secret|token|password|pepper)$/i;

const EVENT_RE = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;
export const MAX_STRING = 80;

export const REDACTED = '[redacted]';
export const OMITTED = '[omitted]';

/** A string that is safe to log: short, and with no secret in it. */
export function redactString(s: string): string {
  if (s.length > MAX_STRING) return `[omitted ${s.length} characters]`;
  if (containsSecret(s)) return REDACTED;
  // Ids, classes, model names and codes have no spaces. Anything that reads as prose could be
  // a question, an answer or soul text, so it is not logged.
  if (/\s/.test(s)) return OMITTED;
  return s;
}

function redactValue(v: LogValue): LogValue {
  if (typeof v === 'string') return redactString(v);
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => (typeof x === 'string' ? redactString(x) : typeof x === 'number' && !Number.isFinite(x) ? null : x));
  if (v === null || typeof v === 'boolean' || v === undefined) return v;
  return OMITTED; // objects and anything else
}

// A starter edition number is not secret, but it is never logged beside a key, key hash or
// key handle (security.md, P61), so the two can't be joined from logs.
const KEY_LINKED_FIELD = /key|handle|hash/i;
const KEY_LINKED_VALUE = /^(?:key_|buyer:|free:)/;

export function redact(fields: LogFields): Record<string, LogValue> {
  const out: Record<string, LogValue> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!/^[A-Za-z0-9_.-]{1,40}$/.test(k) || FORBIDDEN_FIELD.test(k)) continue;
    out[k] = redactValue(v);
  }
  if ('edition' in out) {
    const linked = Object.entries(out).some(
      ([k, v]) => k !== 'edition' && (KEY_LINKED_FIELD.test(k) || (typeof v === 'string' && KEY_LINKED_VALUE.test(v)))
    );
    if (linked) delete out.edition;
  }
  return out;
}

export type Sink = (line: string) => void;
let sink: Sink = (line) => console.log(line);

/** For tests: capture lines. Returns a function that restores the previous sink. */
export function setSink(next: Sink): () => void {
  const prev = sink;
  sink = next;
  return () => {
    sink = prev;
  };
}

export function log(event: string, fields: LogFields = {}): void {
  const name = EVENT_RE.test(event) ? event : 'bad_event';
  const line = JSON.stringify({ ...redact(fields), event: name, ts: Date.now() });
  sink(line);
}
