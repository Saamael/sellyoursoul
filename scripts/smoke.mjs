// Smoke test for a deployed Worker (task 1.19). Usage: node scripts/smoke.mjs <base-url> [soul-file]
// Uploads a soul, publishes it, mints a free key (Turnstile test token; only works where the Worker
// has Cloudflare's always-pass test secret), then asks over REST and over MCP.
// Keys are held in memory only. Nothing secret is printed: only statuses, ids, counts and fields.
// Rate limits: 3 uploads and 1 free key per IP per day, so run it at most once a day per network.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) { console.error('usage: node scripts/smoke.mjs <base-url> [soul-file]'); process.exit(2); }
const soulFile = process.argv[3] ?? 'demo/bevel.soul.md';
const secrets = [];
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}
function echoes(text) {
  // The key-echo property, short form: no 8-character piece of any secret in a reply.
  return secrets.some((k) => { for (let i = 0; i + 8 <= k.length; i += 4) if (text.includes(k.slice(i, i + 8))) return true; return false; });
}
async function call(method, path, { body, headers = {}, raw = false } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body && !raw ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* NDJSON or SSE */ }
  return { status: res.status, text, json, headers: res.headers };
}
function sseJson(text) {
  const data = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).pop();
  try { return JSON.parse(data ?? text); } catch { return null; }
}

// 1. Static pages and agent files.
for (const p of ['/', '/drop', '/summon', '/robots.txt', '/llms.txt', '/sell-your-soul.md']) {
  const r = await call('GET', p);
  check(`GET ${p}`, r.status === 200, String(r.status));
}

// 2. Pool count.
const pool = await call('GET', '/api/pool');
check('GET /api/pool', pool.status === 200 && Number.isInteger(pool.json?.free_keys_left) && pool.json?.total === 500,
  pool.json ? `${pool.json.free_keys_left} left` : String(pool.status));

// 3. Upload and publish.
const up = await call('POST', '/api/souls', { body: readFileSync(soulFile), raw: true, headers: { 'content-type': 'text/markdown' } });
const soulKey = up.json?.soul_key;
if (soulKey) secrets.push(soulKey);
const soulId = up.json?.soul_id;
const version = up.json?.version ?? 1;
check('POST /api/souls', (up.status === 201 || up.status === 200) && !!soulKey && !!soulId,
  `${up.status} ${up.json?.error?.code ?? ''} chunks=${up.json?.chunks?.length ?? up.json?.chunk_count ?? '?'}`);
if (!soulId) { console.log(`stopping: ${failed} failed`); process.exit(1); }

const pub = await call('POST', `/api/soul/versions/${version}/publish`, { headers: { authorization: `Bearer ${soulKey}` } });
check('publish', pub.status === 200, `${pub.status} ${pub.json?.error?.code ?? pub.json?.state ?? ''}`);
check('publish reply has no key', !echoes(pub.text));

// 4. Free key.
const mint = await call('POST', '/api/keys/demo', { body: { turnstile_token: 'XXXX.DUMMY.TOKEN.XXXX' } });
const apiKey = mint.json?.api_key;
if (apiKey) secrets.push(apiKey);
check('POST /api/keys/demo', mint.status === 201 && !!apiKey,
  `${mint.status} ${mint.json?.error?.code ?? ''} edition=${mint.json?.edition ?? 'none'} candle=${mint.json?.candle?.level ?? '?'}`);
if (!apiKey) { console.log(`stopping: ${failed} failed`); process.exit(1); }
const auth = { authorization: `Bearer ${apiKey}` };

const bal = await call('GET', '/api/balance', { headers: auth });
check('GET /api/balance', bal.status === 200, `${bal.status} candle=${bal.json?.candle?.level ?? '?'}`);
check('balance reply has no key', !echoes(bal.text));

// 5. Search and card.
const search = await call('GET', `/api/souls?q=${encodeURIComponent('bevel')}`);
check('GET /api/souls?q=', search.status === 200, `${search.status} results=${search.json?.souls?.length ?? search.json?.results?.length ?? '?'}`);

// 6. Ask over REST: one covered, one not covered.
const t0 = Date.now();
const ask = await call('POST', '/api/ask', { headers: auth, body: { soul_id: soulId, question: 'How wide should a bevel be on a small product render?', idem_key: randomUUID() } });
const a = ask.json?.reply ?? ask.json;
check('POST /api/ask (covered)', ask.status === 200 && a?.status === 'answered',
  `${ask.status} ${a?.status ?? ask.json?.error?.code} ${Date.now() - t0} ms funding=${a?.funding ?? '?'} drawn_from=${a?.drawn_from?.length ?? 0}`);
check('ask reply has no key', !echoes(ask.text));

const nc = await call('POST', '/api/ask', { headers: auth, body: { soul_id: soulId, question: 'What is the best sourdough hydration for a rye loaf?', idem_key: randomUUID() } });
const n = nc.json?.reply ?? nc.json;
check('POST /api/ask (not covered, free)', nc.status === 200 && n?.status === 'not_covered' && (n?.cost?.charged_micro ?? 0) === 0,
  `${nc.status} ${n?.status ?? nc.json?.error?.code} charged=${n?.cost?.charged_micro ?? 0}`);

// 7. MCP.
const mcpHeaders = { ...auth, accept: 'application/json, text/event-stream', 'content-type': 'application/json' };
const list = await call('POST', '/mcp', { headers: mcpHeaders, body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
const tools = (list.json ?? sseJson(list.text))?.result?.tools?.map((t) => t.name) ?? [];
check('MCP tools/list', list.status === 200 && tools.includes('kotsu'), `${list.status} ${tools.join(',')}`);

const mcpAsk = await call('POST', '/mcp', { headers: mcpHeaders, body: { jsonrpc: '2.0', id: 2, method: 'tools/call',
  params: { name: 'kotsu', arguments: { action: 'ask', soul_id: soulId, question: 'When should I use a chamfer instead of a rounded bevel?', request_id: randomUUID() } } } });
const mr = (mcpAsk.json ?? sseJson(mcpAsk.text))?.result;
check('MCP kotsu ask', mcpAsk.status === 200 && !mr?.isError && !!mr?.structuredContent,
  `${mcpAsk.status} status=${mr?.structuredContent?.status ?? '?'} funding=${mr?.structuredContent?.funding ?? '?'}`);
check('MCP reply has no key', !echoes(mcpAsk.text));

// The free Paper #1 check: no model call, nothing charged.
const setup = await call('POST', '/mcp', { headers: mcpHeaders, body: { jsonrpc: '2.0', id: 4, method: 'tools/call',
  params: { name: 'kotsu', arguments: { action: 'check_setup', rule_text: 'Use pnpm.', effort: 'xhigh' } } } });
const sr = (setup.json ?? sseJson(setup.text))?.result;
check('MCP kotsu check_setup (free)', setup.status === 200 && !sr?.isError && sr?.structuredContent?.charged_micro === 0,
  `${setup.status} findings=${sr?.structuredContent?.findings?.length ?? '?'}`);

const noKey = await call('POST', '/mcp', { headers: { accept: mcpHeaders.accept, 'content-type': 'application/json' }, body: { jsonrpc: '2.0', id: 3, method: 'tools/list' } });
check('MCP without a key is refused', noKey.status === 401, String(noKey.status));

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
