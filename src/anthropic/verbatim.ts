// Verbatim guard (doc 03 D10, property P5): no run of more than 20 consecutive words copied from the chunks,
// and copied words make up at most 35% of the answer.
//
// Words are compared in a match form (`matchWords`), not as written: format characters a reader never sees are
// dropped (a zero-width space inside a word no longer splits it), accents and other marks are dropped, look-alike
// letters from other scripts are folded to Latin, and digits that stand in for letters are read as those letters.
// Without that, a copy dressed as "vel\u200Bvet" or "vеlvеt" (Cyrillic е) passed this guard and then reached the
// buyer whole, because the markdown sanitiser strips the invisible characters afterwards (red-team, 29 Nov 2026).

import { foldConfusables } from "../scrub/confusables.ts";

export const MAX_RUN_WORDS = 20;
export const MAX_COPIED_SHARE = 0.35;
const SHINGLE = 8;

/** Words as a reader counts them. Used for counts and logs. */
export function words(text: string): string[] {
  return text.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
}

// Digits and signs that stand in for letters, and letters that pass for each other once case is gone.
const SKELETON: Record<string, string> = { "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g", "i": "l", "|": "l", "@": "a", "$": "s" };
// Format characters (zero-width, joiners, bidi, tags, soft hyphen) and variation selectors: invisible, never a word break.
const FORMAT = /[\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]/gu;

/**
 * Words in their match form, for the verbatim guard only. Both sides of a comparison go through the same steps,
 * so a copy matches however it is dressed, and two different words only collide when they look the same.
 */
export function matchWords(text: string): string[] {
  const plain = foldConfusables(text.normalize("NFKC").replace(FORMAT, ""))
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[0-9i|@$]/g, (c) => SKELETON[c] ?? c);
  return plain.match(/[\p{L}\p{N}]+/gu) ?? [];
}

export interface Verbatim {
  longest_run: number;
  copied_share: number;
  ok: boolean;
}

/** Longest common run of words between the answer and any one source text, and the share of answer words in 8-word copies. */
export function checkVerbatim(answer: string, sources: string[]): Verbatim {
  const a = matchWords(answer);
  let longest = 0;
  const covered = new Array<boolean>(a.length).fill(false);
  for (const src of sources) {
    const s = matchWords(src);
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
