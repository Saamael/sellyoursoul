// Input validators. Size caps come first, then shape. A failure names the field, never the value.

import { containsSecret } from '../scrub/index.ts';
import { errorResponse } from './respond.ts';

export type Result<T> = { ok: true; value: T } | { ok: false; field: string };
export type Schema<T> = (v: unknown, path: string) => Result<T>;

const enc = new TextEncoder();
export const byteLength = (s: string): number => enc.encode(s).length;

const fail = (field: string): { ok: false; field: string } => ({ ok: false, field });
const ok = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });

export interface StringRules {
  minBytes?: number;
  maxBytes: number;
  pattern?: RegExp;
}

export function string(rules: StringRules): Schema<string> {
  return (v, path) => {
    if (typeof v !== 'string') return fail(path);
    // Size first. A string over the cap is never inspected further.
    if (v.length > rules.maxBytes) return fail(path);
    const n = byteLength(v);
    if (n > rules.maxBytes || n < (rules.minBytes ?? 0)) return fail(path);
    if (rules.pattern && !rules.pattern.test(v)) return fail(path);
    return ok(v);
  };
}

export function integer(min: number, max: number): Schema<number> {
  return (v, path) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max ? ok(v) : fail(path));
}

export function boolean(): Schema<boolean> {
  return (v, path) => (typeof v === 'boolean' ? ok(v) : fail(path));
}

export function oneOf<T extends string>(...values: T[]): Schema<T> {
  return (v, path) => (typeof v === 'string' && (values as string[]).includes(v) ? ok(v as T) : fail(path));
}

export function optional<T>(s: Schema<T>): Schema<T | undefined> {
  return (v, path) => (v === undefined ? ok(undefined) : s(v, path));
}

export function array<T>(item: Schema<T>, maxItems: number): Schema<T[]> {
  return (v, path) => {
    if (!Array.isArray(v) || v.length > maxItems) return fail(path);
    const out: T[] = [];
    for (let i = 0; i < v.length; i++) {
      const r = item(v[i], `${path}[${i}]`);
      if (!r.ok) return r;
      out.push(r.value);
    }
    return ok(out);
  };
}

export interface RecordRules {
  maxKeys: number;
  /** Cap on the whole record, counted as the bytes of its JSON form. */
  maxBytes: number;
  keyPattern: RegExp;
  value: Schema<string>;
}

/** A string-to-string record (for example intake context). Key names are never echoed in a failure. */
export function stringRecord(rules: RecordRules): Schema<Record<string, string>> {
  return (v, path) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(path);
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length > rules.maxKeys) return fail(path);
    let total = 0;
    const out: Record<string, string> = Object.create(null) as Record<string, string>;
    for (const [k, val] of entries) {
      if (k.length > 64 || !rules.keyPattern.test(k)) return fail(path);
      const r = rules.value(val, path);
      if (!r.ok) return r;
      total += byteLength(k) + byteLength(r.value) + 6;
      if (total > rules.maxBytes) return fail(path);
      out[k] = r.value;
    }
    return ok(out);
  };
}

type Shape = Record<string, Schema<unknown>>;
type Infer<S extends Shape> = { [K in keyof S]: S[K] extends Schema<infer T> ? T : never };

/** An object with known keys only. Unknown keys fail. Optional fields come back as undefined. */
export function object<S extends Shape>(shape: S): Schema<Infer<S>> {
  return (v, path) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(path);
    const input = v as Record<string, unknown>;
    for (const k of Object.keys(input)) if (!Object.prototype.hasOwnProperty.call(shape, k)) return fail(path);
    const out: Record<string, unknown> = {};
    for (const [k, schema] of Object.entries(shape)) {
      const r = schema(input[k], path ? `${path}.${k}` : k);
      if (!r.ok) return r;
      if (r.value !== undefined) out[k] = r.value;
    }
    return ok(out as Infer<S>);
  };
}

export type BodyResult = { ok: true; value: unknown } | { ok: false; reason: 'too_big' | 'bad_json' };

/** Reads at most `maxBytes` of the body (checks Content-Length first, then counts), then parses JSON. */
export async function readJsonBody(request: Request, maxBytes: number): Promise<BodyResult> {
  const declared = request.headers.get('content-length');
  if (declared !== null && Number(declared) > maxBytes) return { ok: false, reason: 'too_big' };
  if (!request.body) return { ok: false, reason: 'bad_json' };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return { ok: false, reason: 'too_big' };
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.byteLength;
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(all)) };
  } catch {
    return { ok: false, reason: 'bad_json' };
  }
}

/**
 * The body as text, exactly as sent, or null when it is missing, over `maxBytes` or not UTF-8. For webhooks whose
 * signature covers the raw bytes: parse the JSON only after the signature checks out.
 */
export async function readRawBody(request: Request, maxBytes: number): Promise<string | null> {
  const declared = request.headers.get('content-length');
  if (declared !== null && Number(declared) > maxBytes) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.byteLength;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(all);
  } catch {
    return null;
  }
}

/** Reads, caps and validates a JSON body. On failure `response` is ready to return. */
export async function parseBody<T>(
  request: Request,
  maxBytes: number,
  schema: Schema<T>,
): Promise<{ ok: true; value: T } | { ok: false; response: Response }> {
  const body = await readJsonBody(request, maxBytes);
  if (!body.ok) return { ok: false, response: errorResponse('invalid_input', { extra: { field: '(body)' } }) };
  const r = schema(body.value, '');
  if (!r.ok) return { ok: false, response: errorResponse('invalid_input', { extra: { field: r.field || '(body)' } }) };
  return { ok: true, value: r.value };
}

/** A question or context value that looks like it holds a key. Used before any model call. */
export function looksLikeKey(...texts: Array<string | undefined>): boolean {
  return texts.some((t) => t !== undefined && containsSecret(t));
}
