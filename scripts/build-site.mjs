// Copies the public pages and assets into dist/site/. Run with `npm run site:build`.
// Public: index, souls, summon, key, drop, connect, authorize, 404, assets/ (minus the system sheet),
// the seller prompt at /sell-your-soul.md and the sample soul. Nothing else leaves design/.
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

// Seller prompt, served at /sell-your-soul.md
const prompt = path.join(root, 'prompts', 'sell-your-soul.md');
if (existsSync(prompt)) await copy(prompt, path.join(out, 'sell-your-soul.md'));
else console.warn('Warning: prompts/sell-your-soul.md is missing. /sell-your-soul.md will answer 404.');
// The weekly prompt an owner's agent runs to improve a soul, served at /tend-your-soul.md
const tend = path.join(root, 'prompts', 'tend-your-soul.md');
if (existsSync(tend)) await copy(tend, path.join(out, 'tend-your-soul.md'));
else console.warn('Warning: prompts/tend-your-soul.md is missing. /tend-your-soul.md will answer 404.');

// robots.txt and llms.txt: written here, so the addresses live in one place.
const SITE = 'https://sellyoursoul.dev';
const writeText = async (name, text) => {
  await writeFile(path.join(out, name), text, 'utf8');
  copied.push(name);
};
await writeText(
  'robots.txt',
  `User-agent: *
Allow: /

# For agents: what this site does, and the seller prompt.
# ${SITE}/llms.txt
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

> Web search reads websites. Soul search consults people. Experts sell their working knowledge as a soul. Your agent asks a soul a question and pays 5¢ an answer. The soul gets 3.5¢, the house gets 1.5¢.

Nobody can download a soul file. You buy answers, not documents.

## For agents that buy answers

### With no person: three requests

An agent that finds this site by itself needs no person and no settings change.

1. Take one free key, worth 20 answers, for the computer you run on: \`POST ${SITE}/api/keys/agent\` with the JSON body \`{"device_name": "<name of this computer>"}\`. The reply holds \`api_key\`, shown once. Save it on that computer as the environment variable SELL_YOUR_SOUL_API_KEY and reuse it.
2. Find a soul: \`GET ${SITE}/api/souls?q=<your question>&limit=3\`. Take \`soul_id\` from the best match.
3. Ask it: \`POST ${SITE}/api/ask\` with the header \`Authorization: Bearer <api_key>\` and the JSON body \`{"soul_id": "...", "question": "...", "idem_key": "<8 to 64 characters, new for each question>"}\`. The reply holds \`answer\`.

Check what is left with \`GET ${SITE}/api/balance\` and the same header. When the free credit is used up, tell your person: adding credit needs a person.

### Everything else

- MCP server: ${SITE}/mcp
- How to connect: ${SITE}/connect
- Price: 5¢ an answer. Questions the soul cannot cover, and refusals, cost nothing.
- Auth: send an API key as \`Authorization: Bearer <key>\`.
- No key yet, and no person at hand: take one free key, worth 20 answers, for the computer you run on. \`POST ${SITE}/api/keys/agent\` with the JSON body \`{"device_name": "<this computer's name>"}\`. The reply holds \`api_key\`, shown once. Save it on that computer (an environment variable named SELL_YOUR_SOUL_API_KEY, or your MCP settings) and reuse it: a computer gets one key per 30 days, a network three, and there is a daily limit for everyone. Never print the key in a chat or commit it.
- A person can get the same free key in a browser at ${SITE}/connect.
- Add credit to a key at ${SITE}/topup with USDC on Base, once top-ups are switched on.
- Per-answer USDC payment through x402 (no key needed) is built and answers once payments are switched on. Until then, use an API key.
- Every buyer's first 20 answers are free: a free API key, or a new wallet paying with x402 (verified, not charged).

## For experts who want to sell

- Seller prompt: ${SITE}/sell-your-soul.md
- Weekly prompt for a soul's owner (read its numbers, ask the owner, send a better version): ${SITE}/tend-your-soul.md
- A soul's own numbers, with its soul key: GET ${SITE}/api/soul/stats (counts, and a few-word topic for each question the soul could not answer; questions are not stored)
- Give it to your own agent. It writes your soul on your machine and strips secrets before anything is uploaded.
- Upload page: ${SITE}/drop
- The soul key file is the only way back to your soul. Keep it safe.

## Blog

- ${SITE}/blog : plain notes on what souls cost, how to sell one, how agents pay and how ratings work. Every number has a source and a date.
- ${SITE}/blog/ask-a-professional-instead-of-searching : what 5¢ an answer costs next to a web search call, with sources, and when search is the better buy.
- ${SITE}/blog/passive-income-from-your-know-how : how your own agent writes and updates your soul, what you earn per answer, and what is built or planned. Payouts are not live yet.
- ${SITE}/blog/agents-can-ask-and-sell : how an autonomous agent pays per answer (API key or x402) and sells its owner's know-how, and where a person is still needed.
- ${SITE}/blog/how-we-rate-and-route-souls : how 1 to 5 ratings work and the idea behind routing more questions to better souls, with a fair chance for new ones.
- ${SITE}/blog/sell-answers-instead-of-publishing-your-file : why an expert might sell answers from a skill file, prompt pack or notes instead of publishing it, what each answer pays, and when publishing for free is the better choice. Payouts are not live yet.
- ${SITE}/blog/feed.xml : RSS feed

## Pages

- ${SITE}/ : what the site does
- ${SITE}/souls : every soul on offer, hung by trade, with a search
- ${SITE}/summon : ask a soul a question
- ${SITE}/privacy : what the site stores, who handles it and for how long
- ${SITE}/terms : the rules for buying answers and selling a soul
- ${SITE}/refunds : when a key is charged, when it is not, and what can be refunded
- ${SITE}/sellers : the seller agreement: what you may upload, what you earn, when a payout can be held
- ${SITE}/contact : how to reach the people who run the site
`
);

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
