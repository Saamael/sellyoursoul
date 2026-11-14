// Monthly payout run, step 1 of 2 (PAYMENTS.md, flow D). Read-only: it moves no money and changes no data.
//
//   ADMIN_SECRET=... node scripts/payouts.ts https://sellyoursoul.dev [--csv]
//
// 1. Fetches the founder's payout report from the Worker (GET /api/admin/payouts/report).
// 2. Downloads OFAC's list of sanctioned ETH addresses fresh (they hold on Base) and stops if the download looks broken.
// 3. Screens every payable seller's payout address. A hit is never paid: it goes to "Held" with the reason.
// 4. Prints what to send: one line per seller with the exact USDC amount and address. --csv prints a CSV instead.
//
// Step 2 is by hand: send each amount in USDC on Base from the house wallet, then record it with
//   curl -X POST $SITE/api/admin/payouts -H "Authorization: Bearer $ADMIN_SECRET" \
//        -H "Content-Type: application/json" -d '{"soul_id":"...","amount_micro":...,"tx_hash":"0x..."}'
// The Worker checks the transfer on chain (from the house wallet, to that address, that amount) before it books it.
//
// The secret is read from the environment only and never printed.
import { MIN_LIST_SIZE, OFAC_ETH_LIST_URL, parseList, screen } from '../src/payments/sanctions.ts';
import { usdcString } from '../src/payments/chains.ts';

interface Row {
  soul_id: string;
  name: string | null;
  slug: string;
  payableMicro: number;
  availableMicro: number;
  blockers: string[];
  payout_address: string | null;
  tax_form: string | null;
  flags: string[];
}

const site = (process.argv[2] ?? '').replace(/\/$/, '');
const asCsv = process.argv.includes('--csv');
const secret = process.env.ADMIN_SECRET ?? '';
if (!/^https?:\/\//.test(site) || secret.length < 32) {
  console.error('usage: ADMIN_SECRET=... node scripts/payouts.ts <site-url> [--csv]  (ADMIN_SECRET must be at least 32 characters)');
  process.exit(2);
}

const report = await fetch(`${site}/api/admin/payouts/report`, { headers: { Authorization: `Bearer ${secret}` } });
if (!report.ok) {
  console.error(`The report failed with HTTP ${report.status}. Nothing was paid.`);
  process.exit(1);
}
const body = (await report.json()) as { period: string; souls: Row[] };

const listRes = await fetch(OFAC_ETH_LIST_URL);
const list = listRes.ok ? parseList(await listRes.text()) : new Set<string>();
if (list.size < MIN_LIST_SIZE) {
  console.error(`The sanctions list came back with ${list.size} addresses (HTTP ${listRes.status}), which looks broken. Stopping; nothing was paid.`);
  process.exit(1);
}

const payable = body.souls.filter((s) => s.payableMicro > 0 && s.payout_address);
const hits = new Set(screen(payable.map((s) => s.payout_address!), list).map((a) => a.toLowerCase()));
const send = payable.filter((s) => !hits.has(s.payout_address!.toLowerCase()));
const held = [
  ...payable.filter((s) => hits.has(s.payout_address!.toLowerCase())).map((s) => ({ s, why: 'address is on the OFAC list: do not pay, keep the balance, get advice' })),
  ...body.souls.filter((s) => s.payableMicro === 0 && s.availableMicro > 0).map((s) => ({ s, why: s.blockers.join(', ') || 'not payable' })),
];
const flagged = send.filter((s) => s.flags.length > 0);

if (asCsv) {
  console.log('soul_id,slug,amount_usdc,amount_micro,address,tax_form,flags');
  for (const s of send) console.log([s.soul_id, s.slug, usdcString(s.payableMicro), s.payableMicro, s.payout_address, s.tax_form ?? '', s.flags.join(' ')].join(','));
  process.exit(0);
}

const total = send.reduce((n, s) => n + s.payableMicro, 0);
console.log(`Payout run for ${body.period}. Sanctions list: ${list.size} addresses, downloaded just now.`);
console.log(`To send: ${send.length} seller(s), ${usdcString(total)} USDC in total, on Base, from the house wallet.\n`);
for (const s of send) console.log(`  ${usdcString(s.payableMicro).padStart(14)} USDC  ->  ${s.payout_address}  (${s.slug}, ${s.soul_id})`);
if (flagged.length) {
  console.log('\nLook before paying (not blocked, but unusual):');
  for (const s of flagged) console.log(`  ${s.slug}: ${s.flags.join(', ')}`);
}
if (held.length) {
  console.log('\nHeld this month:');
  for (const { s, why } of held) console.log(`  ${s.slug}: ${why}`);
}
console.log('\nAfter each transfer, record it with POST /api/admin/payouts (soul_id, amount_micro, tx_hash).');
