// Runs the seller prompt's own commands against a local mock of POST /api/souls.
//
//   node prompts/tests/run-tests.mjs [--soul <path to a soul file>]
//
// What it does:
//   1. Pulls the code blocks (the patterns, the sh and PowerShell local checks, the sh and PowerShell
//      uploads) out of prompts/sell-your-soul.md, so the test runs what the prompt says.
//   2. Points the one address in them at the mock on 127.0.0.1.
//   3. Runs them in a scratch folder: a clean soul, a dirty soul, then 202, a scan rejection, 429, 503,
//      413, a dropped connection and an existing key file.
//   4. Checks the key file, the request, and the key-echo property: no command output holds the key,
//      an encoded form of it, or any 8-character piece of it.
// Every secret and key is made at run time. Nothing key-shaped is written to the repo.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMock } from './mock-api.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const promptPath = path.join(here, '..', 'sell-your-soul.md');
const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const soulSrc = arg('--soul') || path.join(here, '..', '..', 'design', 'round-2', 'landing', 'assets', 'samples', 'test-soul.md');
const SITE = 'https://sellyoursoul.dev';

// ---- pull the blocks out of the prompt ----
const md = readFileSync(promptPath, 'utf8');
const fences = [...md.matchAll(/^```(\w*)\r?\n([\s\S]*?)^```/gm)].map((m) => ({ lang: m[1], body: m[2] }));
const find = (lang, needle) => fences.find((f) => f.lang === lang && f.body.includes(needle))?.body;
const patterns = fences.find((f) => f.lang === '' && f.body.startsWith('api_key'))?.body;
const blocks = {
  patterns,
  checkSh: find('sh', 'patterns.tmp'),
  upSh: find('sh', 'curl -sS'),
  checkPs: find('powershell', 'patterns.tmp'),
  upPs: find('powershell', 'HttpClient'),
};
for (const [k, v] of Object.entries(blocks)) if (!v) { console.error(`Block not found in the prompt: ${k}`); process.exit(2); }

// ---- tools ----
const bashCandidates = ['C:/Program Files/Git/bin/bash.exe', 'C:/msys64/usr/bin/bash.exe', '/bin/bash'];
const bash = process.platform === 'win32' ? bashCandidates.find((p) => existsSync(p)) : '/bin/bash';
const ps = process.platform === 'win32' ? 'powershell.exe' : (spawnSync('pwsh', ['-v']).status === 0 ? 'pwsh' : null);
const fwd = (p) => p.replace(/\\/g, '/');

// ---- results ----
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const skip = (name, why) => { results.push({ name, ok: null, detail: why }); console.log(`SKIP  ${name}  (${why})`); };

// ---- key-echo: no key, no encoded form, no 8-character piece ----
const forms = (secret) => [secret, secret.toLowerCase(), Buffer.from(secret).toString('base64'), Buffer.from(secret).toString('base64url'), Buffer.from(secret).toString('hex'), encodeURIComponent(secret)];
const pieces = (secret) => { const out = new Set(); for (const f of forms(secret)) for (let i = 0; i + 8 <= f.length; i++) out.add(f.slice(i, i + 8)); return [...out]; };
const echoes = (text, secrets) => secrets.flatMap((s) => pieces(s).filter((p) => text.includes(p)));

// ---- run a script file in a shell ----
const scratch = mkdtempSync(path.join(process.env.KIROCREW_SCRATCH || tmpdir(), 'syl-prompt-test-'));
let n = 0;
// Async, so the mock server in this process can answer while the command runs.
const exec = (cmd, args, cwd) => new Promise((resolve) => {
  const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  const t = setTimeout(() => p.kill(), 120000);
  p.on('close', (code) => { clearTimeout(t); resolve({ code, out }); });
});
async function runSh(script, cwd) {
  const f = path.join(cwd, `run-${++n}.sh`); writeFileSync(f, script.replace(/\r\n/g, '\n'));
  return exec(bash, [fwd(f)], cwd);
}
async function runPs(script, cwd) {
  const f = path.join(cwd, `run-${++n}.ps1`); writeFileSync(f, '\ufeff' + script);
  return exec(ps, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], cwd);
}

const mock = await startMock();
const fix = (code) => code.replaceAll(SITE, mock.url);
const allOut = [];

try {
  const clean = readFileSync(soulSrc, 'utf8');

  // =========================================================================
  // A. The local secret check (step 5)
  // =========================================================================
  {
    const dir = path.join(scratch, 'check'); mkdirSync(path.join(dir, 'my-soul'), { recursive: true });
    const b64 = (k) => randomBytes(k).toString('base64url');
    const alnum = (k) => { let s = ''; while (s.length < k) s += randomBytes(k).toString('base64').replace(/[^A-Za-z0-9]/g, ''); return s.slice(0, k); };
    const planted = {
      anthropic: 'sk-' + 'ant-api03-' + b64(60),
      github: 'gh' + 'p_' + alnum(36),
      aws: 'AK' + 'IA' + alnum(16).toUpperCase(),
      db: 'postgres://' + 'svc:' + alnum(16) + '@db.example.net:5432/x',
      cred: alnum(24),
      jwt: 'eyJ' + b64(12) + '.eyJ' + b64(12) + '.' + b64(16),
      pk: '-----BEGIN ' + 'RSA PRIVATE KEY-----',
      email: 'jo.example' + alnum(5).toLowerCase() + '@acme-widgets.com',
      phone: '+44 7700 900 456',
      long: b64(30) + b64(10),
    };
    const lines = clean.split('\n');
    const at = {};
    let i = 20;
    for (const [k, v] of Object.entries(planted)) { lines.splice(i, 0, k === 'cred' ? `api_key = ${v}` : `Note ${k}: ${v}`); at[k] = i + 1; i += 3; }
    const dirty = lines.join('\n');
    const secrets = Object.entries(planted).filter(([k, v]) => v.length >= 12 && k !== 'pk').map(([, v]) => v);

    const soulPath = path.join(dir, 'my-soul', 'dirty.soul.md'); writeFileSync(soulPath, dirty);
    const cleanPath = path.join(dir, 'my-soul', 'clean.soul.md'); writeFileSync(cleanPath, clean);
    writeFileSync(path.join(dir, 'my-soul', '.patterns.tmp'), blocks.patterns.replace(/\r\n/g, '\n'));

    if (bash) {
      const mk = (soul) => `FOLDER='${fwd(path.join(dir, 'my-soul'))}'\nSOUL='${fwd(soul)}'\n${blocks.checkSh}`;
      const rc = await runSh(mk(cleanPath), dir), rd = await runSh(mk(soulPath), dir);
      allOut.push(rc.out, rd.out);
      check('local check (sh): a clean soul prints nothing', rc.out.trim() === '', rc.out.trim().split('\n').slice(0, 3).join(' | '));
      const missed = Object.entries(at).filter(([, line]) => !new RegExp(`\\bline ${line}\\b`).test(rd.out)).map(([k]) => k);
      check('local check (sh): every planted line is flagged by line number', missed.length === 0, missed.join(', '));
      check('local check (sh): output holds no secret and no 8-character piece', echoes(rd.out, secrets).length === 0, echoes(rd.out, secrets).length + ' pieces');
      check('local check (sh): output is only "class line N"', rd.out.trim().split('\n').every((l) => /^[a-z_]+ line \d+$/.test(l.trim())), rd.out.trim().split('\n').find((l) => !/^[a-z_]+ line \d+$/.test(l.trim())));
    } else skip('local check (sh)', 'no bash found');

    if (ps) {
      const mk = (soul) => `$folder = '${path.join(dir, 'my-soul')}'\n$soul = '${soul}'\n${blocks.checkPs}`;
      const rc = await runPs(mk(cleanPath), dir), rd = await runPs(mk(soulPath), dir);
      allOut.push(rc.out, rd.out);
      check('local check (PowerShell): a clean soul prints nothing', rc.out.trim() === '', rc.out.trim().split('\n').slice(0, 3).join(' | '));
      const missed = Object.entries(at).filter(([, line]) => !new RegExp(`\\bline ${line}\\b`).test(rd.out)).map(([k]) => k);
      check('local check (PowerShell): every planted line is flagged by line number', missed.length === 0, missed.join(', '));
      check('local check (PowerShell): output holds no secret and no 8-character piece', echoes(rd.out, secrets).length === 0);
    } else skip('local check (PowerShell)', 'no PowerShell found');
  }

  // =========================================================================
  // B. The upload (step 10), once per path and per reply
  // =========================================================================
  const setup = (name) => {
    const dir = path.join(scratch, name); const folder = path.join(dir, 'my-soul'); mkdirSync(folder, { recursive: true });
    const soul = path.join(folder, 'the-night-window.soul.md'); writeFileSync(soul, clean);
    return { dir, folder, soul, keyf: path.join(folder, 'the-night-window.soulkey'), reply: path.join(folder, '.reply.tmp') };
  };
  const shScript = (s) => `SOUL='${fwd(s.soul)}'\nKEYF='${fwd(s.keyf)}'\nREPLY='${fwd(s.reply)}'\n${fix(blocks.upSh)}`;
  const psScript = (s) => `$soul = '${s.soul}'\n$keyf = '${s.keyf}'\n${fix(blocks.upPs)}`;
  const lastReq = () => mock.requests.at(-1);
  const keyNow = () => mock.keys.at(-1);
  const soulBytes = Buffer.from(clean, 'utf8');
  const soulSha = createHash('sha256').update(soulBytes).digest('hex');

  for (const [label, run, script, hasReplyFile] of [['sh', runSh, shScript, true], ['PowerShell', runPs, psScript, false]]) {
    if (label === 'sh' && !bash) { skip('upload (sh)', 'no bash found'); continue; }
    if (label === 'PowerShell' && !ps) { skip('upload (PowerShell)', 'no PowerShell found'); continue; }
    const tag = `upload (${label})`;

    // 202
    {
      const s = setup(`ok-${label}`); mock.next.push('ok'); const reqBefore = mock.requests.length;
      const r = await run(script(s), s.dir); allOut.push(r.out);
      check(`upload (${label}): exactly one request reached the mock`, mock.requests.length === reqBefore + 1, `saw ${mock.requests.length - reqBefore}`);
      const key = keyNow();
      check(`${tag}: 202 prints the status and the soul id`, /status 202/.test(r.out) && /soul_id soul_[0-9A-Z]{10}/.test(r.out), r.out.trim().split('\n').join(' | '));
      check(`${tag}: key file is written, and equals key_file.content`, existsSync(s.keyf) && readFileSync(s.keyf, 'utf8') === mock.lastKeyFile);
      const kf = existsSync(s.keyf) ? readFileSync(s.keyf, 'utf8') : '';
      check(`${tag}: key file holds soul_id, soul_key and a key page line`, /^soul_id: soul_/m.test(kf) && new RegExp(`^soul_key: ${key}$`, 'm').test(kf) && /^open: /m.test(kf));
      check(`${tag}: key-echo, no key and no 8-character piece in any output`, echoes(r.out, [key, `${mock.url}/key#${key}`]).length === 0);
      check(`${tag}: no claim link in the output`, !/\/key#/.test(r.out));
      if (hasReplyFile) check(`${tag}: reply file is deleted`, !existsSync(s.reply));
      else check(`${tag}: no reply file was ever written`, readdirSync(s.folder).every((f) => !/reply/i.test(f)));
      const q = lastReq();
      check(`${tag}: one POST to /api/souls, text/markdown; charset=utf-8, body is the soul`, q.method === 'POST' && q.url === '/api/souls' && /^text\/markdown;\s*charset=utf-8$/i.test(q.contentType) && q.sha === soulSha, `${q.contentType}, ${q.bytes} bytes`);
      check(`${tag}: folder holds only the soul and the key file`, readdirSync(s.folder).sort().join(',') === 'the-night-window.soul.md,the-night-window.soulkey', readdirSync(s.folder).join(','));
    }

    // scan rejection
    {
      const s = setup(`secret-${label}`); mock.next.push('secret'); const before = mock.keys.length;
      const r = await run(script(s), s.dir); allOut.push(r.out);
      check(`${tag}: scan rejection prints code, message and class and line`, /status 422/.test(r.out) && /secret_found/.test(r.out) && /Nothing was saved/.test(r.out) && /api_key line 212/.test(r.out) && /api_key line 488/.test(r.out), r.out.trim().split('\n').join(' | ').slice(0, 160));
      check(`${tag}: scan rejection writes no key file${hasReplyFile ? ' and leaves no reply file' : ''}`, !existsSync(s.keyf) && (!hasReplyFile || !existsSync(s.reply)));
      check(`${tag}: scan rejection minted no key`, mock.keys.length === before);
    }

    // 429 (plain text), 413 (plain text), 503 (JSON)
    for (const [mode, code, want] of [['429', 429, null], ['413', 413, null], ['503', 503, /Answers are not live yet\. Nothing was charged or saved\./]]) {
      const s = setup(`${mode}-${label}`); mock.next.push(mode);
      const r = await run(script(s), s.dir); allOut.push(r.out);
      check(`${tag}: ${mode} prints "status ${code}"${want ? ' and the message' : ''}`, new RegExp(`status ${code}`).test(r.out) && (!want || want.test(r.out)), r.out.trim().split('\n').join(' | ').slice(0, 140));
      check(`${tag}: ${mode} writes no key file and keeps the soul`, !existsSync(s.keyf) && existsSync(s.soul) && (!hasReplyFile || !existsSync(s.reply)));
    }

    // dropped connection
    {
      const s = setup(`drop-${label}`); mock.next.push('drop');
      const r = await run(script(s), s.dir); allOut.push(r.out);
      check(`${tag}: a dropped connection says "network error" and writes no key file`, /network error/i.test(r.out) && !existsSync(s.keyf), r.out.trim().split('\n').join(' | ').slice(0, 140));
    }

    // key file already exists: never overwritten, and the reply is kept (sh) so the key is not lost
    {
      const s = setup(`exists-${label}`); writeFileSync(s.keyf, 'mine, do not touch\n'); mock.next.push('ok');
      const r = await run(script(s), s.dir); allOut.push(r.out);
      check(`${tag}: an existing key file is never overwritten`, readFileSync(s.keyf, 'utf8') === 'mine, do not touch\n');
      check(`${tag}: key-echo holds when the key file could not be written`, echoes(r.out, [keyNow()]).length === 0);
      if (hasReplyFile) check(`${tag}: reply file is kept when the key file could not be written`, existsSync(s.reply));
    }
  }
  // exact same shared key-echo over everything ever printed
  check('key-echo over all output of the whole run', echoes(allOut.join('\n'), mock.keys).length === 0, `${mock.keys.length} keys minted`);
} finally {
  await mock.close();
  rmSync(scratch, { recursive: true, force: true });
}

const bad = results.filter((r) => r.ok === false).length, skipped = results.filter((r) => r.ok === null).length;
console.log(`\n${results.filter((r) => r.ok).length} passed, ${bad} failed, ${skipped} skipped`);
process.exit(bad ? 1 : 0);
