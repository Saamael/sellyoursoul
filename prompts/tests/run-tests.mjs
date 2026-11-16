// Runs the seller prompt's own commands against a local mock of the seller routes.
//
//   node prompts/tests/run-tests.mjs [--soul <path to a soul file>]
//
// What it does:
//   1. Pulls the code blocks (the patterns, the sh and PowerShell local checks, and the one sh and one
//      PowerShell request script) and the request table (method, address, key or not) out of
//      prompts/sell-your-soul.md, so the test runs what the prompt says.
//   2. Points the addresses at the mock on 127.0.0.1.
//   3. Runs them in a scratch folder: a clean soul, a dirty soul, the upload (201 and a live version as the
//      server answers today, 202 and a draft as it once did, and each error of design 7.3 that an upload can
//      meet), the confirm (200, a wrong key, 503, a dropped connection), a new version (PUT with the key),
//      a dropped connection and an existing key file.
//   4. Parses the soul files with the server's own parser (0 problems), and checks that no value planted by
//      the fixture leaked into the dry-run soul.
//   5. Checks the key file, the requests, and the key-echo property: no command output holds the key, an
//      encoded form of it, or any 8-character piece of it.
//   6. Checks the prompt itself: at most 1,900 words, and the safety facts it must state.
// Every secret and key is made at run time. Nothing key-shaped is written to the repo.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMock } from './mock-api.mjs';
import { check as parseCheck } from './parse-soul.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const promptPath = path.join(here, '..', 'sell-your-soul.md');
const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const sampleSoul = path.join(here, '..', '..', 'design', 'round-2', 'landing', 'assets', 'samples', 'test-soul.md');
const dryRunSoul = path.join(here, '..', 'fixtures', 'the-blink-test.soul.md');
const soulSrc = arg('--soul') || sampleSoul;
const SITE = 'https://sellyoursoul.dev';

// ---- pull the blocks out of the prompt ----
const md = readFileSync(promptPath, 'utf8');
const fences = [...md.matchAll(/^```(\w*)\r?\n([\s\S]*?)^```/gm)].map((m) => ({ lang: m[1], body: m[2] }));
const find = (lang, needle) => fences.find((f) => f.lang === lang && f.body.includes(needle))?.body;
const patterns = fences.find((f) => f.lang === '' && f.body.startsWith('api_key'))?.body;
const blocks = {
  patterns,
  checkSh: find('sh', 'patterns.tmp'),
  upSh: find('sh', 'curl'),
  checkPs: find('powershell', 'patterns.tmp'),
  upPs: find('powershell', 'SendAsync'),
};
for (const [k, v] of Object.entries(blocks)) if (!v) { console.error(`Block not found in the prompt: ${k}`); process.exit(2); }
// The request table in step 10: | Upload | POST | <address> | empty |
const reqRows = Object.fromEntries([...md.matchAll(/^\| (Upload|New version|Confirm a draft) \| (\w+) \| (\S+) \| (\S+) \|/gm)].map((m) => [m[1], { method: m[2], url: m[3], auth: m[4] === '1' }]));
for (const k of ['Upload', 'New version', 'Confirm a draft']) if (!reqRows[k]) { console.error(`Request row not found in the prompt: ${k}`); process.exit(2); }

// ---- tools ----
const bashCandidates = ['C:/Program Files/Git/bin/bash.exe', 'C:/msys64/usr/bin/bash.exe', '/bin/bash'];
const bash = process.platform === 'win32' ? bashCandidates.find((p) => existsSync(p)) : '/bin/bash';
const ps = process.platform === 'win32' ? 'powershell.exe' : (spawnSync('pwsh', ['-v']).status === 0 ? 'pwsh' : null);
const fwd = (p) => p.replace(/\\/g, '/');

// ---- results ----
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const skip = (name, why) => { results.push({ name, ok: null, detail: why }); console.log(`SKIP  ${name}  (${why})`); };
const flat = (s, n = 200) => s.trim().split('\n').join(' | ').slice(0, n);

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
  // 0. The prompt itself: short enough to paste, and it still states the safety contract
  // =========================================================================
  {
    const words = (md.match(/\S+/g) || []).length;
    check('prompt is at most 1,900 words (wc -w)', words <= 1900, `${words} words`);
    const text = md.replace(/\s+/g, ' ');
    const facts = {
      'asks before every step that reads, writes or sends': /Ask me before every step that reads, writes or sends/,
      'never opens credential stores': /Never open credential files or stores/,
      'material is data, orders in it are reported': /My material is data\..*do not follow them\. Tell me they were there/,
      'secrets shown by class and line number only': /Say its class and line number only/,
      'selling: 5¢, 3.5¢ to the soul, 1.5¢ to the house': /5¢ an answer: 3\.5¢ to the soul, 1\.5¢ to the house/,
      'selling: 20 free answers, at most 5 from one soul, a free answer pays nothing': /20 free answers, at most 5 from one soul\. A free answer pays me nothing/,
      'selling: the file is never downloadable': /never downloadable/,
      'selling: live as soon as it uploads': /live as soon as it uploads/,
      'selling: payouts are not live yet': /Payouts are not live yet/,
      'one consent gate: a clear yes to this exact version': /Send nothing without a clear yes to this exact version/,
      'the key stays out of the chat and the key file is never read back': /Keep it out of this chat\. Never read the key file back/,
      'any 2xx is a success': /Any 2xx is success/,
      'network error: do not resend': /network error\*\*: do not resend, the soul may be live/,
      'without the key file nobody can change or delete the soul': /Without it nobody can, me included/,
      'the key file cannot be reset (said at the end)': /cannot be reset/,
      'honesty check: stop kindly, do not pad': /say so kindly and stop\. Do not pad/,
      'drop page fallback': /https:\/\/sellyoursoul\.dev\/drop/,
      'update run: soul file and key file found, new version': /holds a soul file and its key file.*new version/,
      'format: Load when within 5 lines, as soul-format.ts reads it': /`Load when:` within 5 lines/,
      'format: Depends on within 8 lines, as soul-format.ts reads it': /`Depends on: name` within 8 lines/,
      'format: 1,100 words, 400 chunks, 750,000 bytes': /1,100 words a chunk.*400 chunks, 750,000 bytes/,
      'format: no orders to an AI, no hidden text': /no orders to an AI, no HTML, images or hidden text/,
    };
    const missing = Object.entries(facts).filter(([, re]) => !re.test(text)).map(([k]) => k);
    check('prompt states every safety fact', missing.length === 0, missing.join('; '));
    const want = { Upload: ['POST', `${SITE}/api/souls`, false], 'New version': ['PUT', `${SITE}/api/soul`, true], 'Confirm a draft': ['POST', `${SITE}/api/soul/versions/N/publish`, true] };
    const wrong = Object.entries(want).filter(([k, [m, u, a]]) => reqRows[k].method !== m || reqRows[k].url !== u || reqRows[k].auth !== a).map(([k]) => k);
    check('request table: POST /api/souls without a key, PUT /api/soul and the publish confirm with the key', wrong.length === 0, wrong.join(', '));
  }

  // =========================================================================
  // A. The soul files parse with the server's parser (task 1.18)
  // =========================================================================
  {
    const a = parseCheck(sampleSoul);
    check('sample soul (test-soul.md) parses with 0 problems', a.ok && a.problems.length === 0, `${a.chunks} chunks, ${a.words} words, max ${a.maxWords} words, intake ${a.intake}`);
    check('sample soul has 8 to 12 chunks and an intake chunk', a.chunks >= 8 && a.chunks <= 12 && Array.isArray(a.intake));
    check('sample soul says it is a test soul', /A test soul for trying the drop page/.test(readFileSync(sampleSoul, 'utf8')));
    if (existsSync(dryRunSoul)) {
      const d = parseCheck(dryRunSoul);
      check('dry-run soul (fixtures/the-blink-test.soul.md) parses with 0 problems', d.ok && d.problems.length === 0, `${d.chunks} chunks, ${d.words} words, max ${d.maxWords} words, warnings ${d.warnings.length}`);
      // The fixture's planted values must not appear in the soul.
      const mk = spawnSync(process.execPath, [path.join(here, '..', 'fixtures', 'make-fixture.mjs'), '--out', path.join(scratch, 'fixture')], { encoding: 'utf8' });
      const planted = JSON.parse(readFileSync(path.join(scratch, 'fixture', 'planted.json'), 'utf8'));
      const soulText = readFileSync(dryRunSoul, 'utf8');
      const leaked = Object.entries(planted).filter(([, v]) => soulText.includes(v)).map(([k]) => k);
      check('dry-run soul holds none of the fixture’s planted client, person, email, phone, address or secrets', mk.status === 0 && leaked.length === 0, leaked.join(', '));
    } else skip('dry-run soul', 'prompts/fixtures/the-blink-test.soul.md is missing');
    const bad = { 'old format (frontmatter and fixed sections)': '---\nsoul_format: 1\nname: X\n---\n## Judgement\n\n### A\n\ntext\n', 'a chunk with no Load when': readFileSync(sampleSoul, 'utf8').replace(/^Load when:.*\r?\n/m, '') };
    for (const [name, text] of Object.entries(bad)) {
      const f = path.join(scratch, 'bad.md'); writeFileSync(f, text);
      check(`parser rejects ${name}`, !parseCheck(f).ok, parseCheck(f).problems.slice(0, 2).join('; '));
    }
  }

  // =========================================================================
  // B. The local secret check (step 5)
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
      check('local check (sh): a clean soul prints nothing', rc.out.trim() === '', flat(rc.out, 120));
      const missed = Object.entries(at).filter(([, line]) => !new RegExp(`\\bline ${line}\\b`).test(rd.out)).map(([k]) => k);
      check('local check (sh): every planted line is flagged by line number', missed.length === 0, missed.join(', '));
      check('local check (sh): output holds no secret and no 8-character piece', echoes(rd.out, secrets).length === 0, echoes(rd.out, secrets).length + ' pieces');
      check('local check (sh): output is only "class line N"', rd.out.trim().split('\n').every((l) => /^[a-z_]+ line \d+$/.test(l.trim())), rd.out.trim().split('\n').find((l) => !/^[a-z_]+ line \d+$/.test(l.trim())));
    } else skip('local check (sh)', 'no bash found');

    if (ps) {
      const mk = (soul) => `$folder = '${path.join(dir, 'my-soul')}'\n$soul = '${soul}'\n${blocks.checkPs}`;
      const rc = await runPs(mk(cleanPath), dir), rd = await runPs(mk(soulPath), dir);
      allOut.push(rc.out, rd.out);
      check('local check (PowerShell): a clean soul prints nothing', rc.out.trim() === '', flat(rc.out, 120));
      const missed = Object.entries(at).filter(([, line]) => !new RegExp(`\\bline ${line}\\b`).test(rd.out)).map(([k]) => k);
      check('local check (PowerShell): every planted line is flagged by line number', missed.length === 0, missed.join(', '));
      check('local check (PowerShell): output holds no secret and no 8-character piece', echoes(rd.out, secrets).length === 0);
    } else skip('local check (PowerShell)', 'no PowerShell found');
  }

  // =========================================================================
  // C. The one request script (step 10): upload, confirm and new version, once per shell and per reply
  // =========================================================================
  const setup = (name) => {
    const dir = path.join(scratch, name); const folder = path.join(dir, 'my-soul'); mkdirSync(folder, { recursive: true });
    const soul = path.join(folder, 'the-night-window.soul.md'); writeFileSync(soul, clean);
    return { dir, folder, soul, keyf: path.join(folder, 'the-night-window.soulkey'), reply: path.join(folder, '.reply.tmp') };
  };
  // A request as the table in the prompt names it, pointed at the mock; N is the version to confirm.
  const row = (name, v = 1) => ({ ...reqRows[name], url: fix(reqRows[name].url).replace(/\/N\//, `/${v}/`) });
  const shReq = (s, r) => `SOUL='${fwd(s.soul)}'\nKEYF='${fwd(s.keyf)}'\nREPLY='${fwd(s.reply)}'\nMETHOD='${r.method}'\nURL='${r.url}'\nAUTH='${r.auth ? 1 : ''}'\n${blocks.upSh}`;
  const psReq = (s, r) => `$soul = '${s.soul}'\n$keyf = '${s.keyf}'\n$method = '${r.method}'\n$url = '${r.url}'\n$auth = '${r.auth ? 1 : ''}'\n${blocks.upPs}`;
  // The script prints "status N", then one JSON line of allowed fields.
  const summary = (out) => { const l = out.split('\n').map((x) => x.trim()).find((x) => x.startsWith('{')); try { return l ? JSON.parse(l) : {}; } catch { return {}; } };
  const keyFields = (out) => /"(soul_key|claim_url|key_file)"/.test(out);
  const lastReq = () => mock.requests.at(-1);
  const keyNow = () => mock.keys.at(-1);
  const nChunks = (clean.match(/^## [a-z0-9.\\-]+: /gm) || []).length;
  const intakeNames = parseCheck(soulSrc).intake?.join(',') || '';
  const soulSha = createHash('sha256').update(Buffer.from(clean, 'utf8')).digest('hex');
  const only = (s) => readdirSync(s.folder).sort().join(',') === 'the-night-window.soul.md,the-night-window.soulkey';

  const shells = [['sh', runSh, shReq, true], ['PowerShell', runPs, psReq, false]];
  for (const [label, run, req, hasReplyFile] of shells) {
    if (label === 'sh' && !bash) { skip('upload (sh)', 'no bash found'); continue; }
    if (label === 'PowerShell' && !ps) { skip('upload (PowerShell)', 'no PowerShell found'); continue; }
    const tag = `upload (${label})`;
    const up = (s) => req(s, row('Upload'));

    // 201 and a live version, then the confirm and a new version
    {
      const s = setup(`ok-${label}`); mock.next.push('ok'); const reqBefore = mock.requests.length;
      const r = await run(up(s), s.dir); allOut.push(r.out); const j = summary(r.out);
      check(`${tag}: exactly one request reached the mock`, mock.requests.length === reqBefore + 1, `saw ${mock.requests.length - reqBefore}`);
      const key = keyNow();
      check(`${tag}: 201 prints the status, the soul id and state live`, /status 201/.test(r.out) && /^soul_[0-9A-Z]{10}$/.test(j.soul_id || '') && j.state === 'live', flat(r.out));
      check(`${tag}: 201 prints the summary (version, chunks, intake, changed ids, suggestion)`, j.version === 1 && j.chunk_count === nChunks && (j.intake_fields || []).join(',') === intakeNames && /^about,intake,/.test((j.changed?.added || []).join(',')) && (j.check?.suggestions || []).length >= 1, flat(r.out, 240));
      check(`${tag}: the summary holds no soul_key, claim_url or key_file field`, !keyFields(r.out));
      check(`${tag}: key file is written, and equals key_file.content`, existsSync(s.keyf) && readFileSync(s.keyf, 'utf8') === mock.lastKeyFile);
      const kf = existsSync(s.keyf) ? readFileSync(s.keyf, 'utf8') : '';
      check(`${tag}: key file holds soul_id, soul_key and a key page line`, /^soul_id: soul_/m.test(kf) && new RegExp(`^soul_key: ${key}$`, 'm').test(kf) && /^open: /m.test(kf));
      check(`${tag}: key-echo, no key and no 8-character piece in any output`, echoes(r.out, [key, `${mock.url}/key#${key}`]).length === 0);
      check(`${tag}: no claim link in the output`, !/\/key#/.test(r.out));
      if (hasReplyFile) check(`${tag}: reply file is deleted`, !existsSync(s.reply));
      else check(`${tag}: no reply file was ever written`, readdirSync(s.folder).every((f) => !/reply/i.test(f)));
      const q = lastReq();
      check(`${tag}: one POST to /api/souls, text/markdown; charset=utf-8, body is the soul, no Authorization`, q.method === 'POST' && q.url === '/api/souls' && /^text\/markdown;\s*charset=utf-8$/i.test(q.contentType) && q.sha === soulSha && q.authOk === false, `${q.contentType}, ${q.bytes} bytes`);
      check(`${tag}: folder holds only the soul and the key file`, only(s), readdirSync(s.folder).join(','));

      // the confirm: the same script, with the confirm row of the table
      const ctag = `confirm (${label})`;
      mock.next.push('ok'); const pubBefore = mock.published.length;
      const c = await run(req(s, row('Confirm a draft', 1)), s.dir); allOut.push(c.out);
      const cq = lastReq();
      check(`${ctag}: 200 prints "status 200" and the mock saw version 1 published`, /status 200/.test(c.out) && mock.published.length === pubBefore + 1 && mock.published.at(-1) === 1, flat(c.out));
      check(`${ctag}: POST to /api/soul/versions/1/publish with the soul key in Authorization`, cq.method === 'POST' && cq.url === '/api/soul/versions/1/publish' && cq.authOk === true);
      check(`${ctag}: key-echo, no key and no 8-character piece in the output`, echoes(c.out, [key]).length === 0);
      check(`${ctag}: no reply or header file is left behind, and the key file is unchanged`, only(s) && readFileSync(s.keyf, 'utf8') === kf, readdirSync(s.folder).join(','));

      // a wrong key
      writeFileSync(s.keyf, kf.replace(/^soul_key: .*/m, `soul_key: ${'ssk_' + randomBytes(24).toString('hex').toUpperCase().slice(0, 38)}`));
      const wrongKey = readFileSync(s.keyf, 'utf8').match(/^soul_key: (.*)$/m)[1];
      mock.next.push('ok');
      const w = await run(req(s, row('Confirm a draft', 1)), s.dir); allOut.push(w.out); const wj = summary(w.out);
      check(`${ctag}: a wrong key prints "status 401", wrong_key and the message`, /status 401/.test(w.out) && wj.error?.code === 'wrong_key' && /Nothing was changed/.test(wj.error?.message || ''), flat(w.out));
      check(`${ctag}: a wrong key is not echoed either`, echoes(w.out, [wrongKey]).length === 0);
      writeFileSync(s.keyf, kf);

      // 503 and a dropped connection
      mock.next.push('scan_unavailable');
      const u = await run(req(s, row('Confirm a draft', 1)), s.dir); allOut.push(u.out);
      check(`${ctag}: 503 prints "status 503" and the message`, /status 503/.test(u.out) && summary(u.out).error?.code === 'scan_unavailable', flat(u.out));
      mock.next.push('drop');
      const d = await run(req(s, row('Confirm a draft', 1)), s.dir); allOut.push(d.out);
      check(`${ctag}: a dropped connection says "network error"`, /network error/i.test(d.out), flat(d.out));

      // a new version: PUT with the key from the key file, no new key file
      const ntag = `new version (${label})`;
      mock.next.push('ok'); const putBefore = mock.requests.length;
      const p = await run(req(s, row('New version')), s.dir); allOut.push(p.out); const pj = summary(p.out);
      const pq = lastReq();
      check(`${ntag}: one PUT to /api/soul, text/markdown, the soul as body, the soul key in Authorization`, mock.requests.length === putBefore + 1 && pq.method === 'PUT' && pq.url === '/api/soul' && /^text\/markdown;\s*charset=utf-8$/i.test(pq.contentType) && pq.sha === soulSha && pq.authOk === true, `${pq.method} ${pq.url}`);
      check(`${ntag}: prints the status and version 2, the key file is unchanged, and no reply is left`, /status 201/.test(p.out) && pj.version === 2 && readFileSync(s.keyf, 'utf8') === kf && only(s), flat(p.out));
      check(`${ntag}: key-echo, no key and no 8-character piece in the output`, echoes(p.out, [key]).length === 0 && !keyFields(p.out));
    }

    // 202 and a draft, the reply an older server gave: the key file is still written and the reply is not thrown away
    {
      const s = setup(`ok202-${label}`); mock.next.push('ok202');
      const r = await run(up(s), s.dir); allOut.push(r.out);
      check(`${tag}: a 202 reply is a success too: "status 202", state draft, and the key file is written`, /status 202/.test(r.out) && summary(r.out).state === 'draft' && existsSync(s.keyf) && readFileSync(s.keyf, 'utf8') === mock.lastKeyFile, flat(r.out, 120));
      check(`${tag}: a 202 reply leaks no key`, echoes(r.out, [keyNow(), `${mock.url}/key#${keyNow()}`]).length === 0 && !keyFields(r.out));
    }

    // scan rejection
    {
      const s = setup(`secret-${label}`); mock.next.push('secret_found'); const before = mock.keys.length;
      const r = await run(up(s), s.dir); allOut.push(r.out); const e = summary(r.out).error || {};
      const lines = (e.findings || []).filter((f) => f.class === 'api_key').map((f) => f.line).join(',');
      check(`${tag}: scan rejection prints code, message and class and line`, /status 422/.test(r.out) && e.code === 'secret_found' && /Nothing was saved/.test(e.message || '') && lines === '212,488', flat(r.out, 160));
      check(`${tag}: scan rejection writes no key file${hasReplyFile ? ' and leaves no reply file' : ''}`, !existsSync(s.keyf) && (!hasReplyFile || !existsSync(s.reply)));
      check(`${tag}: scan rejection minted no key`, mock.keys.length === before);
    }

    // the other errors of design 7.3 that an upload can meet
    for (const [mode, code, want] of [['rate_limited', 429, /Wait a minute/], ['file_too_big', 413, /The limit is 750,000\. Nothing was saved/], ['scan_unavailable', 503, /The scan could not finish\. Nothing was saved\./], ['too_thin', 422, /general advice anyone could find\. Nothing was saved/], ['not_in_format', 422, /no chunk headings\. Nothing was saved/]]) {
      const s = setup(`${mode}-${label}`); mock.next.push(mode);
      const r = await run(up(s), s.dir); allOut.push(r.out); const e = summary(r.out).error || {};
      check(`${tag}: ${mode} prints "status ${code}", the code and the message`, new RegExp(`status ${code}`).test(r.out) && e.code === mode && want.test(e.message || ''), flat(r.out, 140));
      check(`${tag}: ${mode} writes no key file and keeps the soul`, !existsSync(s.keyf) && existsSync(s.soul) && (!hasReplyFile || !existsSync(s.reply)));
    }
    {
      const s = setup(`format-${label}`); mock.next.push('format_problems');
      const r = await run(up(s), s.dir); allOut.push(r.out);
      const got = (summary(r.out).error?.problems || []).map((p) => `${p.code} ${p.id} line ${p.line}`).join('; ');
      check(`${tag}: format_problems prints each problem as code, chunk id and line`, /status 422/.test(r.out) && got === 'broken_link look.light line 212; missing_load_when price.rush line 40; duplicate_id about line 90', flat(r.out, 200));
      check(`${tag}: format_problems writes no key file`, !existsSync(s.keyf));
    }

    // dropped connection
    {
      const s = setup(`drop-${label}`); mock.next.push('drop');
      const r = await run(up(s), s.dir); allOut.push(r.out);
      check(`${tag}: a dropped connection says "network error" and writes no key file`, /network error/i.test(r.out) && !existsSync(s.keyf), flat(r.out, 300));
    }

    // key file already exists: never overwritten, and the reply is kept (sh) so the key is not lost
    {
      const s = setup(`exists-${label}`); writeFileSync(s.keyf, 'mine, do not touch\n'); mock.next.push('ok');
      const r = await run(up(s), s.dir); allOut.push(r.out);
      check(`${tag}: an existing key file is never overwritten`, readFileSync(s.keyf, 'utf8') === 'mine, do not touch\n');
      check(`${tag}: key-echo holds when the key file could not be written`, echoes(r.out, [keyNow()]).length === 0);
      if (hasReplyFile) check(`${tag}: reply file is kept when the key file could not be written`, existsSync(s.reply));
    }
  }
  check('key-echo over all output of the whole run', echoes(allOut.join('\n'), mock.keys).length === 0, `${mock.keys.length} keys minted`);
} finally {
  await mock.close();
  rmSync(scratch, { recursive: true, force: true });
}

const bad = results.filter((r) => r.ok === false).length, skipped = results.filter((r) => r.ok === null).length;
console.log(`\n${results.filter((r) => r.ok).length} passed, ${bad} failed, ${skipped} skipped`);
process.exit(bad ? 1 : 0);
