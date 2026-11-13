import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { log, redact, redactString, setSink } from './redact.ts';
import { SECRET_SAMPLES, entropyRun, ownApiKey, ownSoulKey, rand } from '../scrub/fixtures.ts';

function capture(fn: () => void): string[] {
  const lines: string[] = [];
  const restore = setSink((l) => lines.push(l));
  try {
    fn();
  } finally {
    restore();
  }
  return lines;
}

function leaks(haystack: string, secret: string): boolean {
  for (let i = 0; i + 8 <= secret.length; i++) if (haystack.includes(secret.slice(i, i + 8))) return true;
  return false;
}

test('P15: planted secrets, questions, answers and soul text never reach a log line', () => {
  const planted = [
    ...SECRET_SAMPLES.map((s) => s.make()),
    ownSoulKey(),
    ownApiKey(),
    'How much should I charge a client in Lisbon for a logo? ' + rand('abcdefghij ', 60),
  ];
  for (const p of planted) {
    const lines = capture(() => {
      log('ask.done', {
        soul_id: 'soul_abcdef1234',
        tokens: 812,
        // The same text under allowed and forbidden field names, in a string, and in an array.
        note: p,
        question: p,
        headers: p,
        detail: p,
        list: [p, 'ok'],
        nested: { deep: p } as never,
      });
    });
    assert.equal(lines.length, 1);
    assert.ok(!leaks(lines[0] as string, p), `leaked: ${p.length} chars`);
    const parsed = JSON.parse(lines[0] as string);
    assert.equal(parsed.soul_id, 'soul_abcdef1234');
    assert.equal(parsed.tokens, 812);
    assert.ok(!('question' in parsed) && !('headers' in parsed) && !('note' in parsed));
  }
});

test('long strings are omitted, short safe strings pass', () => {
  assert.equal(redactString('class=api_key'), 'class=api_key');
  assert.match(redactString('a '.repeat(100)), /^\[omitted 200 characters\]$/);
  assert.equal(redactString(entropyRun(40)), '[redacted]');
});

test('fields cannot overwrite event or ts, and bad event names are replaced', () => {
  const [line] = capture(() => log('upload.rejected', { event: 'x', ts: 1, class: 'secret_found', line: 212 }));
  const parsed = JSON.parse(line as string);
  assert.equal(parsed.event, 'upload.rejected');
  assert.notEqual(parsed.ts, 1);
  assert.equal(parsed.class, 'secret_found');
  assert.equal(parsed.line, 212);
  const [bad] = capture(() => log(`has spaces ${ownSoulKey()}`));
  assert.equal(JSON.parse(bad as string).event, 'bad_event');
  assert.ok(!(bad as string).includes('spaces'));
});

test('redact drops header, body and ip fields by name', () => {
  const out = redact({ ip: '203.0.113.9', 'cf-connecting-ip': '203.0.113.9', body: 'x', authorization: 'y', cost_nano: 12 });
  assert.deepEqual(out, { cost_nano: 12 });
});

test('no console.log outside the logger', () => {
  const root = join(import.meta.dirname, '..');
  const bad: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts') && !p.endsWith('.test.ts')) {
        const rel = relative(root, p).split(sep).join('/');
        if (rel === 'log/redact.ts') continue;
        if (/\bconsole\s*\.\s*(?:log|info|debug)\b/.test(readFileSync(p, 'utf8'))) bad.push(rel);
      }
    }
  };
  walk(root);
  assert.deepEqual(bad, []);
});
