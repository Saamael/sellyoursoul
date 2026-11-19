// JSON responders with the security headers of src/index.ts. Keep SECURITY_HEADERS in step with
// scripts/_headers (static pages). The owner of src/index.ts can import this copy.

import { errorBody, ERRORS, type ErrorCode, type ErrorOptions } from './errors.ts';

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-src https://challenges.cloudflare.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};

export const JSON_TYPE = 'application/json; charset=utf-8';
export const NDJSON_TYPE = 'application/x-ndjson; charset=utf-8';

export function baseHeaders(contentType: string, extra?: HeadersInit): Headers {
  const h = new Headers(extra);
  h.set('Content-Type', contentType);
  h.set('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  return h;
}

export function json(data: unknown, status = 200, extra?: HeadersInit): Response {
  return new Response(JSON.stringify(data), { status, headers: baseHeaders(JSON_TYPE, extra) });
}

const RETRY_AFTER: Partial<Record<ErrorCode, string>> = {
  rate_limited: '60',
  scan_unavailable: '60',
};

export function errorResponse(code: ErrorCode, opts: ErrorOptions = {}, extra?: HeadersInit): Response {
  const h = new Headers(extra);
  const retry = RETRY_AFTER[code];
  if (retry && !h.has('Retry-After')) h.set('Retry-After', retry);
  return json(errorBody(code, opts), ERRORS[code].status, h);
}
