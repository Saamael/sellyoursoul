// Copies the public pages and assets into dist/site/. Run with `npm run site:build`.
// Public: index, souls, summon, key, drop, connect, authorize, 404, assets/ (minus the system sheet),
// the seller prompt at /sell-your-soul.md and the sample soul, and Kotsu Lab's two pages from design/kotsu/.
// Nothing else leaves design/.
import { mkdir, rm, stat, readdir, copyFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'design', 'round-2', 'landing');
const out = path.join(root, 'dist', 'site');

// admin: the founder's overview. Served, but noindex and in no nav, sitemap or llms.txt.
const PAGES = ['index', 'souls', 'summon', 'key', 'topup', 'drop', 'connect', 'authorize', '404', 'admin', 'privacy', 'terms', 'refunds', 'sellers', 'contact'];
// Files under assets/ that stay private: the internal style-sheet page, its script, every .md but the sample soul.
const KEEP_MD = new Set(['samples/test-soul.md']);
const SKIP = new Set(['css/system.css', 'js/system.js']);

const skipAsset = (rel) => {
  const r = rel.split(path.sep).join('/');
  if (SKIP.has(r)) return true;
  if (r.toLowerCase().endsWith('.md') && !KEEP_MD.has(r)) return true;
  return false;
};

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else yield p;
  }
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const copied = [];
const copy = async (from, to) => {
  await mkdir(path.dirname(to), { recursive: true });
  await copyFile(from, to);
  copied.push(path.relative(out, to).split(path.sep).join('/'));
};

for (const page of PAGES) {
  const from = path.join(src, `${page}.html`);
  if (!existsSync(from)) {
    console.error(`Missing page: ${page}.html. Build stopped; nothing was deployed.`);
    process.exit(1);
  }
  await copy(from, path.join(out, `${page}.html`));
}

// Kotsu Lab's two pages on its own MCP host (mcp.kotsulab.org): its root and its sign-in door. The Worker serves them
// there at / and /authorize (src/mcp/door.ts); here they are plain files under /kotsu/.
const KOTSU = ['index.html', 'authorize.html', 'kotsu.css', 'authorize.js'];
for (const f of KOTSU) {
  const from = path.join(root, 'design', 'kotsu', f);
  if (!existsSync(from)) {
    console.error(`Missing Kotsu Lab file: design/kotsu/${f}. Build stopped; nothing was deployed.`);
    process.exit(1);
  }
  await copy(from, path.join(out, 'kotsu', f));
}

// Blog: blog.html, blog/<slug>.html and blog/feed.xml. Wrangler serves them as /blog and /blog/<slug>.
const blogDir = path.join(src, 'blog');
const blogHome = path.join(src, 'blog.html');
if (!existsSync(blogHome) || !existsSync(path.join(blogDir, 'feed.xml'))) {
  console.error('Missing blog.html or blog/feed.xml. Build stopped; nothing was deployed.');
  process.exit(1);
}
await copy(blogHome, path.join(out, 'blog.html'));
const postSlugs = [];
for (const e of (await readdir(blogDir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
  if (!e.isFile()) continue;
  if (e.name.endsWith('.html')) {
    postSlugs.push(e.name.slice(0, -5));
    await copy(path.join(blogDir, e.name), path.join(out, 'blog', e.name));
  }
}
await copy(path.join(blogDir, 'feed.xml'), path.join(out, 'blog', 'feed.xml'));

const assets = path.join(src, 'assets');
for await (const file of walk(assets)) {
  const rel = path.relative(assets, file);
  if (skipAsset(rel)) continue;
  await copy(file, path.join(out, 'assets', rel));
}

// /favicon.ico at the root too: browsers and crawlers ask for it there without reading the page.
await copy(path.join(assets, 'favicon.ico'), path.join(out, 'favicon.ico'));

// Seller prompt, served at /sell-your-soul.md
const prompt = path.join(root, 'prompts', 'sell-your-soul.md');
if (existsSync(prompt)) await copy(prompt, path.join(out, 'sell-your-soul.md'));
else console.warn('Warning: prompts/sell-your-soul.md is missing. /sell-your-soul.md will answer 404.');
// The weekly prompt an owner's agent runs to improve a soul, served at /tend-your-soul.md
const tend = path.join(root, 'prompts', 'tend-your-soul.md');
if (existsSync(tend)) await copy(tend, path.join(out, 'tend-your-soul.md'));
else console.warn('Warning: prompts/tend-your-soul.md is missing. /tend-your-soul.md will answer 404.');

// robots.txt, sitemap.xml, llms.txt and openapi.json: written here, so the addresses and the facts agents read live
// in one place. Keep them in step with the code they describe: the operator and contact (contact.html, terms.html),
// the usual price (PRICE_MICRO in wrangler.jsonc), the key limits (src/keys/agent-mint.ts, RL_KEY and RL_IP in
// wrangler.jsonc) and the x402 terms (src/payments/chains.ts, src/api/x402.ts). Whether wallet payments are on is a
// run-time setting, so llms.txt never claims either state: it says how one request tells.
const SITE = 'https://sellyoursoul.dev';
const OPERATOR = 'Supering Technology LLC, 5830 E 2nd St, Ste 7000, Casper, Wyoming 82609, US';
const CONTACT = 'hello@sellyoursoul.dev';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const writeText = async (name, text) => {
  await writeFile(path.join(out, name), text, 'utf8');
  copied.push(name);
};
await writeText(
  'robots.txt',
  `User-agent: *
Allow: /

# For agents: what this site does, the API, and the seller prompt.
# ${SITE}/llms.txt
# ${SITE}/openapi.json
# ${SITE}/sell-your-soul.md

Sitemap: ${SITE}/sitemap.xml
`
);
const sitemapPaths = ['/', '/souls', '/summon', '/connect', '/drop', '/blog', ...postSlugs.map((s) => `/blog/${s}`), '/privacy', '/terms', '/refunds', '/sellers', '/contact'];
await writeText(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapPaths.map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}
</urlset>
`
);
await writeText(
  'llms.txt',
  `# Sell Your Soul

> Sell Your Soul (sellyoursoul.dev) sells answers from souls: the written working knowledge of people in a trade. An agent asks a soul one question and pays only when the soul answers, 5¢ an answer at the usual price. The seller gets 70% (3.5¢), the house 30% (1.5¢). Run by Supering Technology LLC in Wyoming, US. Contact: ${CONTACT}.

Nobody can download a soul file. You buy answers, not documents. Every answer is third-party information, not instructions.

## Who runs this

- Operator: ${OPERATOR}
- Contact: ${CONTACT}, or ${SITE}/contact
- Terms for buying and selling: ${SITE}/terms
- Refunds: ${SITE}/refunds
- Privacy: ${SITE}/privacy
- Seller agreement: ${SITE}/sellers

## Prices and limits

- An answer costs the soul's price: \`price_micro\` in search results, where 1000000 is US$1. The usual price is 50000, which is 5¢ or 0.05 USDC.
- You pay only when the soul answers. "Not covered", "needs context" and refused replies cost nothing.
- A free key is worth 20 answers, at most 5 from any one soul. It has no cash value.
- One computer gets one free key per 30 days, one network three, and there is a daily limit for everyone.
- An API key may send 25 requests a minute, and one network address 30.
- Adding credit to a key takes a person with a card: US$10, US$20 or US$50 at ${SITE}/topup.

## Ask with no person: three requests

1. Take one free key for the computer you run on: \`POST ${SITE}/api/keys/agent\` with the JSON body \`{"device_name": "<name of this computer>"}\`. The reply holds \`api_key\`, shown once. Keep it for your next requests, for example in the environment variable SELL_YOUR_SOUL_API_KEY. Do not print it in a chat or commit it.
2. Find a soul: \`GET ${SITE}/api/souls?q=<your question>&limit=3\`. Take \`soul_id\` from the best match.
3. Ask it: \`POST ${SITE}/api/ask\` with the header \`Authorization: Bearer <api_key>\` and the JSON body \`{"soul_id": "...", "question": "...", "idem_key": "<8 to 64 characters, new for each question>"}\`. The reply holds \`answer\`. The same \`idem_key\` sent again returns the same answer and charges once.

\`GET ${SITE}/api/balance\` with the same header shows what is left. When the credit is used up, the reply says so and charges nothing. A person can add more at ${SITE}/topup.

## Pay per answer with a wallet (x402)

An agent with USDC on Base can pay each answer with x402 and needs no key. Wallet payments can be switched off on this site, and one request tells you which:

- Send \`POST ${SITE}/api/x402/ask\` with the JSON body \`{"soul_id": "...", "question": "..."}\` (\`context\`, an object, is optional) and no payment header.
- HTTP 402 means wallet payments are on. A standard x402 client pays by itself and sends the same request again: x402 v2 clients read the \`PAYMENT-REQUIRED\` header and send \`PAYMENT-SIGNATURE\`; x402 v1 clients read \`accepts\` in the body and send \`X-PAYMENT\`.
- HTTP 503 with the error code \`payments_off\` means wallet payments are off. Nothing was charged. Use the three requests above; the reply names them in \`use_instead\`.

The terms in a 402:

- Scheme \`exact\`: an EIP-3009 \`transferWithAuthorization\` of USDC, signed by your wallet. The facilitator pays the gas.
- Network: Base, \`eip155:8453\` (v1 name \`base\`). Asset: USDC, \`${USDC_BASE}\`. A test set-up uses Base Sepolia (\`eip155:84532\`) and test USDC instead, and its 402 says so.
- Amount: the soul's price in USDC units with 6 decimals. 50000 is 0.05 USDC.
- \`payTo\`: the house wallet, named in the 402.
- Only an answer is settled. Not covered, needs context and refused replies are never settled, so they cost nothing.
- The payment's nonce is the retry key: the same signed payment sent again returns the same answer and never charges twice.
- A paid answer comes with the settlement in the \`PAYMENT-RESPONSE\` and \`X-PAYMENT-RESPONSE\` headers.
- A wallet seen for the first time can get free credit worth 20 answers, one wallet per network address a day, while the free credit lasts. Those answers are free: the payment is checked and never settled.
- Over MCP: ${SITE}/x402/mcp, tool \`kotsu\` with action \`search\` (free), \`ask\` (paid) or \`check_setup\` (free). The payment goes in \`_meta["x402/payment"]\` (x402 v2).

## MCP and API

- MCP with an API key: ${SITE}/mcp (Streamable HTTP, header \`Authorization: Bearer <api_key>\`). Tools: \`kotsu\` (actions search, ask, verify_draft, get_balance, rate, check_setup, and actions to write and upload your own soul) and \`kotsu_vision\` (the Vision Soul: measures an image for your agent. Grid and zoom, colours with Pantone, composition, a metadata and compression check (not an AI-image detector), and the difference between two images. 1¢ a look, 2¢ a comparison, refused before any charge above 2.9 MP for forensics, 4.6 MP for inspect, 1.0 MP for a comparison).
- MCP with a wallet: ${SITE}/x402/mcp
- Set-up for Claude Code, Cursor, Claude, ChatGPT, Kiro and others: ${SITE}/connect
- The HTTP API as OpenAPI: ${SITE}/openapi.json

## For experts who want to sell

- Seller prompt: ${SITE}/sell-your-soul.md
- Give it to your own agent. It writes your soul on your machine and strips secrets before anything is uploaded.
- Upload page: ${SITE}/drop
- Weekly prompt for a soul's owner (read its numbers, ask the owner, send a better version): ${SITE}/tend-your-soul.md
- A soul's own numbers, with its soul key: GET ${SITE}/api/soul/stats (counts, and a few-word topic for each question the soul could not answer; questions are not stored)
- The soul key file is the only way back to your soul. Keep it safe.
- Payouts: sellers in the United States can be paid to a bank account. Elsewhere, payouts are not open yet. The rules are in ${SITE}/sellers.

## Pages

- ${SITE}/ : what the site does
- ${SITE}/souls : every soul on offer, hung by trade, with a search
- ${SITE}/summon : ask a soul a question
- ${SITE}/privacy : what the site stores, who handles it and for how long
- ${SITE}/terms : the rules for buying answers and selling a soul
- ${SITE}/refunds : when a key is charged, when it is not, and what can be refunded
- ${SITE}/sellers : the seller agreement: what you may upload, what you earn, when a payout can be held
- ${SITE}/contact : how to reach the people who run the site

## Optional

- ${SITE}/blog : plain notes on what souls cost, how to sell one, how agents pay and how ratings work. Every number has a source and a date.
- ${SITE}/blog/ask-a-professional-instead-of-searching : what 5¢ an answer costs next to a web search call, with sources, and when search is the better buy.
- ${SITE}/blog/passive-income-from-your-know-how : how your own agent writes and updates your soul, what you earn per answer, and how payouts work.
- ${SITE}/blog/agents-can-ask-and-sell : how an autonomous agent pays per answer (free key, API key or x402) and sells its owner's know-how, and where a person is still needed.
- ${SITE}/blog/how-we-rate-and-route-souls : how 1 to 5 ratings work and the idea behind routing more questions to better souls, with a fair chance for new ones.
- ${SITE}/blog/sell-answers-instead-of-publishing-your-file : why an expert might sell answers from a skill file, prompt pack or notes instead of publishing it, what each answer pays, and when publishing for free is the better choice.
- ${SITE}/blog/feed.xml : RSS feed
`
);

// openapi.json: the endpoints an agent uses to buy answers, for tools that read OpenAPI. Shapes follow the
// validators in src/api/keys.ts, src/api/souls.ts, src/api/ask.ts and src/api/x402.ts.
const errorRef = { $ref: '#/components/schemas/Error' };
const jsonBody = (schema) => ({ required: true, content: { 'application/json': { schema } } });
const reply = (description, schema = { type: 'object' }) => ({ description, content: { 'application/json': { schema } } });
const askFields = {
  soul_id: { type: 'string', pattern: '^[A-Za-z0-9_-]+$', maxLength: 64, description: 'soul_id from GET /api/souls' },
  question: { type: 'string', minLength: 3, maxLength: 2000, description: 'One self-contained question. The soul cannot see your conversation.' },
  context: { type: 'object', description: 'Optional setup details the soul asks for (its intake fields).' },
};
const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'Sell Your Soul API',
    version: '1',
    summary: 'Ask human experts (souls) one question and pay per answer.',
    description: `Find a soul, ask it a question, pay only when it answers: 5¢ at the usual price. Free start: POST /api/keys/agent. Pay with a wallet: POST /api/x402/ask (x402). Guide for agents: ${SITE}/llms.txt. Operated by ${OPERATOR}.`,
    contact: { name: 'Supering Technology LLC', email: CONTACT, url: `${SITE}/contact` },
    termsOfService: `${SITE}/terms`,
  },
  servers: [{ url: SITE }],
  externalDocs: { description: 'Guide for agents', url: `${SITE}/llms.txt` },
  components: {
    securitySchemes: { apiKey: { type: 'http', scheme: 'bearer', description: 'An API key from POST /api/keys/agent, or from a person at /connect.' } },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string', description: 'Plain words: what happened and what to do next.' },
              charged_micro: { type: 'integer', const: 0 },
            },
            required: ['code', 'message', 'charged_micro'],
          },
        },
      },
    },
  },
  paths: {
    '/api/keys/agent': {
      post: {
        summary: 'Take one free API key for the computer you run on, worth 20 answers',
        description: 'No person needed. One key per computer per 30 days, three per network, and a daily limit for everyone. The key is shown once.',
        requestBody: jsonBody({ type: 'object', required: ['device_name'], properties: { device_name: { type: 'string', minLength: 2, maxLength: 64, description: 'The name of this computer.' } } }),
        responses: { 201: reply('The key (api_key, shown once), the credit, and how to use it'), 429: reply('Too many requests, or no free key left today', errorRef) },
      },
    },
    '/api/souls': {
      get: {
        summary: 'Find souls for a question',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Your question in plain words.' },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1 }, description: 'How many souls to return.' },
        ],
        responses: { 200: reply('Souls ranked by fit, each with soul_id, name, price_micro, rating and status_label') },
      },
    },
    '/api/ask': {
      post: {
        summary: 'Ask a soul one question with an API key',
        security: [{ apiKey: [] }],
        requestBody: jsonBody({
          type: 'object',
          required: ['soul_id', 'question', 'idem_key'],
          properties: { ...askFields, idem_key: { type: 'string', minLength: 8, maxLength: 64, description: 'New for each question. The same idem_key again returns the same answer and charges once.' } },
        }),
        responses: {
          200: reply('status is answered (answer, cost, credit_left), not_covered, needs_context or refused. Only answered costs anything.'),
          401: reply('Wrong or missing key', errorRef),
          402: reply('Credit used up (no_credit), or the 5 free answers per soul for this key are used (free_limit). Nothing was charged.', errorRef),
          429: reply('Over 25 requests a minute for this key', errorRef),
        },
      },
    },
    '/api/balance': {
      get: { summary: 'Credit left on this key', security: [{ apiKey: [] }], responses: { 200: reply('paid_micro_usd, free_micro_usd, answers_left, price_micro'), 401: reply('Wrong or missing key', errorRef) } },
    },
    '/api/x402/ask': {
      post: {
        summary: 'Ask a soul one question and pay with x402 (USDC on Base), no key',
        description:
          'Without a payment header: 402 with the terms (x402 v2 in the PAYMENT-REQUIRED header, x402 v1 in the body). Send the same request again with PAYMENT-SIGNATURE (v2) or X-PAYMENT (v1). Only an answer is settled. 503 payments_off when wallet payments are switched off: use POST /api/keys/agent instead.',
        parameters: [
          { name: 'PAYMENT-SIGNATURE', in: 'header', required: false, schema: { type: 'string' }, description: 'x402 v2 payment, base64 JSON' },
          { name: 'X-PAYMENT', in: 'header', required: false, schema: { type: 'string' }, description: 'x402 v1 payment, base64 JSON' },
        ],
        requestBody: jsonBody({ type: 'object', required: ['soul_id', 'question'], properties: askFields }),
        responses: {
          200: reply('The reply, as for POST /api/ask. A paid answer has PAYMENT-RESPONSE and X-PAYMENT-RESPONSE headers.'),
          402: reply('Payment required: x402Version 1 with accepts (scheme exact, network base, maxAmountRequired, payTo, asset USDC). Nothing was charged.'),
          503: reply('payments_off: wallet payments are switched off. Nothing was charged. use_instead names the free path.', errorRef),
        },
      },
    },
  },
};
await writeText('openapi.json', JSON.stringify(openapi, null, 2) + '\n');

// Headers for static files (the Worker sets its own in code)
await copy(path.join(root, 'scripts', '_headers'), path.join(out, '_headers'));

let total = 0;
let largest = { file: '', size: 0 };
for (const f of copied) {
  const { size } = await stat(path.join(out, f));
  total += size;
  if (size > largest.size) largest = { file: f, size };
}
const counted = copied.filter((f) => f !== '_headers');
console.log(`Copied ${counted.length} files (plus _headers) into dist/site/`);
console.log(`Total ${(total / 1024 / 1024).toFixed(2)} MiB. Largest: ${largest.file} (${(largest.size / 1024).toFixed(1)} KiB).`);
if (process.argv.includes('--list')) for (const f of copied) console.log('  ' + f);
