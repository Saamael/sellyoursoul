// Key codec: prefix, 32 Crockford base32 characters (160 random bits), then a
// 6-character checksum (the low 30 bits of a CRC-32).
// Soul key: ssk_..., API key: sak_.... Design section 4 ("Keys").
//
// Nothing in this file logs, and no error carries any part of the input.

export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export type KeyPrefix = 'ssk' | 'sak';

export const KEY_BYTES = 20;
export const BODY_CHARS = 32;
export const CHECK_CHARS = 6;

/** The shared regex source. The scrubber, the logger and the guards all build from this. */
export const KEY_PATTERN = String.raw`\b(ssk|sak)_[0-9A-HJKMNP-TV-Z]{38}\b`;

/**
 * A fresh global, case-insensitive regex for finding keys in text that has been
 * upper-cased, or in text that has not. A new object each call, so `lastIndex`
 * is never shared between callers.
 */
export function keyRegex(): RegExp {
  return new RegExp(KEY_PATTERN, 'gi');
}

const STRICT = new RegExp(`^(ssk|sak)_([0-9A-HJKMNP-TV-Z]{${BODY_CHARS}})([0-9A-HJKMNP-TV-Z]{${CHECK_CHARS}})$`);

const DECODE = new Map<string, number>([...ALPHABET].map((c, i) => [c, i]));

export function encodeBase32(bytes: Uint8Array): string {
  let out = '';
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(acc >>> (bits - 5)) & 31];
      bits -= 5;
    }
    acc &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(acc << (5 - bits)) & 31];
  return out;
}

/** Decodes characters from ALPHABET only. Returns null on any other character. */
export function decodeBase32(text: string): Uint8Array | null {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of text) {
    const v = DECODE.get(ch);
    if (v === undefined) return null;
    acc = (acc << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((acc >>> (bits - 8)) & 255);
      bits -= 8;
    }
    acc &= (1 << bits) - 1;
  }
  return Uint8Array.from(out);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function checksum(prefix: string, body: string): string {
  const crc = crc32(new TextEncoder().encode(`${prefix}_${body}`)) & 0x3fffffff;
  let out = '';
  for (let shift = 25; shift >= 0; shift -= 5) out += ALPHABET[(crc >>> shift) & 31];
  return out;
}

/** Builds a key from exactly 20 bytes. */
export function formatKey(prefix: KeyPrefix, bytes: Uint8Array): string {
  if (bytes.length !== KEY_BYTES) throw new RangeError('key needs exactly 20 bytes');
  const body = encodeBase32(bytes);
  return `${prefix}_${body}${checksum(prefix, body)}`;
}

/** A new random key. Returned to the caller once; the caller must never log it. */
export function generateKey(prefix: KeyPrefix): string {
  return formatKey(prefix, crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
}

/** Upper-cases, strips spaces and hyphens, and lower-cases the prefix. */
export function normaliseKeyText(input: string): string {
  const t = input.replace(/[\s-]+/g, '').toUpperCase();
  return t.slice(0, 3).toLowerCase() + t.slice(3);
}

export type ParsedKey =
  | { ok: true; prefix: KeyPrefix; bytes: Uint8Array; canonical: string }
  | { ok: false; reason: 'format' | 'checksum' };

/** Format check, then checksum. Never touches storage. */
export function parseKey(input: string): ParsedKey {
  if (typeof input !== 'string' || input.length > 200) return { ok: false, reason: 'format' };
  const m = STRICT.exec(normaliseKeyText(input));
  if (!m) return { ok: false, reason: 'format' };
  const prefix = m[1] as KeyPrefix;
  const body = m[2]!;
  if (checksum(prefix, body) !== m[3]) return { ok: false, reason: 'checksum' };
  const bytes = decodeBase32(body);
  if (!bytes || bytes.length !== KEY_BYTES) return { ok: false, reason: 'format' };
  return { ok: true, prefix, bytes, canonical: `${prefix}_${body}${m[3]}` };
}

/** Public handle such as `key_` + 10 random base32 characters. Safe to log. */
export function newHandle(kind: 'soul' | 'key' | 'ans' | 'top'): string {
  return `${kind}_${encodeBase32(crypto.getRandomValues(new Uint8Array(7))).slice(0, 10)}`;
}
