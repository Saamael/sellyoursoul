import test from 'node:test';
import assert from 'node:assert/strict';
import { replaceContact, totalContact, luhnOk, ibanOk } from './contact.ts';
import { rand, randInt } from './fixtures.ts';

function luhnCard(prefix: string, len: number): string {
  for (;;) {
    const body = prefix + rand('0123456789', len - prefix.length - 1);
    for (let d = 0; d < 10; d++) if (luhnOk(body + d)) return body + d;
  }
}

function makeIban(country: string, bbanLen: number): string {
  const bban = rand('0123456789', bbanLen);
  for (let c = 2; c <= 98; c++) {
    const check = String(c).padStart(2, '0');
    const iban = country + check + bban;
    if (ibanOk(iban)) return iban;
  }
  throw new Error('no check digits');
}

const group4 = (s: string) => s.replace(/(.{4})/g, '$1 ').trim();

test('emails are replaced and counted', () => {
  const user = rand('abcdefghijklmnop', 8);
  const r = replaceContact(`Write to ${user}@studio-${rand('abcdef', 4)}.co.uk or ${user}+tag@example.org today.`);
  assert.equal(r.counts.email, 2);
  assert.equal(r.text.includes('@'), false);
  assert.ok(r.text.includes('[email]'));
  assert.deepEqual(r.lines, [1]);
});

test('cards: Luhn-valid 16 digits, with spaces or hyphens', () => {
  const card = luhnCard('4', 16);
  for (const form of [card, group4(card), group4(card).replace(/ /g, '-')]) {
    const r = replaceContact(`Pay with ${form} now.`);
    assert.equal(r.counts.card, 1, form.length + '');
    assert.equal(r.text, 'Pay with [card] now.');
  }
});

test('IBANs: valid checksum, with and without spaces', () => {
  for (const [cc, n] of [['DE', 18], ['GB', 18], ['FR', 23]] as const) {
    const iban = makeIban(cc, n);
    for (const form of [iban, group4(iban)]) {
      const r = replaceContact(`Send to ${form}.`);
      assert.equal(r.counts.iban, 1, cc);
      assert.equal(r.text, 'Send to [iban].');
    }
  }
});

test('phones: international, 3-3-4 and trunk-0 groups', () => {
  const cases = ['+44 20 7946 0958', '+1 (415) 555 0132', '415-555-0132', '(415) 555-0132', '0044 20 7946 0958', '020 7946 0958', '+971 50 123 4567'];
  for (const p of cases) {
    const r = replaceContact(`Call ${p} after lunch.`);
    assert.equal(r.counts.phone, 1, p);
    assert.equal(r.text, 'Call [phone] after lunch.', p);
  }
});

test('ordinary numbers are left alone', () => {
  const keep = [
    'Written on 2026-11-14 at 09:30.',
    'Budget 12,500 USD over 3 phases, 40 hours a week.',
    'Order 1234567 shipped in 2 days.',
    'Version 3.12.4 of the library, build 20261114.',
    'Colour #ef6a4c at 70% opacity, 18 px type.',
    'A card number that fails Luhn: 4111 1111 1111 1112.',
    'Ratio 1:1.618 and range 100-200-300.',
    'Use image@2x.png and @scope/pkg in the file.',
  ];
  for (const t of keep) {
    const r = replaceContact(t);
    assert.equal(totalContact(r.counts), 0, t);
    assert.equal(r.text, t);
    assert.deepEqual(r.lines, []);
  }
});

test('disguises: full-width digits and zero-width characters are read after NFKC', () => {
  const card = luhnCard('5', 16);
  const wide = [...group4(card)].map((c) => (/\d/.test(c) ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join('');
  assert.equal(replaceContact(`card ${wide}`).counts.card, 1);
  const zw = [...card].join('\u200B');
  assert.equal(replaceContact(`card ${zw}`).counts.card, 1);
  const user = rand('abcdefgh', 6);
  assert.equal(replaceContact(`${user}\u200B@exam\u200Bple.com`).counts.email, 1);
});

test('lines without a match keep their original characters; counts and lines are exact', () => {
  const user = rand('abcdefgh', 6);
  const original = 'Caf\u00e9 \uff21 line\u200B one';
  const text = [original, `mail ${user}@example.com`, 'plain', `${user}@example.com and ${user}@example.net`].join('\r\n');
  const r = replaceContact(text);
  assert.equal(r.text.split('\n')[0], original);
  assert.deepEqual(r.lines, [2, 4]);
  assert.equal(r.counts.email, 3);
});

test('property: replacing is idempotent and leaves no contact data behind', () => {
  for (let i = 0; i < 100; i++) {
    const parts = [
      `${rand('abcdefghijk', 3 + randInt(6))}@${rand('abcdefghij', 4)}.com`,
      luhnCard(['4', '5', '37'][randInt(3)] as string, 16),
      makeIban('DE', 18),
      `+${1 + randInt(98)} ${rand('0123456789', 3)} ${rand('0123456789', 3)} ${rand('0123456789', 4)}`,
    ];
    const text = `intro ${parts.join(' and ')} outro`;
    const once = replaceContact(text);
    assert.equal(totalContact(once.counts) >= 3, true);
    for (const p of parts) assert.equal(once.text.includes(p), false);
    const twice = replaceContact(once.text);
    assert.equal(twice.text, once.text);
    assert.equal(totalContact(twice.counts), 0);
  }
});
