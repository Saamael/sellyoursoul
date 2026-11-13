// Scan copy of a text. The stored text keeps its original characters; only the copy
// that the rules read is normalised (NFKC, invisible characters removed).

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

export function countInvisible(line: string): number {
  const m = line.match(INVISIBLE_RE);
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
