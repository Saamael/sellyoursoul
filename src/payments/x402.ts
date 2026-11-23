// x402 v2, `exact` scheme on EVM with EIP-3009 (USDC `transferWithAuthorization`). Spec: github.com/coinbase/x402,
// specs/x402-specification-v2.md, transports-v2/http.md and mcp.md, schemes/exact/scheme_exact_evm.md.
// x402 v1 is taken too, over HTTP only, because many deployed clients still speak it (x402-fetch, x402-axios, the
// Python x402 package before v2): its challenge has `maxAmountRequired`, a network name ("base") and the resource in
// each requirement; the payment comes in X-PAYMENT and the settlement goes back in X-PAYMENT-RESPONSE. Both versions
// carry the same EIP-3009 authorization, so the local checks below are shared.
//
// This file holds the protocol shapes, the header codec, the local checks a server can make before it asks the
// facilitator, and the facilitator client (POST /verify, POST /settle). It never moves money itself and never sees a
// private key: the payer signs, the facilitator broadcasts and pays the gas.

import { cdpJwt } from './cdp-jwt.ts';
import { isAddress, networkByCaip2, sameAddress, type UsdcNetwork } from './chains.ts';

export const X402_VERSION = 2;
/** Header names of the HTTP transport. */
export const H_REQUIRED = 'PAYMENT-REQUIRED';
export const H_SIGNATURE = 'PAYMENT-SIGNATURE';
export const H_RESPONSE = 'PAYMENT-RESPONSE';
/** Header names of the v1 HTTP transport. */
export const H_V1_PAYMENT = 'X-PAYMENT';
export const H_V1_RESPONSE = 'X-PAYMENT-RESPONSE';
/** MCP transport `_meta` keys. */
export const META_PAYMENT = 'x402/payment';
export const META_RESPONSE = 'x402/payment-response';

/** An answer can take a minute; the signed authorization must outlive the answer and the settle call. */
export const MAX_TIMEOUT_SECONDS = 300;
/** A payment with less time than this left is refused before any work starts. */
export const MIN_SECONDS_LEFT = 90;

export interface Resource {
  url: string;
  description: string;
  mimeType: string;
}

export interface PaymentRequirements {
  scheme: 'exact';
  network: string;
  amount: string;
  asset: string;
  payTo: string;
  maxTimeoutSeconds: number;
  extra: { name: string; version: string; assetTransferMethod?: 'eip3009' };
}

export interface PaymentRequired {
  x402Version: 2;
  error: string;
  resource: Resource;
  accepts: PaymentRequirements[];
}

/** One v1 requirement: the same terms as v2, with the amount as `maxAmountRequired` and the network by name. */
export interface PaymentRequirementsV1 {
  scheme: 'exact';
  network: string;
  maxAmountRequired: string;
  resource: string;
  description: string;
  mimeType: string;
  payTo: string;
  maxTimeoutSeconds: number;
  asset: string;
  extra: { name: string; version: string };
}

export interface PaymentRequiredV1 {
  x402Version: 1;
  error: string;
  accepts: PaymentRequirementsV1[];
}

export interface PaymentPayloadV1 {
  x402Version: 1;
  scheme: 'exact';
  network: string;
  payload: { signature: string; authorization: Authorization };
}

/** How a payment travels to the facilitator when it came in as v1. Absent: v2. */
export interface V1Wire {
  payload: PaymentPayloadV1;
  requirements: PaymentRequirementsV1;
}

export interface Authorization {
  from: string;
  to: string;
  value: string;
  validAfter: string;
  validBefore: string;
  nonce: string;
}

export interface PaymentPayload {
  x402Version: 2;
  resource?: Resource;
  accepted: PaymentRequirements;
  payload: { signature: string; authorization: Authorization };
}

export interface SettlementResponse {
  success: boolean;
  errorReason?: string;
  transaction: string;
  network: string;
  payer?: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Codec
// ---------------------------------------------------------------------------------------------------------------

const enc = new TextEncoder();
const dec = new TextDecoder();
const MAX_HEADER_BYTES = 8192;

export function encodeHeader(value: unknown): string {
  let bin = '';
  for (const b of enc.encode(JSON.stringify(value))) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeHeader(text: string | null | undefined): unknown | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_HEADER_BYTES) return null;
  try {
    const bin = atob(text.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(dec.decode(bytes));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Requirements
// ---------------------------------------------------------------------------------------------------------------

export function requirementsFor(network: UsdcNetwork, payTo: string, amountMicro: number): PaymentRequirements {
  if (!Number.isSafeInteger(amountMicro) || amountMicro <= 0) throw new RangeError('amount must be a positive integer');
  return {
    scheme: 'exact',
    network: network.caip2,
    amount: String(amountMicro),
    asset: network.usdc,
    payTo,
    maxTimeoutSeconds: MAX_TIMEOUT_SECONDS,
    extra: { name: network.eip712.name, version: network.eip712.version },
  };
}

export function paymentRequired(error: string, resource: Resource, accepts: PaymentRequirements[]): PaymentRequired {
  return { x402Version: X402_VERSION, error, resource, accepts };
}

/** A v2 requirement in v1 form. Null for a network v1 has no name for (none today). */
export function requirementsV1(req: PaymentRequirements, resource: Resource): PaymentRequirementsV1 | null {
  const network = networkByCaip2(req.network);
  if (!network) return null;
  return {
    scheme: 'exact',
    network: network.name,
    maxAmountRequired: req.amount,
    resource: resource.url,
    description: resource.description,
    mimeType: resource.mimeType,
    payTo: req.payTo,
    maxTimeoutSeconds: req.maxTimeoutSeconds,
    asset: req.asset,
    extra: { name: req.extra.name, version: req.extra.version },
  };
}

/** The same challenge for a v1 client. `error` stays a string, as v1 clients parse it. */
export function paymentRequiredV1(required: PaymentRequired, error: string): PaymentRequiredV1 {
  const accepts = required.accepts.map((r) => requirementsV1(r, required.resource)).filter((r): r is PaymentRequirementsV1 => r !== null);
  return { x402Version: 1, error, accepts };
}

// ---------------------------------------------------------------------------------------------------------------
// Local checks (before the facilitator): shape, the exact requirement we asked for, the time window
// ---------------------------------------------------------------------------------------------------------------

export type LocalCheck =
  | { ok: true; payload: PaymentPayload; payer: string; nonce: string; network: UsdcNetwork; version: 1 | 2; v1?: PaymentPayloadV1 }
  | { ok: false; reason: string };

const UINT_RE = /^\d{1,78}$/;
const NONCE_RE = /^0x[0-9a-fA-F]{64}$/;
const SIG_RE = /^0x[0-9a-fA-F]{130,}$/;

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

type AuthCheck = { ok: true; signature: string; authorization: Authorization } | { ok: false; reason: string };

/** The EIP-3009 authorization and its signature: the same in v1 and v2. */
function checkAuthorization(pl: Record<string, unknown>, want: PaymentRequirements, nowSec: number): AuthCheck {
  if (!isObj(pl.authorization) || typeof pl.signature !== 'string') return { ok: false, reason: 'invalid_payload' };
  const a = pl.authorization;
  if (!isAddress(a.from) || !isAddress(a.to)) return { ok: false, reason: 'invalid_payload' };
  if (!sameAddress(a.to, want.payTo)) return { ok: false, reason: 'invalid_exact_evm_payload_recipient_mismatch' };
  for (const k of ['value', 'validAfter', 'validBefore'] as const) if (typeof a[k] !== 'string' || !UINT_RE.test(a[k] as string)) return { ok: false, reason: 'invalid_payload' };
  if (a.value !== want.amount) return { ok: false, reason: 'invalid_exact_evm_payload_authorization_value_mismatch' };
  if (typeof a.nonce !== 'string' || !NONCE_RE.test(a.nonce)) return { ok: false, reason: 'invalid_payload' };
  if (!SIG_RE.test(pl.signature)) return { ok: false, reason: 'invalid_exact_evm_payload_signature' };
  const after = Number(a.validAfter);
  const before = Number(a.validBefore);
  if (after > nowSec + 5) return { ok: false, reason: 'invalid_exact_evm_payload_authorization_valid_after' };
  if (before < nowSec + MIN_SECONDS_LEFT) return { ok: false, reason: 'invalid_exact_evm_payload_authorization_valid_before' };
  return { ok: true, signature: pl.signature, authorization: a as unknown as Authorization };
}

/**
 * Checks a decoded payment against the one requirement we asked for. v2 carries the requirement it accepted; v1
 * carries only the scheme and the network name, so the authorization alone must match our asset, address and amount.
 * `payload` is always the v2 form; `v1` is the payment as it came, for the facilitator.
 */
export function checkPayload(raw: unknown, want: PaymentRequirements, nowSec: number): LocalCheck {
  if (!isObj(raw)) return { ok: false, reason: 'invalid_payload' };
  const network = networkByCaip2(want.network);
  if (!network) return { ok: false, reason: 'invalid_network' };

  if (raw.x402Version === 1) {
    if (raw.scheme !== 'exact') return { ok: false, reason: 'invalid_scheme' };
    if (raw.network !== network.name) return { ok: false, reason: 'invalid_network' };
    if (!isObj(raw.payload)) return { ok: false, reason: 'invalid_payload' };
    const auth = checkAuthorization(raw.payload, want, nowSec);
    if (!auth.ok) return auth;
    const pl = { signature: auth.signature, authorization: auth.authorization };
    return {
      ok: true,
      payload: { x402Version: X402_VERSION, accepted: want, payload: pl },
      payer: auth.authorization.from,
      nonce: auth.authorization.nonce.toLowerCase(),
      network,
      version: 1,
      v1: { x402Version: 1, scheme: 'exact', network: network.name, payload: pl },
    };
  }

  if (raw.x402Version !== X402_VERSION) return { ok: false, reason: 'invalid_x402_version' };
  const acc = raw.accepted;
  const pl = raw.payload;
  if (!isObj(acc) || !isObj(pl) || !isObj(pl.authorization) || typeof pl.signature !== 'string') return { ok: false, reason: 'invalid_payload' };
  if (acc.scheme !== 'exact') return { ok: false, reason: 'invalid_scheme' };
  if (acc.network !== want.network) return { ok: false, reason: 'invalid_network' };
  if (typeof acc.asset !== 'string' || !sameAddress(acc.asset, want.asset)) return { ok: false, reason: 'invalid_payment_requirements' };
  if (typeof acc.payTo !== 'string' || !sameAddress(acc.payTo, want.payTo)) return { ok: false, reason: 'invalid_exact_evm_payload_recipient_mismatch' };
  if (acc.amount !== want.amount) return { ok: false, reason: 'invalid_exact_evm_payload_authorization_value_mismatch' };
  const extra = acc.extra;
  if (isObj(extra) && extra.assetTransferMethod !== undefined && extra.assetTransferMethod !== 'eip3009') return { ok: false, reason: 'unsupported_scheme' };

  const auth = checkAuthorization(pl, want, nowSec);
  if (!auth.ok) return auth;

  const payload: PaymentPayload = {
    x402Version: X402_VERSION,
    ...(isObj(raw.resource) ? { resource: raw.resource as unknown as Resource } : {}),
    accepted: acc as unknown as PaymentRequirements,
    payload: { signature: auth.signature, authorization: auth.authorization },
  };
  return { ok: true, payload, payer: auth.authorization.from, nonce: auth.authorization.nonce.toLowerCase(), network, version: 2 };
}

// ---------------------------------------------------------------------------------------------------------------
// Facilitator client
// ---------------------------------------------------------------------------------------------------------------

export type VerifyResult = { isValid: true; payer: string } | { isValid: false; invalidReason: string };
export type SettleResult =
  | { status: 'settled'; transaction: string; network: string; payer: string }
  | { status: 'pending'; transaction: string; network: string; payer: string }
  | { status: 'failed'; errorReason: string };

export interface Facilitator {
  /** `v1`: the payment came in as x402 v1 and goes to the facilitator in that form. */
  verify(payload: PaymentPayload, req: PaymentRequirements, v1?: V1Wire): Promise<VerifyResult>;
  settle(payload: PaymentPayload, req: PaymentRequirements, v1?: V1Wire): Promise<SettleResult>;
}

/** The /verify and /settle body: v2, or v1 when the payment came in as v1. */
export function facilitatorBody(payload: PaymentPayload, req: PaymentRequirements, v1?: V1Wire): unknown {
  return v1
    ? { x402Version: 1, paymentPayload: v1.payload, paymentRequirements: v1.requirements }
    : { x402Version: X402_VERSION, paymentPayload: payload, paymentRequirements: req };
}

export interface HttpFacilitatorOptions {
  url: string;
  cdp: { keyId: string; secret: string } | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const TX_RE = /^0x[0-9a-fA-F]{64}$/;

export class HttpFacilitator implements Facilitator {
  private readonly o: HttpFacilitatorOptions;
  constructor(o: HttpFacilitatorOptions) {
    this.o = o;
  }

  private async post(path: '/verify' | '/settle', body: unknown): Promise<{ status: number; json: unknown }> {
    const url = new URL(this.o.url + path);
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (this.o.cdp) {
      const jwt = await cdpJwt({ keyId: this.o.cdp.keyId, secret: this.o.cdp.secret, method: 'POST', host: url.host, path: url.pathname });
      headers.Authorization = `Bearer ${jwt}`;
    }
    const f = this.o.fetchImpl ?? fetch;
    const res = await f(url.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.o.timeoutMs ?? 30_000),
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, json };
  }

  async verify(payload: PaymentPayload, req: PaymentRequirements, v1?: V1Wire): Promise<VerifyResult> {
    try {
      const { json } = await this.post('/verify', facilitatorBody(payload, req, v1));
      if (isObj(json) && json.isValid === true) return { isValid: true, payer: typeof json.payer === 'string' ? json.payer : payload.payload.authorization.from };
      const reason = isObj(json) && typeof json.invalidReason === 'string' ? json.invalidReason : 'unexpected_verify_error';
      return { isValid: false, invalidReason: reason.slice(0, 80) };
    } catch {
      return { isValid: false, invalidReason: 'facilitator_unreachable' };
    }
  }

  async settle(payload: PaymentPayload, req: PaymentRequirements, v1?: V1Wire): Promise<SettleResult> {
    try {
      const { json } = await this.post('/settle', facilitatorBody(payload, req, v1));
      if (!isObj(json)) return { status: 'failed', errorReason: 'unexpected_settle_error' };
      const tx = typeof json.transaction === 'string' ? json.transaction : '';
      const network = typeof json.network === 'string' ? json.network : req.network;
      const payer = typeof json.payer === 'string' ? json.payer : payload.payload.authorization.from;
      if (json.success === true && TX_RE.test(tx)) return { status: 'settled', transaction: tx.toLowerCase(), network, payer };
      if (json.errorReason === 'settlement_pending' && TX_RE.test(tx)) return { status: 'pending', transaction: tx.toLowerCase(), network, payer };
      const reason = typeof json.errorReason === 'string' ? json.errorReason : 'unexpected_settle_error';
      return { status: 'failed', errorReason: reason.slice(0, 80) };
    } catch {
      // A timeout leaves the outcome unknown. It is reported as failed here and reconciled from the chain later
      // (the nonce row stays 'settling' and shows in the admin report).
      return { status: 'failed', errorReason: 'facilitator_unreachable' };
    }
  }
}

/** The PAYMENT-RESPONSE / x402/payment-response object for a settled payment. */
export function settlementResponse(s: { transaction: string; network: string; payer: string }): SettlementResponse {
  return { success: true, transaction: s.transaction, network: s.network, payer: s.payer };
}

/** Payer handle stored in the database: an HMAC of network and lower-case address, never the address. */
export async function payerHandle(pepper: string, network: string, address: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`x402:${network}:${address.toLowerCase()}`)));
  return [...mac.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
