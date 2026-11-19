import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAddress, NETWORKS, networkByCaip2, networkByName, sameAddress, usd, usdcString } from './chains.ts';
import { CDP_FACILITATOR_URL, methodStatus, parsePayments, parseX402, stripePayoutSplit, TESTNET_FACILITATOR_URL } from './config.ts';
import { CdpKeyError, cdpJwt, importCdpSecret } from './cdp-jwt.ts';
import { checkPayload, decodeHeader, encodeHeader, facilitatorBody, HttpFacilitator, payerHandle, paymentRequired, paymentRequiredV1, requirementsFor, requirementsV1 } from './x402.ts';
import { MIN_LIST_SIZE, parseList, screen } from './sanctions.ts';
import { payable, periodOf, reportCsv, type SoulEarnings } from './earnings.ts';
import { captureFromOrder, captureIdOfRefund, centsString, microFromValue } from './paypal.ts';
import { checkUsdcTransfer, TRANSFER_TOPIC } from './onchain.ts';
import { accountView, centsOf, hmacSha256Hex, isCheckoutUrl, isConnectUrl, sessionView, signPayload, transferView, verifySignature } from './stripe.ts';
import { sourceOf } from './topups.ts';

const HOUSE = '0x1111111111111111111111111111111111111111';
const PAYER = '0x2222222222222222222222222222222222222222';
const SELLER = '0x3333333333333333333333333333333333333333';

// ---------- chains ----------

test('chains: two networks, USDC addresses and EIP-712 names as the x402 reference uses them', () => {
  assert.equal(NETWORKS.base.caip2, 'eip155:8453');
  assert.equal(NETWORKS.base.usdc, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
  assert.deepEqual(NETWORKS.base.eip712, { name: 'USD Coin', version: '2' });
  assert.equal(NETWORKS['base-sepolia'].usdc, '0x036CbD53842c5426634e7929541eC2318f3dCF7e');
  assert.deepEqual(NETWORKS['base-sepolia'].eip712, { name: 'USDC', version: '2' });
  assert.equal(networkByName('ethereum'), null);
  assert.equal(networkByName('__proto__'), null);
  assert.equal(networkByCaip2('eip155:1'), null);
  assert.equal(networkByCaip2('eip155:84532')?.testnet, true);
});

test('chains: addresses compare without case; amounts keep 6 decimals', () => {
  assert.ok(isAddress(HOUSE));
  assert.ok(!isAddress('0x123'));
  assert.ok(!isAddress('REPLACE_WITH_PUBLIC_HOUSE_ADDRESS'));
  assert.ok(sameAddress(NETWORKS.base.usdc, NETWORKS.base.usdc.toLowerCase()));
  assert.equal(usdcString(10_004_213), '10.004213');
  assert.equal(usdcString(50_000), '0.050000');
  assert.equal(usd(5_000_000), '$5.00');
  assert.throws(() => usdcString(-1));
});

// ---------- config ----------

test('config: x402 is off with a placeholder wallet, testnet by default, never mainnet without CDP keys', () => {
  assert.deepEqual(parseX402({ HOUSE_WALLET: 'REPLACE_WITH_PUBLIC_HOUSE_ADDRESS' }), { on: false, reason: 'no_wallet' });
  assert.deepEqual(parseX402({ HOUSE_WALLET: '0x' + '0'.repeat(40), X402_NETWORK: 'base' }), { on: false, reason: 'no_wallet' });
  const t = parseX402({ HOUSE_WALLET: HOUSE });
  assert.ok(t.on);
  assert.equal(t.on && t.network.name, 'base-sepolia');
  assert.equal(t.on && t.facilitatorUrl, TESTNET_FACILITATOR_URL);
  assert.deepEqual(parseX402({ HOUSE_WALLET: HOUSE, X402_NETWORK: 'base' }), { on: false, reason: 'mainnet_needs_facilitator' });
  assert.deepEqual(parseX402({ HOUSE_WALLET: HOUSE, X402_NETWORK: 'base', X402_FACILITATOR_URL: TESTNET_FACILITATOR_URL }), { on: false, reason: 'mainnet_needs_facilitator' });
  assert.deepEqual(parseX402({ HOUSE_WALLET: HOUSE, X402_NETWORK: 'solana' }), { on: false, reason: 'bad_network' });
  const m = parseX402({ HOUSE_WALLET: HOUSE, X402_NETWORK: 'base', CDP_API_KEY_ID: 'id', CDP_API_KEY_SECRET: 'secret' });
  assert.ok(m.on && m.facilitatorUrl === CDP_FACILITATOR_URL && m.cdp?.keyId === 'id' && !m.network.testnet);
  assert.deepEqual(parseX402({ HOUSE_WALLET: HOUSE, X402_FACILITATOR_URL: 'http://evil.example' }), { on: false, reason: 'bad_facilitator_url' });
});

test('config: mainnet can use a keyless facilitator, and the CDP key never goes to anyone but CDP', () => {
  const k = parseX402({ HOUSE_WALLET: HOUSE, X402_NETWORK: 'base', X402_FACILITATOR_URL: 'https://facilitator.payai.network/' });
  assert.ok(k.on && !k.network.testnet && k.facilitatorUrl === 'https://facilitator.payai.network' && k.cdp === null);
  const leak = parseX402({ HOUSE_WALLET: HOUSE, X402_NETWORK: 'base', X402_FACILITATOR_URL: 'https://facilitator.payai.network', CDP_API_KEY_ID: 'id', CDP_API_KEY_SECRET: 'secret' });
  assert.ok(leak.on && leak.cdp === null);
  const t = parseX402({ HOUSE_WALLET: HOUSE, CDP_API_KEY_ID: 'id', CDP_API_KEY_SECRET: 'secret' });
  assert.ok(t.on && t.facilitatorUrl === TESTNET_FACILITATOR_URL && t.cdp === null);
  const c = parseX402({ HOUSE_WALLET: HOUSE, X402_NETWORK: 'base', X402_FACILITATOR_URL: CDP_FACILITATOR_URL + '/', CDP_API_KEY_ID: 'id', CDP_API_KEY_SECRET: 'secret' });
  assert.ok(c.on && c.cdp?.keyId === 'id');
});

test('config: top-up methods need their rails; test USDC never buys credit unless preview says so', () => {
  const env = { HOUSE_WALLET: HOUSE, TOPUPS_ENABLED: 'true', TOPUP_METHODS: 'usdc_signed,usdc_transfer,paypal' };
  const c = parsePayments(env);
  assert.deepEqual(methodStatus(c, 'usdc_signed'), { ok: false, reason: 'testnet' });
  assert.deepEqual(methodStatus(c, 'paypal'), { ok: false, reason: 'paypal_not_configured' });
  const preview = parsePayments({ ...env, TOPUP_TESTNET_OK: 'true' });
  assert.deepEqual(methodStatus(preview, 'usdc_signed'), { ok: true });
  assert.deepEqual(methodStatus(preview, 'usdc_transfer'), { ok: false, reason: 'no_rpc_url' });
  const withRpc = parsePayments({ ...env, TOPUP_TESTNET_OK: 'true', BASE_RPC_URL: 'https://sepolia.base.org' });
  assert.deepEqual(methodStatus(withRpc, 'usdc_transfer'), { ok: true });
  assert.deepEqual(methodStatus(parsePayments({ ...env, TOPUPS_ENABLED: 'false' }), 'usdc_signed'), { ok: false, reason: 'topups_off' });
  const pp = parsePayments({ ...env, PAYPAL_CLIENT_ID: 'a', PAYPAL_CLIENT_SECRET: 'b' });
  assert.deepEqual(methodStatus(pp, 'paypal'), { ok: true });
  assert.ok(pp.paypal.on && pp.paypal.env === 'sandbox');
  assert.deepEqual(parsePayments({ PAYPAL_ENV: 'prod' }).paypal, { on: false, reason: 'bad_env' });
});

test('config: payout defaults are a 30-day hold and a US$10 minimum; junk falls back to defaults', () => {
  const off = { on: false, reason: 'method_off' };
  assert.deepEqual(parsePayments({}).payouts, { enabled: false, holdDays: 30, minMicro: 10_000_000, stripe: off });
  assert.deepEqual(parsePayments({ PAYOUTS_ENABLED: 'true', PAYOUT_HOLD_DAYS: '14', PAYOUT_MIN_MICRO: '25000000' }).payouts, { enabled: true, holdDays: 14, minMicro: 25_000_000, stripe: off });
  assert.equal(parsePayments({ PAYOUT_HOLD_DAYS: '-3' }).payouts.holdDays, 30);
  assert.equal(parsePayments({ PAYOUT_HOLD_DAYS: '999' }).payouts.holdDays, 30);
});

// ---------- CDP JWT ----------

function b64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

test('cdp-jwt: an Ed25519 key in CDP format signs a JWT with the claims CDP checks', async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  const raw = new Uint8Array([...b64url(jwk.d!), ...b64url(jwk.x!)]);
  const secret = btoa(String.fromCharCode(...raw));
  const jwt = await cdpJwt({ keyId: 'kid-1', secret, method: 'post', host: 'api.cdp.coinbase.com', path: '/platform/v2/x402/settle', nowSec: 1_800_000_000 });
  const [h, c, s] = jwt.split('.');
  const header = JSON.parse(new TextDecoder().decode(b64url(h!)));
  const claims = JSON.parse(new TextDecoder().decode(b64url(c!)));
  assert.equal(header.alg, 'EdDSA');
  assert.equal(header.kid, 'kid-1');
  assert.match(header.nonce, /^[0-9a-f]{32}$/);
  assert.deepEqual(claims, { sub: 'kid-1', iss: 'cdp', uris: ['POST api.cdp.coinbase.com/platform/v2/x402/settle'], iat: 1_800_000_000, nbf: 1_800_000_000, exp: 1_800_000_120 });
  assert.ok(await crypto.subtle.verify({ name: 'Ed25519' }, pair.publicKey, b64url(s!), new TextEncoder().encode(`${h}.${c}`)));
});

test('cdp-jwt: a PKCS#8 P-256 key signs ES256; a SEC1 key is refused with a clear reason', async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const der = new Uint8Array((await crypto.subtle.exportKey('pkcs8', pair.privateKey)) as ArrayBuffer);
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`;
  const jwt = await cdpJwt({ keyId: 'k', secret: pem.replace(/\n/g, '\\n'), method: 'POST', host: 'h', path: '/p' });
  const [h, c, s] = jwt.split('.');
  assert.equal(JSON.parse(new TextDecoder().decode(b64url(h!))).alg, 'ES256');
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, b64url(s!), new TextEncoder().encode(`${h}.${c}`)));
  await assert.rejects(importCdpSecret('-----BEGIN EC PRIVATE KEY-----\nAAAA\n-----END EC PRIVATE KEY-----'), (e) => e instanceof CdpKeyError && e.reason === 'sec1_pem');
  await assert.rejects(importCdpSecret('not a key'), (e) => e instanceof CdpKeyError && e.reason === 'bad_key');
});

// ---------- x402 ----------

function payment(over: Record<string, unknown> = {}, auth: Record<string, unknown> = {}, nowSec = 1_800_000_000) {
  const req = requirementsFor(NETWORKS.base, HOUSE, 50_000);
  return {
    x402Version: 2,
    accepted: { ...req, ...over },
    payload: {
      signature: `0x${'ab'.repeat(65)}`,
      authorization: { from: PAYER, to: HOUSE, value: '50000', validAfter: String(nowSec - 10), validBefore: String(nowSec + 300), nonce: `0x${'CD'.repeat(32)}`, ...auth },
    },
  };
}

test('x402: headers round-trip as base64 JSON; junk and oversize decode to null', () => {
  const v = { a: 1, s: 'é' };
  assert.deepEqual(decodeHeader(encodeHeader(v)), v);
  assert.equal(decodeHeader('!!!'), null);
  assert.equal(decodeHeader('x'.repeat(9000)), null);
  assert.equal(decodeHeader(null), null);
});

test('x402: requirements ask for the exact USDC amount to the house wallet', () => {
  const r = requirementsFor(NETWORKS.base, HOUSE, 50_000);
  assert.deepEqual(r, { scheme: 'exact', network: 'eip155:8453', amount: '50000', asset: NETWORKS.base.usdc, payTo: HOUSE, maxTimeoutSeconds: 300, extra: { name: 'USD Coin', version: '2' } });
  assert.throws(() => requirementsFor(NETWORKS.base, HOUSE, 0));
});

test('x402: a good payload passes the local check, with the nonce lower-cased', () => {
  const want = requirementsFor(NETWORKS.base, HOUSE, 50_000);
  const c = checkPayload(payment(), want, 1_800_000_000);
  assert.ok(c.ok);
  assert.equal(c.ok && c.nonce, `0x${'cd'.repeat(32)}`);
  assert.equal(c.ok && c.payer, PAYER);
});

test('x402: every wrong field is refused before the facilitator is called', () => {
  const want = requirementsFor(NETWORKS.base, HOUSE, 50_000);
  const now = 1_800_000_000;
  const cases: [unknown, string][] = [
    ['nope', 'invalid_payload'],
    [{ ...payment(), x402Version: 3 }, 'invalid_x402_version'],
    // A v2-shaped payment labelled v1 has no v1 scheme field.
    [{ ...payment(), x402Version: 1 }, 'invalid_scheme'],
    [payment({ network: 'eip155:84532' }), 'invalid_network'],
    [payment({ scheme: 'upto' }), 'invalid_scheme'],
    [payment({ asset: SELLER }), 'invalid_payment_requirements'],
    [payment({ payTo: SELLER }), 'invalid_exact_evm_payload_recipient_mismatch'],
    [payment({ amount: '40000' }), 'invalid_exact_evm_payload_authorization_value_mismatch'],
    [payment({}, { to: SELLER }), 'invalid_exact_evm_payload_recipient_mismatch'],
    [payment({}, { value: '40000' }), 'invalid_exact_evm_payload_authorization_value_mismatch'],
    [payment({}, { nonce: '0x12' }), 'invalid_payload'],
    [payment({}, { validAfter: String(now + 60) }), 'invalid_exact_evm_payload_authorization_valid_after'],
    [payment({}, { validBefore: String(now + 30) }), 'invalid_exact_evm_payload_authorization_valid_before'],
    [{ ...payment(), payload: { ...payment().payload, signature: '0x00' } }, 'invalid_exact_evm_payload_signature'],
  ];
  for (const [raw, reason] of cases) {
    const c = checkPayload(raw, want, now);
    assert.equal(c.ok, false, reason);
    assert.equal(!c.ok && c.reason, reason);
  }
});

test('x402: the HTTP facilitator sends v2 bodies, adds a CDP bearer on mainnet, and maps answers', async () => {
  const seen: { url: string; auth: string | null; body: Record<string, unknown> }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    seen.push({ url, auth: new Headers(init.headers).get('authorization'), body });
    if (url.endsWith('/verify')) return Response.json({ isValid: true, payer: PAYER });
    return Response.json({ success: true, transaction: `0x${'ef'.repeat(32)}`, network: 'eip155:8453', payer: PAYER });
  }) as unknown as typeof fetch;
  const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign'])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  const secret = btoa(String.fromCharCode(...b64url(jwk.d!), ...b64url(jwk.x!)));
  const f = new HttpFacilitator({ url: CDP_FACILITATOR_URL, cdp: { keyId: 'k', secret }, fetchImpl });
  const want = requirementsFor(NETWORKS.base, HOUSE, 50_000);
  const p = checkPayload(payment(), want, 1_800_000_000);
  assert.ok(p.ok);
  assert.deepEqual(await f.verify(p.payload, want), { isValid: true, payer: PAYER });
  const s = await f.settle(p.payload, want);
  assert.equal(s.status, 'settled');
  assert.equal(seen[0]!.url, `${CDP_FACILITATOR_URL}/verify`);
  assert.match(seen[1]!.auth ?? '', /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  assert.equal(seen[1]!.body.x402Version, 2);
  assert.deepEqual(seen[1]!.body.paymentRequirements, want);
});

// x402 v1: the shape that x402-fetch, x402-axios and the Python x402 package before v2 send.
function paymentV1(over: Record<string, unknown> = {}, auth: Record<string, unknown> = {}, nowSec = 1_800_000_000) {
  return {
    x402Version: 1,
    scheme: 'exact',
    network: 'base',
    payload: {
      signature: `0x${'ab'.repeat(65)}`,
      authorization: { from: PAYER, to: HOUSE, value: '50000', validAfter: String(nowSec - 600), validBefore: String(nowSec + 300), nonce: `0x${'CD'.repeat(32)}`, ...auth },
    },
    ...over,
  };
}

test('x402 v1: the challenge carries the same terms with maxAmountRequired, the network name and the resource', () => {
  const want = requirementsFor(NETWORKS.base, HOUSE, 50_000);
  const resource = { url: 'https://example.test/api/x402/ask', description: 'One answer', mimeType: 'application/json' };
  assert.deepEqual(requirementsV1(want, resource), {
    scheme: 'exact',
    network: 'base',
    maxAmountRequired: '50000',
    resource: resource.url,
    description: 'One answer',
    mimeType: 'application/json',
    payTo: HOUSE,
    maxTimeoutSeconds: 300,
    asset: NETWORKS.base.usdc,
    extra: { name: 'USD Coin', version: '2' },
  });
  const v1 = paymentRequiredV1(paymentRequired('payment required', resource, [want]), 'This answer costs 0.050000 USDC.');
  assert.equal(v1.x402Version, 1);
  assert.equal(typeof v1.error, 'string');
  assert.equal(v1.accepts[0]!.maxAmountRequired, want.amount);
  const sepolia = requirementsV1(requirementsFor(NETWORKS['base-sepolia'], HOUSE, 50_000), resource);
  assert.equal(sepolia?.network, 'base-sepolia');
});

test('x402 v1: a good v1 payment passes the same local checks, and a wrong one is refused the same way', () => {
  const want = requirementsFor(NETWORKS.base, HOUSE, 50_000);
  const now = 1_800_000_000;
  const c = checkPayload(paymentV1(), want, now);
  assert.ok(c.ok);
  assert.equal(c.ok && c.version, 1);
  assert.equal(c.ok && c.nonce, `0x${'cd'.repeat(32)}`);
  assert.equal(c.ok && c.payer, PAYER);
  assert.equal(c.ok && c.v1?.network, 'base');
  assert.deepEqual(c.ok && c.payload.accepted, want);
  const c2 = checkPayload(payment(), want, now);
  assert.equal(c2.ok && c2.version, 2);
  assert.equal(c2.ok && c2.v1, undefined);

  const cases: [unknown, string][] = [
    [paymentV1({ network: 'base-sepolia' }), 'invalid_network'],
    [paymentV1({ network: 'eip155:8453' }), 'invalid_network'],
    [paymentV1({ scheme: 'upto' }), 'invalid_scheme'],
    [paymentV1({ payload: 'x' }), 'invalid_payload'],
    [paymentV1({}, { to: SELLER }), 'invalid_exact_evm_payload_recipient_mismatch'],
    [paymentV1({}, { value: '40000' }), 'invalid_exact_evm_payload_authorization_value_mismatch'],
    [paymentV1({}, { validBefore: String(now + 30) }), 'invalid_exact_evm_payload_authorization_valid_before'],
    [paymentV1({}, { nonce: '0x12' }), 'invalid_payload'],
  ];
  for (const [raw, reason] of cases) {
    const r = checkPayload(raw, want, now);
    assert.equal(!r.ok && r.reason, reason, reason);
  }
});

test('x402 v1: the facilitator gets a v1 body for a v1 payment, and a v2 body otherwise', () => {
  const want = requirementsFor(NETWORKS.base, HOUSE, 50_000);
  const resource = { url: 'https://example.test/api/x402/ask', description: 'One answer', mimeType: 'application/json' };
  const c = checkPayload(paymentV1(), want, 1_800_000_000);
  assert.ok(c.ok && c.v1);
  const wire = { payload: c.v1!, requirements: requirementsV1(want, resource)! };
  const b1 = facilitatorBody(c.payload, want, wire) as Record<string, any>;
  assert.equal(b1.x402Version, 1);
  assert.equal(b1.paymentPayload.network, 'base');
  assert.equal(b1.paymentRequirements.maxAmountRequired, '50000');
  const b2 = facilitatorBody(c.payload, want) as Record<string, any>;
  assert.equal(b2.x402Version, 2);
  assert.deepEqual(b2.paymentRequirements, want);
});

test('x402: an unreachable facilitator is a failed settlement, never a throw', async () => {
  const f = new HttpFacilitator({ url: TESTNET_FACILITATOR_URL, cdp: null, fetchImpl: (async () => { throw new TypeError('down'); }) as unknown as typeof fetch });
  const want = requirementsFor(NETWORKS['base-sepolia'], HOUSE, 50_000);
  const raw = payment({ network: 'eip155:84532', asset: NETWORKS['base-sepolia'].usdc, extra: { name: 'USDC', version: '2' } });
  const p = checkPayload(raw, want, 1_800_000_000);
  assert.ok(p.ok);
  const s = await f.settle(p.payload, want);
  assert.equal(s.status, 'failed');
});

test('x402: a payer handle is stable per network and hides the address', async () => {
  const a = await payerHandle('pepper', 'eip155:8453', PAYER);
  assert.equal(a, await payerHandle('pepper', 'eip155:8453', PAYER.toUpperCase().replace('0X', '0x')));
  assert.notEqual(a, await payerHandle('pepper', 'eip155:84532', PAYER));
  assert.ok(!a.includes(PAYER.slice(2, 10)));
  assert.match(a, /^[0-9a-f]{32}$/);
});

// ---------- onchain ----------

function rpcFake(o: { chainId?: number; receipt?: unknown; latest?: number; blockTime?: number; fail?: boolean }) {
  return (async (_url: string, init: RequestInit) => {
    if (o.fail) return new Response('nope', { status: 500 });
    const { method } = JSON.parse(String(init.body));
    const result =
      method === 'eth_chainId' ? `0x${(o.chainId ?? 8453).toString(16)}`
      : method === 'eth_getTransactionReceipt' ? (o.receipt ?? null)
      : method === 'eth_blockNumber' ? `0x${(o.latest ?? 120).toString(16)}`
      : { timestamp: `0x${Math.floor((o.blockTime ?? 1_800_000_000_000) / 1000).toString(16)}` };
    return Response.json({ jsonrpc: '2.0', id: 1, result });
  }) as unknown as typeof fetch;
}

const pad = (a: string) => `0x${a.slice(2).toLowerCase().padStart(64, '0')}`;
const TX = `0x${'aa'.repeat(32)}`;
function receipt(amount: number, o: { to?: string; asset?: string; status?: string; from?: string } = {}) {
  return {
    status: o.status ?? '0x1',
    blockNumber: '0x64',
    logs: [{ address: o.asset ?? NETWORKS.base.usdc, topics: [TRANSFER_TOPIC, pad(o.from ?? PAYER), pad(o.to ?? HOUSE)], data: `0x${amount.toString(16).padStart(64, '0')}` }],
  };
}

test('onchain: a USDC transfer to the house wallet is read with its amount, sender and confirmations', async () => {
  const c = await checkUsdcTransfer({ rpcUrl: 'https://rpc', network: NETWORKS.base, txHash: TX, to: HOUSE, notBefore: 1_799_999_000_000, fetchImpl: rpcFake({ receipt: receipt(10_004_213) }) });
  assert.ok(c.ok);
  assert.equal(c.ok && c.amountMicro, 10_004_213);
  assert.equal(c.ok && c.from, PAYER);
  assert.equal(c.ok && c.confirmations, 21);
});

test('onchain: wrong chain, missing, failed, fake token, other recipient, too new and too old are all refused', async () => {
  const q = { rpcUrl: 'https://rpc', network: NETWORKS.base, txHash: TX, to: HOUSE };
  const reason = async (f: typeof fetch, extra: Record<string, unknown> = {}) => {
    const c = await checkUsdcTransfer({ ...q, fetchImpl: f, ...extra });
    return c.ok ? 'ok' : c.reason;
  };
  assert.equal(await reason(rpcFake({ chainId: 84532, receipt: receipt(1) })), 'wrong_chain');
  assert.equal(await reason(rpcFake({ receipt: null })), 'not_found');
  assert.equal(await reason(rpcFake({ receipt: receipt(5, { status: '0x0' }) })), 'failed');
  assert.equal(await reason(rpcFake({ receipt: receipt(5, { asset: SELLER }) })), 'no_transfer');
  assert.equal(await reason(rpcFake({ receipt: receipt(5, { to: SELLER }) })), 'no_transfer');
  assert.equal(await reason(rpcFake({ receipt: receipt(5), latest: 102 })), 'confirming');
  assert.equal(await reason(rpcFake({ receipt: receipt(5), blockTime: 1_000_000_000_000 }), { notBefore: 1_800_000_000_000 }), 'too_old');
  assert.equal(await reason(rpcFake({ fail: true })), 'rpc_error');
  assert.equal(await reason(rpcFake({ receipt: receipt(5) }), { txHash: '0x12' }), 'bad_hash');
  assert.equal(await reason(rpcFake({ receipt: receipt(5) }), { from: SELLER }), 'no_transfer');
});

// ---------- PayPal helpers ----------

test('paypal: amounts convert between micro-USD and whole-cent strings', () => {
  assert.equal(centsString(10_000_000), '10.00');
  assert.equal(centsString(5_050_000), '5.05');
  assert.equal(microFromValue('10.00'), 10_000_000);
  assert.equal(microFromValue('7.5'), 7_500_000);
  assert.equal(microFromValue('1e3'), null);
  assert.equal(microFromValue(10), null);
});

test('paypal: a completed USD capture is read from an order; anything else is not credited', () => {
  const order = (status: string, currency = 'USD') => ({ purchase_units: [{ custom_id: 'top_1', payments: { captures: [{ id: 'CAP12345', status, amount: { currency_code: currency, value: '10.00' } }] } }] });
  assert.deepEqual(captureFromOrder(order('COMPLETED')), { ok: true, captureId: 'CAP12345', amountMicro: 10_000_000, customId: 'top_1' });
  assert.deepEqual(captureFromOrder(order('PENDING')), { ok: false, reason: 'error' });
  assert.deepEqual(captureFromOrder(order('DECLINED')), { ok: false, reason: 'declined' });
  assert.deepEqual(captureFromOrder(order('COMPLETED', 'EUR')), { ok: false, reason: 'wrong_currency' });
  assert.equal(captureIdOfRefund({ links: [{ rel: 'up', href: 'https://api-m.paypal.com/v2/payments/captures/CAP12345' }] }), 'CAP12345');
  assert.equal(captureIdOfRefund({ links: [{ rel: 'up', href: 'https://evil.example/x' }] }), null);
});

// ---------- sanctions ----------

test('sanctions: the list parses addresses only, and the screen ignores case', () => {
  const list = parseList(`# comment\n0xAbC0000000000000000000000000000000000001\n\nnot-an-address\n0x8589427373D6D84E98730D7795D8f6f8731FDA16\r\n`);
  assert.equal(list.size, 2);
  assert.deepEqual(screen([SELLER, '0xabc0000000000000000000000000000000000001'], list), ['0xabc0000000000000000000000000000000000001']);
  assert.deepEqual(screen([SELLER], list), []);
  assert.ok(MIN_LIST_SIZE >= 50);
});

// ---------- earnings ----------

const facts = { balanceMicro: 50_000_000, heldMicro: 20_000_000, minMicro: 10_000_000, payoutsEnabled: true, hasAddress: true, addressActive: true, taxFormOk: true, demoOrTest: false };

test('earnings: available is the balance minus the last 30 days, and pays when nothing blocks it', () => {
  assert.deepEqual(payable(facts), { availableMicro: 30_000_000, payableMicro: 30_000_000, blockers: [] });
  assert.deepEqual(payable({ ...facts, heldMicro: 80_000_000 }).availableMicro, 0);
});

test('earnings: each blocker stops the payout and is named', () => {
  assert.deepEqual(payable({ ...facts, payoutsEnabled: false }).blockers, ['payouts_off']);
  assert.deepEqual(payable({ ...facts, heldMicro: 45_000_000 }).blockers, ['below_minimum']);
  assert.deepEqual(payable({ ...facts, hasAddress: false }).blockers, ['no_payout_address']);
  assert.deepEqual(payable({ ...facts, addressActive: false }).blockers, ['address_waiting']);
  assert.deepEqual(payable({ ...facts, taxFormOk: false }).blockers, ['no_tax_form']);
  assert.deepEqual(payable({ ...facts, demoOrTest: true }).blockers, ['demo_or_test_soul']);
  assert.deepEqual(payable({ ...facts, balanceMicro: 0, heldMicro: 0 }).blockers, ['nothing_available']);
  assert.equal(payable({ ...facts, taxFormOk: false }).payableMicro, 0);
});

test('earnings: periods are UTC months; the CSV quotes and defuses formula cells', () => {
  assert.equal(periodOf(Date.UTC(2026, 10, 30, 23, 59)), '2026-11');
  const row = { soul_id: 'soul_1', slug: 's', name: '=HYPERLINK("x")', balance_micro: 1, held_micro: 0, availableMicro: 1, payableMicro: 0, payout_address: null, tax_form: null, top_buyer_share: 0, paid_answers: 1, blockers: ['no_tax_form', 'below_minimum'], flags: [] } as unknown as SoulEarnings;
  const csv = reportCsv([row]);
  const line = csv.split('\n')[1]!;
  assert.ok(line.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(line.endsWith('no_tax_form below_minimum,'));
});

// ---------- stripe ----------

// Made up and joined at run time: nothing here is shaped like a real key in the file.
const WHSEC = ['whsec', 'FAKEFAKEFAKEFAKE0000'].join('_');
const SK_TEST = ['sk', 'test', 'FAKEFAKEFAKEFAKE0000'].join('_');
const SK_LIVE = ['rk', 'live', 'FAKEFAKEFAKEFAKE0000'].join('_');

test('stripe: the HMAC is the standard one (RFC 4231, test case 2)', async () => {
  assert.equal(await hmacSha256Hex('Jefe', 'what do ya want for nothing?'), '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
});

test('stripe: a webhook is believed only with a fresh v1 signature over the exact body', async () => {
  const body = '{"id":"evt_1","type":"checkout.session.completed"}';
  const now = 1_800_000_000;
  const header = await signPayload(body, WHSEC, now);
  assert.match(header, /^t=1800000000,v1=[0-9a-f]{64}$/);
  assert.deepEqual(await verifySignature(body, header, WHSEC, now), { ok: true });
  assert.deepEqual(await verifySignature(body, header, WHSEC, now + 299), { ok: true });

  assert.deepEqual(await verifySignature(body, null, WHSEC, now), { ok: false, reason: 'no_header' });
  assert.deepEqual(await verifySignature(body + ' ', header, WHSEC, now), { ok: false, reason: 'no_match' });
  assert.deepEqual(await verifySignature(body, header, WHSEC + 'x', now), { ok: false, reason: 'no_match' });
  assert.deepEqual(await verifySignature(body, header, WHSEC, now + 301), { ok: false, reason: 'too_old' });
  assert.deepEqual(await verifySignature(body, header, WHSEC, now - 301), { ok: false, reason: 'too_old' });
  // A changed timestamp no longer matches the signature, so an old capture cannot be made fresh.
  assert.deepEqual(await verifySignature(body, header.replace('t=1800000000', 't=1800000200'), WHSEC, now + 200), { ok: false, reason: 'no_match' });
  for (const bad of ['', 'v1=abc', 't=1800000000', 't=abc,v1=00', 'garbage']) {
    assert.equal((await verifySignature(body, bad, WHSEC, now)).ok, false, bad);
  }
});

test('stripe: only v1 counts; a rolled secret sends two, and the unsigned debug entries are ignored', async () => {
  const body = '{"a":1}';
  const now = 1_800_000_000;
  const sig = (await signPayload(body, WHSEC, now)).split('v1=')[1]!;
  const other = '0'.repeat(64);
  // Stripe's own header shape, with a v0 and the debug entries it may add.
  const full = `t=${now},v1=${other},v1=${sig},v0=${other},secret=whsec_****PzVt,destination=we_1TN7,payload=a25aefc6`;
  assert.deepEqual(await verifySignature(body, full, WHSEC, now), { ok: true });
  assert.deepEqual(await verifySignature(body, `t=${now},v0=${sig}`, WHSEC, now), { ok: false, reason: 'malformed' });
  assert.deepEqual(await verifySignature(body, `t=${now},v1=${other},v0=${sig}`, WHSEC, now), { ok: false, reason: 'no_match' });
});

test('stripe: a session is read from Stripe\'s object only; the checkout link must be on Stripe\'s host', () => {
  const s = sessionView({ object: 'checkout.session', id: 'cs_test_abcdefgh1234', status: 'complete', payment_status: 'paid', amount_total: 2000, currency: 'usd', payment_intent: { id: 'pi_123456789' }, client_reference_id: 'top_1', livemode: false, url: null });
  assert.deepEqual(s, { id: 'cs_test_abcdefgh1234', status: 'complete', paymentStatus: 'paid', amountTotalCents: 2000, currency: 'usd', paymentIntent: 'pi_123456789', topupId: 'top_1', livemode: false, url: null });
  assert.equal(sessionView({ object: 'checkout.session', id: 'cs_test_abcdefgh1234', metadata: { topup_id: 'top_2' } })?.topupId, 'top_2');
  assert.equal(sessionView({ object: 'checkout.session', id: 'cs_test_abcdefgh1234', amount_total: '2000' })?.amountTotalCents, null);
  for (const bad of [null, 'cs_test_x', {}, { object: 'charge', id: 'cs_test_abcdefgh1234' }, { object: 'checkout.session', id: '../v1/refunds' }]) assert.equal(sessionView(bad), null);
  assert.equal(isCheckoutUrl('https://checkout.stripe.com/c/pay/cs_test_1#x'), true);
  for (const bad of ['http://checkout.stripe.com/c/pay/x', 'https://checkout.stripe.com.evil.example/c', 'https://evil.example/?https://checkout.stripe.com', 'javascript:alert(1)', '']) assert.equal(isCheckoutUrl(bad), false, bad);
  assert.equal(centsOf(20_000_000), 2000);
});

test('stripe settings: off without a key and a webhook secret; the key says test or live; a test key never sells real credit', () => {
  const on = { TOPUPS_ENABLED: 'true', TOPUP_METHODS: 'stripe' };
  assert.deepEqual(parsePayments({}).stripe, { on: false, reason: 'not_configured' });
  assert.deepEqual(parsePayments({ STRIPE_SECRET_KEY: 'pk_test_abcdefghijklmnop', STRIPE_WEBHOOK_SECRET: WHSEC }).stripe, { on: false, reason: 'bad_key' });
  assert.deepEqual(parsePayments({ STRIPE_SECRET_KEY: SK_TEST }).stripe, { on: false, reason: 'no_webhook_secret' });
  assert.deepEqual(parsePayments({ STRIPE_SECRET_KEY: SK_TEST, STRIPE_WEBHOOK_SECRET: 'nope' }).stripe, { on: false, reason: 'no_webhook_secret' });

  const test_ = parsePayments({ ...on, STRIPE_SECRET_KEY: SK_TEST, STRIPE_WEBHOOK_SECRET: WHSEC });
  assert.equal(test_.stripe.on && test_.stripe.live, false);
  assert.deepEqual(methodStatus(test_, 'stripe'), { ok: false, reason: 'stripe_test_key' });
  assert.deepEqual(methodStatus(parsePayments({ ...on, TOPUP_TESTNET_OK: 'true', STRIPE_SECRET_KEY: SK_TEST, STRIPE_WEBHOOK_SECRET: WHSEC }), 'stripe'), { ok: true });

  const live = parsePayments({ ...on, STRIPE_SECRET_KEY: SK_LIVE, STRIPE_WEBHOOK_SECRET: WHSEC });
  assert.equal(live.stripe.on && live.stripe.live, true);
  assert.deepEqual(methodStatus(live, 'stripe'), { ok: true });
  // Not in TOPUP_METHODS (the default): off, whatever the keys say.
  assert.deepEqual(methodStatus(parsePayments({ TOPUPS_ENABLED: 'true', STRIPE_SECRET_KEY: SK_LIVE, STRIPE_WEBHOOK_SECRET: WHSEC }), 'stripe'), { ok: false, reason: 'method_off' });
  assert.deepEqual(['usdc_signed', 'usdc_transfer', 'stripe', 'paypal'].map((m) => sourceOf(m as never)), ['usdc', 'usdc', 'stripe', 'paypal']);
});

// ---------- stripe connect: bank payouts ----------

test('bank payouts: off by default; need the method, a key, and a live key outside test places', () => {
  const on = { PAYOUT_METHODS: 'usdc_base,stripe_connect' };
  assert.deepEqual(parsePayments({ STRIPE_SECRET_KEY: SK_LIVE }).payouts.stripe, { on: false, reason: 'method_off' });
  assert.deepEqual(parsePayments(on).payouts.stripe, { on: false, reason: 'not_configured' });
  assert.deepEqual(parsePayments({ ...on, STRIPE_SECRET_KEY: 'pk_live_abcdefghijklmnop' }).payouts.stripe, { on: false, reason: 'bad_key' });
  assert.deepEqual(parsePayments({ ...on, STRIPE_SECRET_KEY: SK_TEST }).payouts.stripe, { on: false, reason: 'test_key' });
  // No webhook secret is needed to pay out: nothing here listens for events.
  assert.deepEqual(parsePayments({ ...on, STRIPE_SECRET_KEY: SK_LIVE }).payouts.stripe, { on: true, live: true, secretKey: SK_LIVE, feeFixedMicro: 2_250_000, feeBps: 25, country: 'US' });
  const test_ = parsePayments({ ...on, STRIPE_SECRET_KEY: SK_TEST, TOPUP_TESTNET_OK: 'true', PAYOUT_STRIPE_FEE_FIXED_MICRO: '0', PAYOUT_STRIPE_FEE_BPS: '100' }).payouts.stripe;
  assert.deepEqual(test_, { on: true, live: false, secretKey: SK_TEST, feeFixedMicro: 0, feeBps: 100, country: 'US' });
  assert.equal((parsePayments({ ...on, STRIPE_SECRET_KEY: SK_LIVE, PAYOUT_STRIPE_FEE_BPS: '99999' }).payouts.stripe as { feeBps: number }).feeBps, 25);
});

test('bank payouts: the fee comes out of the seller\'s payout, the transfer is whole cents, and nothing is lost', () => {
  const fee = { feeFixedMicro: 2_250_000, feeBps: 25 };
  // US$10.00: fee 2.25 + 0.025 = 2.275. 7.725 left: 772 cents go out and half a cent stays with the seller.
  assert.deepEqual(stripePayoutSplit(10_000_000, fee), { feeMicro: 2_275_000, transferCents: 772, takenMicro: 9_995_000 });
  assert.deepEqual(stripePayoutSplit(100_000_000, fee), { feeMicro: 2_500_000, transferCents: 9750, takenMicro: 100_000_000 });
  // A payout the fee would eat is not made at all: nothing is taken.
  assert.deepEqual(stripePayoutSplit(2_000_000, fee), { feeMicro: 2_255_000, transferCents: 0, takenMicro: 0 });
  assert.deepEqual(stripePayoutSplit(1_120_000, { feeFixedMicro: 0, feeBps: 0 }), { feeMicro: 0, transferCents: 112, takenMicro: 1_120_000 });
  for (const g of [1, 9_999, 10_000, 2_275_001, 2_285_000, 12_345_678, 999_999_999]) {
    const s = stripePayoutSplit(g, fee);
    assert.ok(s.takenMicro <= g, String(g));
    assert.ok(s.takenMicro === 0 || s.takenMicro === s.transferCents * 10_000 + s.feeMicro, String(g));
    assert.ok(g - s.takenMicro < 10_000 || s.transferCents === 0, String(g));
  }
});

test('bank payouts: a ready seller needs no address and no tax form; an unready one is blocked', () => {
  const base = { ...facts, taxFormOk: false };
  assert.deepEqual(payable({ ...base, stripe: { ready: true } }).blockers, []);
  assert.deepEqual(payable({ ...base, stripe: { ready: false } }).blockers, ['stripe_not_ready']);
  assert.deepEqual(payable({ ...base, hasAddress: false, stripe: { ready: false } }).blockers, ['no_payout_address']);
  assert.deepEqual(payable({ ...base, addressActive: false, stripe: { ready: true } }).blockers, ['address_waiting']);
  assert.deepEqual(payable({ ...base, stripe: null }).blockers, ['no_tax_form']);
  assert.equal(payable({ ...base, stripe: { ready: true }, onHold: true }).payableMicro, 0);
});

test('stripe connect: an account and a transfer are read without any personal detail; the form link must be on Stripe\'s host', () => {
  const a = accountView({ object: 'account', id: 'acct_1ABCDEFGH2345678', country: 'US', details_submitted: true, payouts_enabled: true, capabilities: { transfers: 'active' }, individual: { first_name: 'Ada', ssn_last_4: '1234' }, external_accounts: { data: [{ last4: '6789' }] } });
  assert.deepEqual(a, { id: 'acct_1ABCDEFGH2345678', country: 'US', detailsSubmitted: true, payoutsEnabled: true, transfers: 'active', ready: true });
  assert.equal(accountView({ object: 'account', id: 'acct_1ABCDEFGH2345678', payouts_enabled: true, capabilities: { transfers: 'pending' } })?.ready, false);
  assert.equal(accountView({ object: 'account', id: 'acct_1ABCDEFGH2345678', payouts_enabled: false, capabilities: { transfers: 'active' } })?.ready, false);
  for (const bad of [null, {}, { object: 'customer', id: 'acct_1ABCDEFGH2345678' }, { object: 'account', id: '../v1/payouts' }]) assert.equal(accountView(bad), null);
  assert.deepEqual(transferView({ object: 'transfer', id: 'tr_1ABCDEFGH2345678', amount: 772, currency: 'usd', destination: { id: 'acct_1ABCDEFGH2345678' }, reversed: false, livemode: true }), { id: 'tr_1ABCDEFGH2345678', amountCents: 772, currency: 'usd', destination: 'acct_1ABCDEFGH2345678', reversed: false, livemode: true });
  assert.equal(transferView({ object: 'transfer', id: 'tr_1ABCDEFGH2345678', amount: '772' }), null);
  assert.equal(isConnectUrl('https://connect.stripe.com/setup/e/acct_1/abc'), true);
  for (const bad of ['http://connect.stripe.com/setup', 'https://connect.stripe.com.evil.example/setup', 'https://checkout.stripe.com/x', 'javascript:alert(1)', '']) assert.equal(isConnectUrl(bad), false, bad);
});
