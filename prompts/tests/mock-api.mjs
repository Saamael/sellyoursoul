// A local mock of POST /api/souls (docs/backend/01-architecture.md section 3.1 and 3.2,
// docs/backend/03-answer-engine-and-trust.md section 3.2). Binds to 127.0.0.1 only.
//
// Keys are minted at run time, so no key-shaped string sits in a committed file (security.md).
// The mock records what it received, so tests can check the request the prompt's commands send.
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

export async function startMock() {
  const state = { next: [], requests: [], keys: [], port: 0 };
  const server = http.createServer((req, res) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size <= 2 * 1024 * 1024) chunks.push(c); });
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const mode = state.next.shift() || 'ok';
      state.requests.push({ method: req.method, url: req.url, contentType: req.headers['content-type'] || '', bytes: size, sha: createHash('sha256').update(body).digest('hex'), mode });
      const json = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (req.method !== 'POST' || req.url !== '/api/souls') return json(404, { error: { code: 'not_found', message: 'Nothing is here.' } });
      if (mode === 'drop') return req.socket.destroy();
      if (!/^text\/markdown;\s*charset=utf-8$/i.test(req.headers['content-type'] || '')) { res.writeHead(415, { 'content-type': 'text/plain' }); return res.end('Unsupported Media Type'); }
      if (size > 1024 * 1024 || mode === '413') { res.writeHead(413, { 'content-type': 'text/plain' }); return res.end('Payload Too Large'); }
      if (mode === '429') { res.writeHead(429, { 'content-type': 'text/plain', 'retry-after': '60' }); return res.end('Too Many Requests'); }
      if (mode === '503') return json(503, { error: { code: 'not_live', retry: true, message: 'Answers are not live yet. Nothing was charged or saved.' } });
      if (mode === 'secret') return json(422, { error: { code: 'secret_found', retry: true, message: 'We found 2 things that look like API keys, on lines 212 and 488. Nothing was saved. Remove them and drop the file again. If they were real keys, replace them with new ones where you got them.', findings: [{ class: 'api_key', line: 212 }, { class: 'api_key', line: 488 }] } });
      if (mode === 'thin') return json(422, { error: { code: 'too_thin', retry: true, message: 'This soul reads as general advice anyone could find. Nothing was saved. Add your own prices, mistakes and rules of thumb, then try again.' } });
      // 202: the only reply that ever holds the key.
      const key = mintKey(); state.keys.push(key);
      const soulId = 'soul_' + b32(randomBytes(6)).slice(0, 10);
      const content = `# Sell Your Soul: soul key\n# This file is the only proof that this soul is yours. Anyone who holds it can replace or delete the soul.\n# We store only a hash of it. Lose it and we can't reset it.\nsoul_id: ${soulId}\nsoul_key: ${key}\nopen: http://127.0.0.1:${state.port}/key\ncreated: ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}\n`;
      state.lastKeyFile = content;
      json(202, { soul_id: soulId, soul_key: key, claim_url: `http://127.0.0.1:${state.port}/key#${key}`, key_file: { name: `${soulId}.soulkey`, content }, scan_url: `/api/souls/${soulId}/scan` });
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  state.port = server.address().port;
  state.url = `http://127.0.0.1:${state.port}`;
  state.close = () => new Promise((r) => server.close(r));
  return state;
}
