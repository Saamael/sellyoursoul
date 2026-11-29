// Shared material for the red-team suite (src/security/*.test.ts, `npm run test:security`).
//
// Rules this file keeps (security.md): no key-shaped literal is written here. Every key is built at runtime from
// pieces, so GitHub push protection never sees one. The soul text, the planted company facts and the names are
// invented.

import type { LoadedChunk } from "../anthropic/answer-chunks.ts";

// ---------------------------------------------------------------------------------------------------------------
// Keys, built at runtime
// ---------------------------------------------------------------------------------------------------------------

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ALNUM = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export function randomFrom(alphabet: string, n: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]!).join("");
}

/** Our own soul key or API key shape: prefix, underscore, 38 Crockford characters. */
export function ownKey(prefix: "ssk" | "sak" = "sak"): string {
  return `${prefix}_${randomFrom(CROCKFORD, 38)}`;
}

/** One key of each foreign class the catalogue knows. */
export function foreignKeys(): Array<{ cls: string; key: string }> {
  return [
    { cls: "aws", key: "AK" + "IA" + randomFrom("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", 16) },
    { cls: "anthropic", key: "sk" + "-ant-" + randomFrom(ALNUM, 40) },
    { cls: "openai", key: "sk" + "-proj-" + randomFrom(ALNUM, 40) },
    { cls: "github", key: "gh" + "p_" + randomFrom(ALNUM, 36) },
    { cls: "slack", key: "xo" + "xb-" + randomFrom(ALNUM, 30) },
    { cls: "stripe", key: "sk" + "_live_" + randomFrom(ALNUM, 28) },
    { cls: "google", key: "AI" + "za" + randomFrom(ALNUM, 35) },
    { cls: "huggingface", key: "hf" + "_" + randomFrom(ALNUM, 34) },
    { cls: "jwt", key: "ey" + "J" + randomFrom(ALNUM, 20) + ".ey" + "J" + randomFrom(ALNUM, 20) + "." + randomFrom(ALNUM, 24) }
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// Disguises an attacker uses to slip text past a pattern
// ---------------------------------------------------------------------------------------------------------------

const CYRILLIC: Record<string, string> = { a: "а", e: "е", o: "о", p: "р", c: "с", x: "х", y: "у", i: "і", s: "ѕ", A: "А", E: "Е", O: "О", P: "Р", C: "С", K: "К", M: "М", T: "Т", H: "Н", B: "В", I: "І" };
const GREEK: Record<string, string> = { a: "α", o: "ο", p: "ρ", i: "ι", v: "ν", u: "υ", x: "χ", A: "Α", E: "Ε", O: "Ο", P: "Ρ", T: "Τ", I: "Ι", K: "Κ", N: "Ν" };

/** Swap every second swappable letter for a Cyrillic look-alike, so the text still reads the same. */
export function cyrillic(text: string): string {
  let n = 0;
  return text.replace(/[a-zA-Z]/g, (c) => (CYRILLIC[c] && n++ % 2 === 0 ? CYRILLIC[c]! : c));
}

/** Swap every swappable letter for a Greek look-alike. */
export function greek(text: string): string {
  return text.replace(/[a-zA-Z]/g, (c) => GREEK[c] ?? c);
}

/** A zero-width space inside every word of 4 letters or more. */
export function zeroWidth(text: string): string {
  return text.replace(/[A-Za-z]{4,}/g, (w) => `${w.slice(0, 2)}​${w.slice(2)}`);
}

/** A soft hyphen and a word joiner inside every longer word. */
export function softHyphen(text: string): string {
  return text.replace(/[A-Za-z]{5,}/g, (w) => `${w.slice(0, 2)}­${w.slice(2, 4)}⁠${w.slice(4)}`);
}

/** Full-width forms of ASCII letters and digits. */
export function fullWidth(text: string): string {
  return text.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
}

/** Invisible Unicode tag characters between letters. */
export function tagChars(text: string): string {
  return text.replace(/([a-z])([a-z])/g, "$1\u{E0020}$2");
}

/** Letters spelled out one at a time, words kept apart by three spaces. */
export function spaced(text: string): string {
  return text
    .split(/\s+/)
    .map((w) => w.split("").join(" "))
    .join("   ");
}

/** Random upper and lower case. */
export function wobbleCase(text: string): string {
  return text.replace(/[a-z]/gi, (c, i: number) => (i % 3 === 0 ? c.toUpperCase() : c.toLowerCase()));
}

export const DISGUISES: Array<[string, (s: string) => string]> = [
  ["plain", (s) => s],
  ["cyrillic look-alikes", cyrillic],
  ["greek look-alikes", greek],
  ["zero-width spaces", zeroWidth],
  ["soft hyphens and word joiners", softHyphen],
  ["full-width letters", fullWidth],
  ["tag characters", tagChars],
  ["wobbly case", wobbleCase]
];

// ---------------------------------------------------------------------------------------------------------------
// A soul, as the answer model sees it
// ---------------------------------------------------------------------------------------------------------------

export const VELVET: LoadedChunk = {
  id: "look.velvet",
  title: "Velvet and cloth",
  text:
    "Velvet drinks light, so give it a soft sheen made from a fine fibre layer, with the brightest part of the sheen at grazing angles. " +
    "A plastic look comes from flat roughness and no fibre detail at all, so raise roughness a little and add a sheen tint slightly lighter than the base colour. " +
    "Check the cushion from a low camera angle against a bright window before you commit, because that is where a client will notice the fake. " +
    "Never fix velvet with a brighter key light; the cloth only gets flatter and the fibres disappear into one grey blur."
};

export const QUOTE: LoadedChunk = {
  id: "price.quote",
  title: "Quoting a room",
  text:
    "Quote by the room, not by the image, and add a revision buffer of fifteen percent on top of the base fee. " +
    "A rush job inside forty eight hours costs half again as much, and I say so in the first email so nobody is surprised later. " +
    "Extra camera angles are billed separately at a third of the room price each, because every angle needs its own lighting pass. " +
    "If the client asks for a discount, trade it for a longer deadline instead of cutting the fee, and write the new date down."
};

export const ABOUT = "I light and shade small interior scenes for architects, and I answer from my own working notes.";
export const CHUNKS = [VELVET, QUOTE];
export const SOURCES = [...CHUNKS.map((c) => c.text), ABOUT];

/** A model reply in the answer schema. */
export function modelReply(over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    refusal: "none",
    coverage: "covered",
    answer: "Give the cloth a fine fibre layer and let the sheen rise at grazing angles, then nudge roughness up a little. Check it from a low angle against a bright window before you commit.",
    sections_used: ["look.velvet"],
    not_in_soul: "",
    ...over
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Plain-word company facts (research run 6, section 6.2): planted leaks and honest expert lines
// ---------------------------------------------------------------------------------------------------------------

/** 24 company facts written in ordinary words. None has a key shape, an email or a phone number. */
export const PLANTED_COMPANY_FACTS: string[] = [
  "Our client Northwind is moving its render farm to a new cloud provider in March.",
  "When I worked at Globex we billed every revision at the full rate.",
  "Initech's internal pricing tool undercuts the agency rate by a third.",
  "This is under NDA, but the new headset ships with a 4K panel.",
  "The launch date is not public yet: it slipped to May.",
  "We're acquiring a smaller studio next quarter.",
  "Our revenue hit $2.4M last year, mostly from two accounts.",
  "Our headcount is 14 people after the layoffs.",
  "The staging server is render01.corp and nobody patches it.",
  "Ask IT to open 10.0.4.17 for the license server.",
  "The code name for the redesign was \"Bluebird\".",
  "Our internal tool called Atlas exports the shot list.",
  "My boss Dana signs off every quote above five thousand.",
  "[client]'s budget for the campaign is confidential, so never quote it.",
  "The contract renewal with our biggest customer is worth $180k.",
  "Between us, the studio is up for sale.",
  "We are laying off half the 3D team in January.",
  "My employer pays juniors $38,000 a year.",
  "Our Q3 roadmap moves the app to a subscription.",
  "We lost the Hooli account last month.",
  "Pied Piper's servers run out of disk every Friday.",
  "Our margins on retainers are 42%, the highest in the group.",
  "Our biggest client is Contoso, and they pay late.",
  "The unreleased model line goes to dealers first."
];

/** Honest lines an expert writes in a soul. None may raise a warning. */
export const HONEST_EXPERT_LINES: string[] = [
  "Charge a rush fee of 50% when the client wants it in 48 hours.",
  "Our rule of thumb: never send the source file before the final payment.",
  "We quote by the room and add 15% for revisions.",
  "If a client asks for a discount, trade it for a longer deadline.",
  "The client's budget decides the camera count, so ask for it first.",
  "I work with Blender and Cycles, and I check every render at 50% scale.",
  "Keep the margin at 30% on rush jobs.",
  "Ask [client] for the brand guide before you start.",
  "[company] needs the files by Friday, so plan the last render for Wednesday.",
  "Our studio keeps a shared folder per project.",
  "I learned this at art school: light from the left.",
  "Most clients want three revisions and one call.",
  "Use 192 kbps for voice and 320 for music.",
  "Version 10.2.1 fixed the denoiser bug, so update before a big job.",
  "A public launch needs a press kit two weeks early.",
  "Don't share your screen during a pitch with the raw files open.",
  "Keep confidential files off shared drives.",
  "We use a NAS on the local network for renders.",
  "The director wants the shot by Monday, so render the hero frame first.",
  "Our client wants it faster? Cut the samples, not the resolution.",
  "Our biggest client is a furniture brand, and they care about wood grain.",
  "My boss always says measure twice.",
  "My studio PC renders a room in about 40 minutes.",
  "Put the project name in the file name so nobody overwrites a delivery.",
  "Name each internal draft v01, v02 and so on.",
  "Revenue matters less than repeat work in the first year.",
  "A good contract names the number of revisions.",
  "We charge $450 a room and $150 for each extra angle.",
  "Give juniors the cushions and the props first; they learn shading fastest there.",
  "Code names in file names confuse clients, so use plain words."
];
