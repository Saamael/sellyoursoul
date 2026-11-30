// Pays for one answer on Sell Your Soul with x402, from a buyer wallet (TEST-PAYMENT.md). A person runs this; an
// agent never does, and never sees the key.
//
//   cd scripts/x402-buyer && npm install
//   read -rs BUYER_PRIVATE_KEY && export BUYER_PRIVATE_KEY      # the buyer wallet's key, typed, never echoed
//   node buy.mjs --pay-to 0xYourHouseAddress --soul the-lightkeeper --question "..."
//
// Steps: ask with no payment (402, nothing charged) -> check the terms against what you expect -> show them and wait
// for "pay" -> sign one USDC transferWithAuthorization (EIP-3009) for exactly that amount -> ask again with it.
// The key only signs locally; it is never sent, printed or written. The server settles only a delivered answer, so an
// off-topic or refused question signs but costs nothing (the authorization expires unused).
//
// Options: --base <url> (default https://sellyoursoul.dev), --max-cents <n> (default 20, refuses dearer terms),
//          --context '{"engine":"Corona"}', --yes (skip the prompt).
import { createInterface } from 'node:readline/promises';
import { randomBytes } from 'node:crypto';
import { privateKeyToAccount } from 'viem/accounts';

const USDC = {
  'eip155:8453': { chainId: 8453, asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', label: 'Base (real USDC)', scan: 'https://basescan.org/tx/' },
  'eip155:84532': { chainId: 84532, asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', label: 'Base Sepolia (test USDC)', scan: 'https://sepolia.basescan.org/tx/' },
};

function args(argv) {
  const o = { base: 'https://sellyoursoul.dev', maxCents: 20, yes: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = () => { if (i + 1 >= argv.length) fail(`${a} needs a value`); return argv[++i]; };
    if (a === '--base') o.base = v().replace(/\/+$/, '');
    else if (a === '--pay-to') o.payTo = v();
    else if (a === '--soul') o.soul = v();
    else if (a === '--question') o.question = v();
    else if (a === '--context') o.context = JSON.parse(v());
    else if (a === '--max-cents') o.maxCents = Number(v());
    else if (a === '--yes') o.yes = true;
    else fail(`unknown option ${a}`);
  }
  if (!/^0x[0-9a-fA-F]{40}$/.test(o.payTo ?? '')) fail('--pay-to <the house address you expect to receive the money> is required');
  if (!o.soul || !o.question) fail('--soul <slug or soul_id> and --question "<text>" are required');
  if (!(o.maxCents > 0 && o.maxCents <= 100)) fail('--max-cents must be between 1 and 100');
  return o;
}

function fail(msg) {
  console.error(`stopped: ${msg}`);
  process.exit(1);
}

const b64json = (v) => Buffer.from(JSON.stringify(v), 'utf8').toString('base64');
const unb64 = (t) => { try { return JSON.parse(Buffer.from(t, 'base64').toString('utf8')); } catch { return null; } };
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();

const o = args(process.argv.slice(2));
const pk = (process.env.BUYER_PRIVATE_KEY ?? '').trim();
if (!/^(0x)?[0-9a-fA-F]{64}$/.test(pk)) fail('BUYER_PRIVATE_KEY is not set (64 hex characters, with or without 0x)');
const account = privateKeyToAccount(pk.startsWith('0x') ? pk : `0x${pk}`);
if (same(account.address, o.payTo)) fail('the buyer wallet is the house wallet; use a separate buyer wallet');

let soulId = o.soul;
if (!soulId.startsWith('soul_')) {
  const r = await fetch(`${o.base}/api/souls/${encodeURIComponent(soulId)}`);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.soul_id) fail(`soul "${o.soul}" not found (${r.status})`);
  soulId = j.soul_id;
}
const body = JSON.stringify({ soul_id: soulId, question: o.question, ...(o.context ? { context: o.context } : {}) });
const post = (headers = {}) => fetch(`${o.base}/api/x402/ask`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

// 1. No payment: the terms.
const first = await post();
if (first.status !== 402) fail(`expected 402 with terms, got ${first.status}: ${(await first.text()).slice(0, 300)}`);
const challenge = unb64(first.headers.get('PAYMENT-REQUIRED') ?? '');
const req = challenge?.accepts?.[0];
if (!req) fail('no PAYMENT-REQUIRED terms in the 402');
const net = USDC[req.network];
if (!net) fail(`unknown network ${req.network}`);
if (req.scheme !== 'exact') fail(`unexpected scheme ${req.scheme}`);
if (!same(req.asset, net.asset)) fail(`asset ${req.asset} is not USDC on ${net.label}`);
if (!same(req.payTo, o.payTo)) fail(`the server asks to pay ${req.payTo}, not the address you gave (${o.payTo})`);
const amount = BigInt(req.amount);
if (amount <= 0n || amount > BigInt(o.maxCents) * 10_000n) fail(`amount ${req.amount} is above --max-cents ${o.maxCents}`);

console.log(`Soul:     ${o.soul} (${soulId})`);
console.log(`Network:  ${req.network}, ${net.label}`);
console.log(`Amount:   ${Number(amount) / 1e6} USDC (${req.amount} base units)`);
console.log(`Pay to:   ${req.payTo}`);
console.log(`From:     ${account.address}`);
if (!o.yes) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = (await rl.question('Type "pay" to sign this one payment: ')).trim();
  rl.close();
  if (a !== 'pay') fail('not paid');
}

// 2. Sign exactly these terms.
const now = Math.floor(Date.now() / 1000);
const timeout = Math.min(Math.max(Number(req.maxTimeoutSeconds) || 300, 60), 600);
const authorization = {
  from: account.address,
  to: req.payTo,
  value: String(req.amount),
  validAfter: String(now - 10),
  validBefore: String(now + timeout),
  nonce: `0x${randomBytes(32).toString('hex')}`,
};
const signature = await account.signTypedData({
  domain: { name: req.extra?.name, version: req.extra?.version, chainId: net.chainId, verifyingContract: req.asset },
  types: {
    TransferWithAuthorization: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'value', type: 'uint256' },
      { name: 'validAfter', type: 'uint256' },
      { name: 'validBefore', type: 'uint256' },
      { name: 'nonce', type: 'bytes32' },
    ],
  },
  primaryType: 'TransferWithAuthorization',
  message: { ...authorization, value: BigInt(authorization.value), validAfter: BigInt(authorization.validAfter), validBefore: BigInt(authorization.validBefore) },
});
const payment = { x402Version: 2, accepted: req, payload: { signature, authorization }, ...(challenge.resource ? { resource: challenge.resource } : {}) };

// 3. Ask with the payment.
const r = await post({ 'PAYMENT-SIGNATURE': b64json(payment) });
const text = await r.text();
let j = null;
try { j = JSON.parse(text); } catch { /* shown raw below */ }
const receipt = unb64(r.headers.get('PAYMENT-RESPONSE') ?? '');
console.log(`\nHTTP ${r.status}`);
if (!j) { console.log(text.slice(0, 600)); process.exit(1); }
console.log(`status:   ${j.status ?? j.code}`);
if (j.funding) console.log(`funding:  ${j.funding}${j.funding === 'free' ? ' (free start: verified, NOT settled, nothing moved)' : ''}`);
if (j.cost) console.log(`charged:  ${j.cost.charged_micro ?? 0} micro-USD (${j.cost.display ?? ''})`);
if (receipt) {
  console.log(`receipt:  success=${receipt.success} network=${receipt.network}`);
  if (receipt.transaction) console.log(`tx:       ${net.scan}${receipt.transaction}`);
} else {
  console.log('receipt:  none (nothing was settled)');
}
if (j.answer) console.log(`\n${String(j.answer).slice(0, 700)}${String(j.answer).length > 700 ? ' ...' : ''}`);
else if (j.message || j.error) console.log(`\n${j.message ?? JSON.stringify(j.error).slice(0, 400)}`);
