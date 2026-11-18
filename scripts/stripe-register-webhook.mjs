// Registers the production Stripe webhook endpoint and stores its signing secret as a Worker secret, in one go
// (PAYMENTS.md section 9, step 8). The secret goes from Stripe's reply straight into `wrangler secret put` through a
// pipe: it is never printed, never written to a file, and nobody has to copy it out of the Stripe dashboard.
//
//   node scripts/stripe-register-webhook.mjs            live: register, then store the secret in production
//   node scripts/stripe-register-webhook.mjs --check    sandbox: register a throwaway endpoint, check the reply, delete it
//
// Needs the Stripe CLI signed in (`stripe login`) with access to the live account, and Wrangler signed in.
// Safe to run again: it stops when the endpoint already exists (a signing secret is shown only once, at creation).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const URL_LIVE = 'https://sellyoursoul.dev/api/webhooks/stripe';
// The events src/api/topups.ts handles. Nothing else is asked for.
const EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.expired',
  'refund.created',
  'refund.updated',
  'refund.failed',
  'charge.dispute.created',
  'charge.dispute.closed',
];
// The payload version the handler was run against with real Stripe events (18 Nov 2026). Pinned, so a later change
// of the account's default version does not change what this endpoint receives.
const API_VERSION = '2025-05-28.basil';

const check = process.argv.includes('--check');
const home = process.env.USERPROFILE || process.env.HOME || '';
const local = join(home, '.stripe', 'bin', process.platform === 'win32' ? 'stripe.exe' : 'stripe');
const stripe = existsSync(local) ? local : 'stripe';

const mask = (t) => String(t ?? '').replace(/whsec_[A-Za-z0-9]+/g, '<signing secret>').replace(/(sk|rk)_(test|live)_[A-Za-z0-9]+/g, '<key>').replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '<email>');
const run = (args, opts = {}) => spawnSync(stripe, args, { encoding: 'utf8', timeout: 60_000, ...opts });
const jsonOf = (out) => {
  const i = String(out ?? '').indexOf('{');
  try {
    return i < 0 ? null : JSON.parse(String(out).slice(i));
  } catch {
    return null;
  }
};
const fail = (msg) => {
  console.log(msg);
  process.exit(1);
};

// 1. Which account. The CLI's active profile decides where a command lands, so pick it on purpose.
const who = run(['whoami']);
if (who.status !== 0) fail('The Stripe CLI is not signed in. Run `stripe login`, approve it in the browser, then run this again.');
const liveLine = /^\s*(.+?)\s+(acct_[A-Za-z0-9]+)\s+live\b/m.exec(who.stdout ?? '');
const sandboxLine = /^\s*(?:└─\s*)?(.+?)\s+(acct_[A-Za-z0-9]+)\s+sandbox\b/m.exec(who.stdout ?? '');
const target = check ? sandboxLine : liveLine;
if (!target) fail(check ? 'No sandbox is authorized for the CLI. Run `stripe login` and tick one.' : 'The CLI has no live-mode access. Run `stripe login` and tick live mode for the account.');
const [, name, account] = target;
const modeArgs = check ? [] : ['--live'];
const sw = run(['switch', account, ...modeArgs]);
if (sw.status !== 0) fail(`Could not switch the CLI to ${account}: ${mask(sw.stderr).slice(0, 200)}`);
console.log(`${check ? 'Sandbox check' : 'LIVE'}: ${name.trim()} (${account})`);

// 2. Never make a second endpoint for the same URL.
const url = check ? 'https://example.com/sell-your-soul-webhook-check' : URL_LIVE;
const list = jsonOf(run(['webhook_endpoints', 'list', '--limit', '100', ...modeArgs]).stdout);
if (!list || !Array.isArray(list.data)) fail('Could not list the existing webhook endpoints. Nothing was changed.');
const existing = list.data.find((e) => e.url === url);
if (existing && !check) {
  fail(`An endpoint for ${url} already exists (${existing.id}, ${existing.status}). Nothing was changed.\nIts signing secret cannot be read again. To start over, delete it with: stripe webhook_endpoints delete ${existing.id} --live`);
}

// 3. Create it. Stripe shows the signing secret in this reply and never again.
const created = run([
  'webhook_endpoints', 'create', ...modeArgs, '--confirm',
  '--url', url,
  '--api-version', API_VERSION,
  '--description', 'Sell Your Soul card top-ups',
  ...EVENTS.flatMap((e) => ['--enabled-events', e]),
]);
const ep = jsonOf(created.stdout);
if (created.status !== 0 || !ep || typeof ep.id !== 'string') fail(`Stripe did not create the endpoint: ${mask(created.stderr || created.stdout).slice(0, 400)}`);
const secret = typeof ep.secret === 'string' && /^whsec_[A-Za-z0-9]{16,250}$/.test(ep.secret) ? ep.secret : null;
const remove = () => run(['webhook_endpoints', 'delete', ep.id, ...modeArgs, '--confirm']);
console.log(`Endpoint ${ep.id}: ${ep.status}, live ${ep.livemode}, version ${ep.api_version}, ${(ep.enabled_events ?? []).length} event types.`);

if (check) {
  const d = remove();
  const ok = secret !== null && ep.livemode === false && ep.api_version === API_VERSION && (ep.enabled_events ?? []).length === EVENTS.length;
  console.log(`Signing secret in the reply: ${secret ? 'yes' : 'NO'}. Throwaway endpoint deleted: ${d.status === 0 ? 'yes' : 'NO, delete ' + ep.id + ' by hand'}.`);
  console.log(ok ? 'CHECK PASSED: the live run will work the same way.' : 'CHECK FAILED.');
  process.exit(ok ? 0 : 1);
}

if (!secret || ep.livemode !== true) {
  remove();
  fail('The reply had no signing secret, or was not live. The endpoint was deleted again; nothing else was changed.');
}

// 4. Hand the secret to Wrangler through its standard input. Production is the top-level environment (--env=).
const put = spawnSync('npx wrangler secret put STRIPE_WEBHOOK_SECRET --env=', { input: secret + '\n', encoding: 'utf8', shell: true, timeout: 120_000 });
if (put.status !== 0) {
  remove();
  fail(`Wrangler did not store the secret, so the endpoint was deleted again and nothing is half done.\n${mask(put.stderr || put.stdout).slice(-400)}`);
}
console.log('Signing secret stored as the Worker secret STRIPE_WEBHOOK_SECRET (production). It was not shown or saved anywhere else.');
console.log('Done. Stripe now sends card events to ' + URL_LIVE);
