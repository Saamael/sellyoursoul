// The provided sample soul (MERGE-NOTES Q6): an upload whose normalised text hashes to SAMPLE_SOUL_HASH stays a
// private test soul (souls.is_test = 1, so publish keeps public = 0). The hash is of
// design/round-2/landing/assets/samples/test-soul.md. src/souls/sample.test.ts fails if the file changes without
// this constant; update it with `node -e` from the test's failure message (it prints the new value).

/** Line endings as LF, invisible characters removed, NFC, trailing whitespace trimmed per line and at the end. */
export function normaliseForHash(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00AD\u180E\u200B-\u200D\u2060\uFEFF]/g, "")
    .normalize("NFC")
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, ""))
    .join("\n")
    .trim();
}

export async function soulTextHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normaliseForHash(text)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const SAMPLE_SOUL_HASH = "bce39891b44d55faf81ef47ce828d46b6b371857ed5f51bda174be1af9a3bb68";

export async function isSampleSoul(text: string): Promise<boolean> {
  return (await soulTextHash(text)) === SAMPLE_SOUL_HASH;
}
