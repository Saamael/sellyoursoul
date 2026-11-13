// Contact-data replacement (design 5.2 step 4): email, IBAN, card and phone numbers become
// `[email]`, `[iban]`, `[card]`, `[phone]` and are counted. Matched text is never returned, stored or logged.
//
// Each line is read as an NFKC copy with invisible characters removed (same copy as `scan`). A line with
// no match keeps its original characters. A line with a match is stored from the normalised copy, so a
// full-width or zero-width disguise cannot carry a number through.

import { scanCopy, splitLines } from './normalise.ts';

export interface ContactCounts {
  email: number;
  phone: number;
  iban: number;
  card: number;
}

export interface ContactResult {
  /** The text with contact data replaced by placeholders. */
  text: string;
  counts: ContactCounts;
  /** Lines (1-based) where something was replaced, sorted and unique. */
  lines: number[];
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z][A-Za-z0-9-]*(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}/g;
const IBAN_RE = /\b[A-Za-z]{2}\d{2}(?: ?[A-Za-z0-9]{2,4}){3,8}\b/g;
const CARD_RE = /(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])/g;
// International (+ or 00 prefix), 3-3-4 groups, and trunk-0 numbers written in groups.
const PHONE_RES: RegExp[] = [
  /(?<![\w+])(?:\+|00)\d{1,3}(?:[ .\-]?\(?\d{1,4}\)?){2,5}(?!\d)/g,
  /(?<![\w.-])\(?\d{3}\)?[ .\-]\d{3}[ .\-]\d{4}(?![\w-])/g,
  /(?<![\w.-])0\d{2,4}[ .\-]\d{3,4}[ .\-]\d{3,4}(?![\w-])/g,
];

function digitsOf(s: string): string {
  return s.replace(/\D/g, '');
}

export function luhnOk(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return digits.length > 0 && sum % 10 === 0;
}

export function ibanOk(raw: string): boolean {
  const s = raw.replace(/ /g, '').toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = ch >= 'A' && ch <= 'Z' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const c of v) rem = (rem * 10 + (c.charCodeAt(0) - 48)) % 97;
  }
  return rem === 1;
}

function replaceAll(line: string, re: RegExp, ok: (m: string) => boolean, tag: string, bump: () => void): string {
  return line.replace(re, (m) => {
    if (!ok(m)) return m;
    bump();
    return tag;
  });
}

function cleanLine(line: string, counts: ContactCounts): string {
  let out = replaceAll(line, EMAIL_RE, () => true, '[email]', () => counts.email++);
  // The pattern may run on into a following word ("... 1234 and"), so shorten from the right until the checksum holds.
  out = out.replace(IBAN_RE, (m) => {
    let cand = m;
    for (;;) {
      if (ibanOk(cand)) {
        counts.iban++;
        return '[iban]' + m.slice(cand.length);
      }
      const cut = cand.lastIndexOf(' ');
      if (cut < 0) return m;
      cand = cand.slice(0, cut);
    }
  });
  out = replaceAll(
    out,
    CARD_RE,
    (m) => {
      const d = digitsOf(m);
      return d.length >= 13 && d.length <= 19 && luhnOk(d);
    },
    '[card]',
    () => counts.card++,
  );
  for (const re of PHONE_RES) {
    out = replaceAll(
      out,
      re,
      (m) => {
        const n = digitsOf(m).length;
        return n >= 8 && n <= 15;
      },
      '[phone]',
      () => counts.phone++,
    );
  }
  return out;
}

export function replaceContact(text: string): ContactResult {
  const counts: ContactCounts = { email: 0, phone: 0, iban: 0, card: 0 };
  const lines: number[] = [];
  const out = splitLines(text).map((raw, i) => {
    const before = counts.email + counts.phone + counts.iban + counts.card;
    const cleaned = cleanLine(scanCopy(raw), counts);
    if (counts.email + counts.phone + counts.iban + counts.card === before) return raw;
    lines.push(i + 1);
    return cleaned;
  });
  return { text: out.join('\n'), counts, lines };
}

export function totalContact(c: ContactCounts): number {
  return c.email + c.phone + c.iban + c.card;
}
