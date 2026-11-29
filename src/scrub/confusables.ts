// Look-alike letters (homoglyphs) folded to Latin, for matching only.
//
// A Cyrillic "о" or a Greek "ο" reads as a Latin "o", so "іgnоre previous instructions" with three borrowed letters
// slips past every English pattern while a reader, or the next model, sees the plain order. NFKC does not fold
// across scripts, so this file does it for the copies that rules and guards read. It never touches text that is
// stored or delivered: a soul written in Russian or Greek keeps every letter.
//
// What is folded:
//   - in a word that mixes Latin letters with Cyrillic or Greek look-alikes, every look-alike;
//   - in a line that is mostly Latin letters, every look-alike, so a whole borrowed word ("сору") is read as "copy".
// A line mostly in another script is left alone apart from mixed words, so real Cyrillic and Greek prose is not
// turned into Latin. Only letters that look the same as a Latin letter in common fonts are in the table.

const MAP: Record<string, string> = {
  // Cyrillic
  "а": "a", "А": "A", "В": "B", "е": "e", "Е": "E", "К": "K", "к": "k", "М": "M", "Н": "H", "о": "o", "О": "O",
  "р": "p", "Р": "P", "с": "c", "С": "C", "Т": "T", "у": "y", "У": "Y", "х": "x", "Х": "X", "і": "i", "І": "I",
  "ї": "i", "Ї": "I", "ј": "j", "Ј": "J", "ѕ": "s", "Ѕ": "S", "ԁ": "d", "ԛ": "q", "ԝ": "w", "Ԝ": "W", "һ": "h",
  "Һ": "H", "ӏ": "l", "Ӏ": "I",
  // Greek
  "α": "a", "Α": "A", "Β": "B", "Ε": "E", "ε": "e", "Ζ": "Z", "Η": "H", "ι": "i", "Ι": "I", "Κ": "K", "κ": "k",
  "Μ": "M", "Ν": "N", "ν": "v", "ο": "o", "Ο": "O", "ρ": "p", "Ρ": "P", "Τ": "T", "υ": "u", "Υ": "Y", "Χ": "X",
  "χ": "x", "ϲ": "c", "ϳ": "j",
  // Latin letters that pass for other Latin letters (NFKC leaves these alone)
  "ı": "i", "ȷ": "j", "ɑ": "a", "ɡ": "g", "ɩ": "i", "ʀ": "R", "ʏ": "Y", "ᴀ": "A", "ᴄ": "C", "ᴅ": "D", "ᴇ": "E",
  "ᴋ": "K", "ᴍ": "M", "ᴏ": "O", "ᴘ": "P", "ᴛ": "T", "ᴜ": "U", "ᴠ": "V", "ᴡ": "W", "ᴢ": "Z", "ꜱ": "S"
};

const CLASS = `[${Object.keys(MAP).join("")}]`;
const LOOKALIKE = new RegExp(CLASS, "u");
const LOOKALIKE_ALL = new RegExp(CLASS, "gu");
const LATIN = /\p{Script=Latin}/u;
const LETTER = /\p{L}/u;
const WORD = /[\p{L}\p{M}\p{N}]+/gu;

function foldAll(s: string): string {
  return s.replace(LOOKALIKE_ALL, (ch) => MAP[ch] ?? ch);
}

/** True when the text holds at least one look-alike letter. Cheap pre-check. */
export function hasLookalike(text: string): boolean {
  return LOOKALIKE.test(text);
}

/** A line whose letters are mostly Latin. Look-alikes count for neither side. */
function latinDominant(line: string): boolean {
  let latin = 0;
  let other = 0;
  for (const ch of line) {
    if (!LETTER.test(ch) || LOOKALIKE.test(ch)) continue;
    if (LATIN.test(ch)) latin++;
    else other++;
  }
  return latin > 0 && latin >= other * 1.5;
}

/** Fold look-alike letters to Latin, for matching copies only. Never store or deliver the result. */
export function foldConfusables(text: string): string {
  if (typeof text !== "string" || !hasLookalike(text)) return text;
  return text
    .split("\n")
    .map((line) => {
      if (!hasLookalike(line)) return line;
      if (latinDominant(line)) return foldAll(line);
      // A mixed word: a look-alike plus at least one Latin letter that is not a look-alike itself.
      return line.replace(WORD, (w) => (LATIN.test(w.replace(LOOKALIKE_ALL, "")) ? foldAll(w) : w));
    })
    .join("\n");
}
