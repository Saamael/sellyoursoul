import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ERRORS, errorBody, errorResponse, json, lineList, messages, ndjsonResponse, SECURITY_HEADERS, v } from './index.ts';
import { entropyRun, ownApiKey } from '../scrub/fixtures.ts';

// The 7.3 table, written out here so a change to a message or a status has to change a test too.
const TABLE: Array<[string, number, string]> = [
  ['no_credit', 402, 'Your credit is used up. Nothing was charged for this question. Add credit, or ask from an agent with a wallet.'],
  ['rate_limited', 429, "That’s a lot of questions in one minute. Nothing was charged. Wait a minute and ask again."],
  ['answer_failed', 502, "The soul couldn’t answer just now. Nothing was charged. Ask again in a moment."],
  ['wrong_key', 401, "That key doesn’t open anything here. Nothing was changed. Check that you used the key file from your upload."],
  ['file_too_big', 413, 'This soul is 812,400 bytes. The limit is 750,000. Nothing was saved. Trim it and drop it again.'],
  ['format_problems', 422, 'We found 3 problems in the chunk format, such as a broken link in `look.light` (line 212). Nothing was saved. Fix them and drop the file again.'],
  ['not_in_format', 422, 'This file has no chunk headings. Nothing was saved. Use the prompt to write the soul in chunks, then drop it again.'],
  ['secret_found', 422, 'We found 2 things that look like API keys (lines 212 and 488). Nothing was saved. Remove them and drop the file again.'],
  ['names_found', 422, 'We found what look like 3 names of people or clients, on lines 40, 41 and 97. Nothing was saved. Replace them with placeholders such as [client] and drop the file again.'],
  ['injection_found', 422, 'We found text that gives orders to an AI, on line 40. Nothing was saved. A soul holds advice for people. Remove it and drop the file again.'],
  ['hidden_text', 422, 'We found hidden text on line 12. Nothing was saved. Remove it and drop the file again.'],
  ['too_thin', 422, 'This soul reads as general advice anyone could find. Nothing was saved. Add your own prices, mistakes and rules of thumb, then try again.'],
  ['scan_unavailable', 503, 'The scan could not finish. Nothing was saved. Try again in a minute.'],
  ['quota_full', 429, 'This network has had its free keys for today. Nothing was charged. Use the key already in this browser, or come back tomorrow.'],
  ['promo_empty', 429, "All of today’s free credit has been given out. Nothing was charged. Come back tomorrow."],
  ['turnstile_failed', 400, "We couldn’t check this browser. Nothing was created. Reload the page and try again."],
  ['secret_in_input', 422, 'Your question looks like it contains a key. Nothing was sent or charged. Remove it and ask again.'],
  ['soul_unavailable', 404, "This soul isn’t taking questions right now. Nothing was charged. Try another soul."],
  ['payouts_not_live', 501, 'Payouts are not live yet. Your balance is safe. Check back after the hackathon.'],
  ['topup_failed', 502, "We couldn’t start the top-up. Nothing was charged. Try again in a moment."],
];

test('the error table matches design 7.3 exactly', () => {
  for (const [code, status, message] of TABLE) {
    const spec = (ERRORS as Record<string, { status: number; message: string }>)[code];
    assert.ok(spec, code);
    assert.equal(spec.status, status, code);
    assert.equal(spec.message, message, code);
  }
});

test('every message follows the voice rules: no banned words, no emoji, no em dash', () => {
  for (const [code, spec] of Object.entries(ERRORS)) {
    assert.doesNotMatch(spec.message, /\b(?:sign in|log in|account|user|token|password|login)\b/i, code);
    assert.doesNotMatch(spec.message, /—|\p{Extended_Pictographic}/u, code);
    assert.match(spec.message, /\.$/, code);
    assert.doesNotMatch(spec.message, /[a-z]'[a-z]/i, `${code}: use a curly apostrophe`);
    assert.match(spec.message, /Nothing was (?:charged|changed|saved|created|sent)|balance is safe/, `${code}: say what was kept safe`);
  }
});

test('number-carrying messages reproduce the table wording', () => {
  assert.equal(messages.fileTooBig(812400, 750000), ERRORS.file_too_big.message);
  assert.equal(messages.formatProblems(3, { id: 'look.light', line: 212 }), ERRORS.format_problems.message);
  assert.equal(messages.secretFound([212, 488]), ERRORS.secret_found.message);
  assert.equal(messages.namesFound([40, 41, 97], 3), ERRORS.names_found.message);
  assert.equal(messages.injectionFound([40]), ERRORS.injection_found.message);
  assert.equal(messages.hiddenText([12]), ERRORS.hidden_text.message);
  assert.equal(lineList([97, 40, 41, 40]), 'lines 40, 41 and 97');
  assert.match(messages.secretFound([7]), /^We found 1 thing that looks like an API key \(line 7\)\. .* Remove it /);
});

test('errors have the documented shape and charge nothing', async () => {
  const res = errorResponse('no_credit');
  assert.equal(res.status, 402);
  assert.deepEqual(await res.json(), { error: { code: 'no_credit', message: ERRORS.no_credit.message, charged_micro: 0 } });
  const extra = errorBody('secret_found', { extra: { findings: [{ class: 'api_key', line: 212 }] } });
  assert.equal(extra.error.charged_micro, 0);
  assert.equal(extra.error.code, 'secret_found');
  assert.equal(errorResponse('rate_limited').headers.get('retry-after'), '60');
});

test('responses carry the security headers and no-store', () => {
  for (const res of [json({ a: 1 }), errorResponse('wrong_key'), ndjsonResponse(async () => {})]) {
    for (const [k, val] of Object.entries(SECURITY_HEADERS)) assert.equal(res.headers.get(k), val, k);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
});

test('SECURITY_HEADERS stay in step with src/index.ts', () => {
  const src = readFileSync(join(import.meta.dirname, '..', 'index.ts'), 'utf8');
  for (const val of Object.values(SECURITY_HEADERS)) assert.ok(src.includes(JSON.stringify(val).slice(1, -1)) || src.includes(val), val);
});

test('ndjson streams one object per line, and a throw ends with server_error and no message', async () => {
  const ok = ndjsonResponse(async (emit) => {
    emit({ stage: 'read' });
    emit({ stage: 'size' });
  });
  assert.match(ok.headers.get('content-type') ?? '', /application\/x-ndjson/);
  assert.deepEqual((await ok.text()).trim().split('\n').map((l) => JSON.parse(l)), [{ stage: 'read' }, { stage: 'size' }]);

  const secret = ownApiKey();
  const bad = ndjsonResponse(async (emit) => {
    emit({ stage: 'read' });
    throw new Error(`boom ${secret}`);
  });
  const text = await bad.text();
  const lines = text.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines[1].type, 'error');
  assert.equal(lines[1].error.code, 'server_error');
  assert.ok(!text.includes(secret.slice(4, 12)));
});

const body = (text: string, headers: Record<string, string> = {}): Request =>
  new Request('https://x.test/api', { method: 'POST', body: text, headers });

const askSchema = v.object({
  question: v.string({ minBytes: 3, maxBytes: 2000 }),
  idem_key: v.string({ minBytes: 8, maxBytes: 64 }),
  limit: v.optional(v.integer(1, 10)),
  context: v.optional(v.stringRecord({ maxKeys: 12, maxBytes: 2000, keyPattern: /^[a-z_]+$/, value: v.string({ maxBytes: 120 }) })),
});

test('validators: shape, caps, unknown keys, and no input echoed in a failure', async () => {
  const good = await v.parseBody(body(JSON.stringify({ question: 'How much?', idem_key: 'abcdefgh', limit: 3, context: { a: 'b' } })), 10_000, askSchema);
  assert.ok(good.ok);

  const secret = entropyRun(40);
  const cases = [
    { question: 'hi', idem_key: 'abcdefgh' }, // too short
    { question: 'x'.repeat(2001), idem_key: 'abcdefgh' }, // too long
    { question: 'How much?', idem_key: 'abcdefgh', extra: secret }, // unknown key
    { question: 'How much?', idem_key: 'abcdefgh', limit: 11 },
    { question: 'How much?', idem_key: 'abcdefgh', limit: 1.5 },
    { question: 'How much?', idem_key: 'abcdefgh', context: { [secret]: 'v' } },
    { question: 'How much?', idem_key: 'abcdefgh', context: { a: 'v'.repeat(121) } },
    { question: 'How much?', idem_key: 'abcdefgh', context: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`k${'a'.repeat(i)}`.replace(/\d/g, ''), 'v'])) },
    [],
    'text',
  ];
  for (const c of cases) {
    const r = await v.parseBody(body(JSON.stringify(c)), 10_000, askSchema);
    assert.ok(!r.ok);
    if (!r.ok) {
      assert.equal(r.response.status, 400);
      const text = await r.response.text();
      assert.ok(!text.includes(secret.slice(0, 8)));
      assert.equal(JSON.parse(text).error.code, 'invalid_input');
    }
  }
});

test('body cap is enforced by header and by counting, before parsing', async () => {
  assert.deepEqual(await v.readJsonBody(body('{"a":1}', { 'content-length': '999999' }), 100), { ok: false, reason: 'too_big' });
  assert.deepEqual(await v.readJsonBody(body('{"a":"' + 'x'.repeat(300) + '"}'), 100), { ok: false, reason: 'too_big' });
  assert.deepEqual(await v.readJsonBody(body('{nope'), 100), { ok: false, reason: 'bad_json' });
  assert.deepEqual(await v.readJsonBody(body('{"a":1}'), 100), { ok: true, value: { a: 1 } });
});

test('string byte caps count UTF-8 bytes', () => {
  const s = v.string({ maxBytes: 5 });
  assert.ok(s('abcde', 'f').ok);
  assert.ok(!s('ééé', 'f').ok); // 6 bytes
});

test('looksLikeKey flags key-shaped text in questions', () => {
  assert.equal(v.looksLikeKey('How do I price a poster?'), false);
  assert.equal(v.looksLikeKey('why does ' + ownApiKey() + ' fail'), true);
});
