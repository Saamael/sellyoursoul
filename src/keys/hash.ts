// HMAC-SHA-256 of a canonical key, with the KEY_PEPPER secret and a hash_version.
// The same helper hashes IPs for the daily quota (IP_SALT + UTC date).

export interface KeyHasher {
  /** Secret from KEY_PEPPER. Never logged. */
  pepper: string;
  /** Stored next to each hash as `hash_version`. */
  version: number;
}

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

/** Builds a hasher from the Worker env. The error text never holds the secret. */
export function hasherFromEnv(env: { KEY_PEPPER?: string; KEY_HASH_VERSION?: string }): KeyHasher {
  const pepper = env.KEY_PEPPER;
  if (!pepper || pepper.length < 16) throw new Error('KEY_PEPPER is missing or too short');
  const version = env.KEY_HASH_VERSION ? Number(env.KEY_HASH_VERSION) : 1;
  if (!Number.isInteger(version) || version < 1) throw new Error('KEY_HASH_VERSION must be a positive integer');
  return { pepper, version };
}

/** Hex HMAC of a canonical key (see `parseKey().canonical`). */
export function hashKey(hasher: KeyHasher, canonicalKey: string): Promise<string> {
  return hmacHex(hasher.pepper, `v${hasher.version}\n${canonicalKey}`);
}

/** Daily IP hash: HMAC(IP_SALT, ip + UTC date). Raw IPs are never stored. */
export function hashIp(ipSalt: string, ip: string, now: Date): Promise<string> {
  if (!ipSalt) throw new Error('IP_SALT is missing');
  return hmacHex(ipSalt, `${ip}|${now.toISOString().slice(0, 10)}`);
}
