// Scan copy of a text. The stored text keeps its original characters; only the copy
// that the rules read is normalised (NFKC, invisible characters removed).

import { foldConfusables } from './confusables.ts';

// Zero-width, soft hyphen, word joiner, BOM, bidi controls, tag characters, variation selectors supplement.
export const INVISIBLE_RE =
  /[\u00AD\u180E\u200B-\u200D\u2060\uFEFF\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;

// Characters that have no honest use in a soul: bidi controls and tag characters.
export const SNEAKY_RE = /[\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/u;

export function splitLines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split('\n');
}

export function scanCopy(line: string): string {
  return line.normalize('NFKC').replace(INVISIBLE_RE, '');
}

/**
 * The copy the secret and injection rules read: the scan copy with look-alike letters folded to Latin
 * (src/scrub/confusables.ts), so "іgnоre" with Cyrillic letters reads as "ignore". Never stored: contact
 * replacement (contact.ts) keeps using scanCopy, so a soul in another script keeps its letters.
 */
export function matchCopy(line: string): string {
  return foldConfusables(scanCopy(line));
}

// Joiners with an honest use: the zero-width joiner inside an emoji (a family, a flag, a skin tone), and the
// zero-width joiner or non-joiner between two letters of a script that needs them to spell words (Persian,
// Arabic, Hindi and others). They are not counted as hidden text. The scan copy still drops them, so a rule
// reads the same words either way.
const EMOJI_JOINER_RE = /(?<=[\p{Extended_Pictographic}️\u{1F3FB}-\u{1F3FF}])‍(?=\p{Extended_Pictographic})/gu;
const JOINING = '\\p{Script=Arabic}\\p{Script=Syriac}\\p{Script=Devanagari}\\p{Script=Bengali}\\p{Script=Gurmukhi}\\p{Script=Gujarati}\\p{Script=Oriya}\\p{Script=Tamil}\\p{Script=Telugu}\\p{Script=Kannada}\\p{Script=Malayalam}\\p{Script=Sinhala}\\p{Script=Khmer}\\p{Script=Myanmar}';
const SCRIPT_JOINER_RE = new RegExp(`(?<=[${JOINING}])[\\u200C\\u200D](?=[${JOINING}])`, 'gu');

export function countInvisible(line: string): number {
  const m = line.replace(EMOJI_JOINER_RE, '').replace(SCRIPT_JOINER_RE, '').match(INVISIBLE_RE);
  return m ? m.length : 0;
}

// Upper-cased, with spaces and hyphens removed. Used for our own key formats.
export function compact(copy: string): string {
  return copy.toUpperCase().replace(/[\s-]+/g, '');
}

export function shannon(s: string): number {
  if (s.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  const n = [...s].length;
  let h = 0;
  for (const c of counts.values()) {
    const p = c / n;
    h -= p * Math.log2(p);
  }
  return h;
}
