// Verbatim guard (doc 03 D10, property P5): no run of more than 20 consecutive words copied from the chunks,
// and copied words make up at most 35% of the answer.

export const MAX_RUN_WORDS = 20;
export const MAX_COPIED_SHARE = 0.35;
const SHINGLE = 8;

export function words(text: string): string[] {
  return text.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
}

export interface Verbatim {
  longest_run: number;
  copied_share: number;
  ok: boolean;
}

/** Longest common run of words between the answer and any one source text, and the share of answer words in 8-word copies. */
export function checkVerbatim(answer: string, sources: string[]): Verbatim {
  const a = words(answer);
  let longest = 0;
  const covered = new Array<boolean>(a.length).fill(false);
  for (const src of sources) {
    const s = words(src);
    // longest common substring over words, one row at a time
    let prev = new Array<number>(s.length + 1).fill(0);
    for (let i = 1; i <= a.length; i++) {
      const cur = new Array<number>(s.length + 1).fill(0);
      for (let j = 1; j <= s.length; j++) {
        if (a[i - 1] === s[j - 1]) {
          cur[j] = prev[j - 1]! + 1;
          if (cur[j]! > longest) longest = cur[j]!;
          if (cur[j]! >= SHINGLE) for (let k = 0; k < SHINGLE; k++) covered[i - 1 - k] = true;
        }
      }
      prev = cur;
    }
  }
  const copied = covered.filter(Boolean).length;
  const share = a.length ? copied / a.length : 0;
  return { longest_run: longest, copied_share: Math.round(share * 1000) / 1000, ok: longest <= MAX_RUN_WORDS && share <= MAX_COPIED_SHARE };
}
