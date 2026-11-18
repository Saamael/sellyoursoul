// The browser's helpers for adding credit (design/round-2/landing/assets/js/pay.js), checked against the server's own
// requirement builder and local payment check, so the page and the API can't drift apart.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { NETWORKS } from "../payments/chains.ts";
import { checkPayload, requirementsFor, type PaymentRequirements } from "../payments/x402.ts";

interface Auth { from: string; to: string; value: string; validAfter: string; validBefore: string; nonce: string }
interface SysPay {
  authorization(req: PaymentRequirements, from: string, nowSec: number, nonceBytes: Uint8Array): Auth;
  typedData(req: PaymentRequirements, auth: Auth): { domain: Record<string, unknown>; primaryType: string; message: Auth; types: Record<string, unknown[]> };
  payment(req: PaymentRequirements, auth: Auth, signature: string): unknown;
  chainHex(network: string): string | null;
  cents(text: unknown): number | null;
  stripeUrl(url: unknown): string | null;
}

const file = join(import.meta.dirname, "..", "..", "design", "round-2", "landing", "assets", "js", "pay.js");
const sandbox: { SysPay?: SysPay; URL: typeof URL } = { URL };
runInNewContext(readFileSync(file, "utf8"), sandbox);
const P = sandbox.SysPay as SysPay;

const PAY_TO = "0x1111111111111111111111111111111111111111";
const FROM = "0x2222222222222222222222222222222222222222";
const SIG = "0x" + "ab".repeat(65);
const nonce = new Uint8Array(32).fill(7);

test("pay.js knows every network the server takes USDC on", () => {
  for (const n of Object.values(NETWORKS)) assert.equal(P.chainHex(n.caip2), "0x" + n.chainId.toString(16), n.name);
  assert.equal(P.chainHex("eip155:1"), null);
});

test("a payment built in the browser passes the server's own check, on both networks", () => {
  const now = 1_800_000_000;
  for (const n of Object.values(NETWORKS)) {
    const req = requirementsFor(n, PAY_TO, 1_000_000);
    const auth = P.authorization(req, FROM, now, nonce);
    const res = checkPayload(JSON.parse(JSON.stringify(P.payment(req, auth, SIG))), req, now);
    assert.equal(res.ok, true, n.name + (res.ok ? "" : `: ${res.reason}`));
    // still valid when the server sees it a little later
    assert.equal(checkPayload(P.payment(req, auth, SIG), req, now + 120).ok, true);
  }
});

test("the typed data matches the USDC contract's EIP-712 domain", () => {
  const req = requirementsFor(NETWORKS.base, PAY_TO, 50_000);
  const auth = P.authorization(req, FROM, 1_800_000_000, nonce);
  const td = P.typedData(req, auth);
  assert.deepEqual({ ...td.domain }, { name: "USD Coin", version: "2", chainId: 8453, verifyingContract: NETWORKS.base.usdc });
  assert.equal(td.primaryType, "TransferWithAuthorization");
  assert.equal(td.message.value, "50000");
  assert.equal(td.message.to, PAY_TO);
  assert.equal(td.message.nonce, "0x" + "07".repeat(32));
  assert.equal(td.types.TransferWithAuthorization?.length, 6);
});

test("bad input is refused before a wallet is asked", () => {
  const req = requirementsFor(NETWORKS.base, PAY_TO, 50_000);
  assert.throws(() => P.authorization(req, "0x123", 1, nonce), /bad_address/);
  assert.throws(() => P.authorization({ ...req, payTo: "nope" }, FROM, 1, nonce), /bad_requirement/);
  assert.throws(() => P.typedData({ ...req, network: "eip155:1" }, P.authorization(req, FROM, 1, nonce)), /bad_network/);
  assert.throws(() => P.payment(req, P.authorization(req, FROM, 1, nonce), "0x12"), /bad_signature/);
});

// PayPal was dropped on 17 Nov 2026 and the page scripts do not name it. A card is paid on Stripe's own Checkout
// page (18 Nov 2026): that is the one outside page the browser is ever sent to, and pay.js refuses any other.
test("the pay scripts follow one outside checkout page: Stripe's own, and nothing else", () => {
  assert.equal((P as unknown as Record<string, unknown>).paypalUrl, undefined);
  assert.equal(P.stripeUrl("https://checkout.stripe.com/c/pay/cs_test_abc#frag"), "https://checkout.stripe.com/c/pay/cs_test_abc#frag");
  for (const bad of ["http://checkout.stripe.com/c/pay/x", "https://checkout.stripe.com.evil.example/c/pay/x", "https://evil.example/checkout.stripe.com", "https://stripe.com/", "javascript:alert(1)", "//checkout.stripe.com/x", "", null, undefined]) {
    assert.equal(P.stripeUrl(bad), null, String(bad));
  }
  const dir = join(import.meta.dirname, "..", "..", "design", "round-2", "landing");
  for (const name of ["assets/js/pay.js", "assets/js/topup.js", "assets/js/summon.js", "topup.html"]) {
    assert.doesNotMatch(readFileSync(join(dir, name), "utf8"), /paypal/i, name);
  }
});

test("amounts typed by a person become whole cents", () => {
  assert.equal(P.cents("$12.50"), 1250);
  assert.equal(P.cents("12.5"), 1250);
  assert.equal(P.cents(" 50 "), 5000);
  assert.equal(P.cents("$ 7"), 700);
  for (const bad of ["", "abc", "1.234", "-5", "1e3", "123456", null]) assert.equal(P.cents(bad), null, String(bad));
});
