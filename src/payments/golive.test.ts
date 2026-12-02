// x402 go-live: the production vars in wrangler.jsonc, read as they will deploy. With the placeholder address x402
// stays off; with a real address the only change is x402 on Base mainnet through PayAI, while USDC top-ups stay
// off and preview stays on test USDC.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { methodStatus, parsePayments, parseX402, topUpsOpen, type PaymentsEnv } from './config.ts';

function wranglerVars(): { prod: PaymentsEnv & Record<string, string>; preview: PaymentsEnv & Record<string, string> } {
  const raw = readFileSync(path.resolve(import.meta.dirname, '../../wrangler.jsonc'), 'utf8').replace(/^\uFEFF/, '');
  // Comments in this file sit on their own lines; trailing commas are allowed in JSONC.
  const json = raw.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').replace(/,(\s*[}\]])/g, '$1');
  const j = JSON.parse(json);
  return { prod: j.vars, preview: j.env.preview.vars };
}

// A made-up address for the test, never a real wallet.
const TEST_WALLET = `0x${'5a'.repeat(20)}`;

test('go-live: production x402 follows HOUSE_WALLET (placeholder = off; a real address = on, paying that address)', () => {
  const { prod } = wranglerVars();
  if (prod.HOUSE_WALLET === 'REPLACE_WITH_PUBLIC_HOUSE_ADDRESS') {
    assert.deepEqual(parseX402(prod), { on: false, reason: 'no_wallet' });
    return;
  }
  // A public address only: 0x plus 40 hex characters, never a key.
  assert.match(prod.HOUSE_WALLET ?? '', /^0x[0-9a-fA-F]{40}$/);
  const x = parseX402(prod);
  assert.ok(x.on);
  assert.equal(x.payTo, prod.HOUSE_WALLET);
  assert.equal(x.network.caip2, 'eip155:8453');
});

test('go-live: a real address turns on x402 on Base mainnet through PayAI, and nothing else in USDC', () => {
  const { prod } = wranglerVars();
  const env = { ...prod, HOUSE_WALLET: TEST_WALLET };
  const x = parseX402(env);
  assert.ok(x.on);
  assert.equal(x.network.caip2, 'eip155:8453');
  assert.equal(x.network.testnet, false);
  assert.equal(x.facilitatorUrl, 'https://facilitator.payai.network');
  assert.equal(x.cdp, null);
  assert.equal(x.payTo, TEST_WALLET);
  const cfg = parsePayments(env);
  assert.deepEqual(methodStatus(cfg, 'usdc_signed'), { ok: false, reason: 'method_off' });
  assert.deepEqual(methodStatus(cfg, 'usdc_transfer'), { ok: false, reason: 'method_off' });
  assert.ok(!topUpsOpen(cfg).methods.some((m) => m === 'usdc_signed' || m === 'usdc_transfer'));
  assert.equal(cfg.topups.rpcUrl, 'https://mainnet.base.org');
  // New wallets get the free start /llms.txt promises: 100 a day for everyone together (Igor, 2 Dec 2026).
  assert.equal(prod.X402_FREE_STARTS_PER_DAY, '100');
});

test('go-live: preview stays on test USDC', () => {
  const { preview } = wranglerVars();
  const x = parseX402({ ...preview, HOUSE_WALLET: TEST_WALLET });
  assert.ok(x.on);
  assert.equal(x.network.testnet, true);
  assert.notEqual(preview.TOPUP_TESTNET_OK, undefined);
});
