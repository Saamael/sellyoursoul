// A local mock of the seller routes (design.md sections 5.2, 5.5 and 7.3). Binds to 127.0.0.1 only.
//   POST /api/souls                        upload: 201 with a live version (as src/souls/upload.ts answers), or an error from 7.3
//   PUT  /api/soul                         a new live version (soul key in Authorization)
//   POST /api/soul/versions/:n/publish     confirm, for a version left as a draft (soul key in Authorization)
// Mode 'ok202' answers the upload with 202 and a draft, the reply an older server gave: the prompt must keep the key then too.
//
// Keys are minted at run time, so no key-shaped string sits in a committed file (security.md).
// The mock records what it received, so tests can check what the prompt's commands send.
import http from 'node:http';
import { randomBytes, createHash } from 'node:crypto';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const b32 = (buf) => { let bits = 0, v = 0, out = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += CROCKFORD[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += CROCKFORD[(v << (5 - bits)) & 31]; return out; };
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (s) => { let c = 0xffffffff; for (const ch of Buffer.from(s)) c = crcTable[(c ^ ch) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

// ssk_ + 32 random base32 characters + 6 checksum characters (doc 01 section 3.2).
export function mintKey() {
  const body = b32(randomBytes(20)).slice(0, 32);
  const sum = crc32('ssk_' + body) >>> 2;                 // top 30 bits
  let check = ''; for (let i = 5; i >= 0; i--) check += CROCKFORD[(sum >>> (i * 5)) & 31];
  return `ssk_${body}${check}`;
}

const ERR = {
  file_too_big: [413, 'This soul is 812,400 bytes. The limit is 750,000. Nothing was saved. Trim it and drop it again.'],
  not_in_format: [422, 'This file has no chunk headings. Nothing was saved. Use the prompt to write the soul in chunks, then drop it again.'],
  secret_found: [422, 'We found 2 things that look like API keys (lines 212 and 488). Nothing was saved. Remove them and drop the file again.', [{ class: 'api_key', line: 212 }, { class: 'api_key', line: 488 }]],
  format_problems: [422, 'We found 3 problems in the chunk format, such as a broken link in `look.light` (line 212). Nothing was saved. Fix them and drop the file again.', null, [{ code: 'broken_link', id: 'look.light', line: 212 }, { code: 'missing_load_when', id: 'price.rush', line: 40 }, { code: 'duplicate_id', id: 'about', line: 90 }]],
  too_thin: [422, 'This soul reads as general advice anyone could find. Nothing was saved. Add your own prices, mistakes and rules of thumb, then try again.'],
  rate_limited: [429, "That's a lot of questions in one minute. Nothing was charged. Wait a minute and ask again."],
  scan_unavailable: [503, 'The scan could not finish. Nothing was saved. Try again in a minute.'],
};

export async function startMock() {
  const state = { next: [], requests: [], keys: [], published: [], port: 0 };
  const server = http.createServer((req, res) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size <= 2 * 1024 * 1024) chunks.push(c); });
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const mode = state.next.shift() || 'ok';
      const auth = req.headers.authorization || '';
      state.requests.push({ method: req.method, url: req.url, contentType: req.headers['content-type'] || '', bytes: size, sha: createHash('sha256').update(body).digest('hex'), mode, authOk: state.keys.some((k) => auth === `Bearer ${k}`) });
      const json = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      const fail = (code) => { const [status, message, findings, problems] = ERR[code]; json(status, { error: { code, message, charged_micro: 0, ...(findings ? { findings } : {}), ...(problems ? { problems } : {}) } }); };
      if (mode === 'drop') return req.socket.destroy();

      const pub = /^\/api\/soul\/versions\/(\d+)\/publish$/.exec(req.url);
      if (req.method === 'POST' && pub) {
        if (!state.keys.some((k) => auth === `Bearer ${k}`)) return json(401, { error: { code: 'wrong_key', message: "That key doesn't open anything here. Nothing was changed. Check that you used the key file from your upload.", charged_micro: 0 } });
        if (mode !== 'ok') return fail(mode);
        state.published.push(Number(pub[1]));
        return json(200, { state: 'live', version: Number(pub[1]) });
      }

      const isPost = req.method === 'POST' && req.url === '/api/souls', isPut = req.method === 'PUT' && req.url === '/api/soul';
      if (!isPost && !isPut) return json(404, { error: { code: 'not_found', message: 'Nothing is here.', charged_micro: 0 } });
      if (!/^text\/markdown;\s*charset=utf-8$/i.test(req.headers['content-type'] || '')) { res.writeHead(415, { 'content-type': 'text/plain' }); return res.end('Unsupported Media Type'); }
      if (isPut && !state.keys.some((k) => auth === `Bearer ${k}`)) return json(401, { error: { code: 'wrong_key', message: "That key doesn't open anything here. Nothing was changed.", charged_micro: 0 } });
      const okMode = mode === 'ok' || mode === 'ok202';
      if (size > 750000 && okMode) return fail('file_too_big');
      if (!okMode) return fail(mode);
      const status = mode === 'ok202' ? 202 : 201;
      const live = mode === 'ok';

      // A first upload is the only reply that ever holds the key.
      const text = body.toString('utf8');
      const ids = [...text.matchAll(/^## ([a-z0-9.\-]+): /gm)].map((m) => m[1]);
      const reply = { slug: 'the-night-window', version: isPut ? 2 : 1, state: live ? 'live' : 'draft', chunk_count: ids.length,
        changed: { added: ids, removed: [], changed: [], same: 0 }, intake_fields: [...(text.match(/^## intake: [^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1] ?? '').matchAll(/^- ([a-z][a-z0-9_]*) \|/gm)].map((x) => x[1]),
        check: { quality: 8, tags: ['rendering'], summary: 'A test soul.', suggestions: [{ chunk_id: ids[3] || 'about', load_when: 'a client wants it in 48 hours, rush fee, urgent quote', note: 'Add the words a buyer would use for a deadline.' }], findings: [] },
        next: live ? 'This version is live. Keep the soul key: it is the only way to replace or delete this soul.' : 'This version is saved as a draft. Confirm it with your soul key to make it live.' };
      if (isPut) return json(status, { soul_id: state.soulId, ...reply, soul_key: null, claim_url: null, key_file: null });
      const key = mintKey(); state.keys.push(key);
      state.soulId = 'soul_' + b32(randomBytes(6)).slice(0, 10);
      const content = `# Sell Your Soul: soul key\n# This file is the only proof that this soul is yours. Anyone who holds it can replace or delete the soul.\n# We store only a hash of it. Lose it and we can't reset it.\nsoul_id: ${state.soulId}\nsoul_key: ${key}\nopen: http://127.0.0.1:${state.port}/key\ncreated: ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}\n`;
      state.lastKeyFile = content;
      json(status, { soul_id: state.soulId, ...reply, soul_key: key, claim_url: `http://127.0.0.1:${state.port}/key#${key}`, key_file: { name: `${state.soulId}.soulkey`, content }, scan_url: `/api/souls/${state.soulId}/scan` });
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  state.port = server.address().port;
  state.url = `http://127.0.0.1:${state.port}`;
  state.close = () => new Promise((r) => server.close(r));
  return state;
}
