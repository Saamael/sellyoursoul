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

/**
 * Hex HMAC(IP_SALT, scope) for a quota bucket name that must not show what it counts (a network, a computer's
 * name). The caller puts a purpose and a time window into `scope`, so one value never matches across uses.
 */
export function hashScoped(ipSalt: string, scope: string): Promise<string> {
  if (!ipSalt) throw new Error('IP_SALT is missing');
  return hmacHex(ipSalt, scope);
}

/** Hex HMAC of a canonical key (see `parseKey().canonical`). */
export function hashKey(hasher: KeyHasher, canonicalKey: string): Promise<string> {
  return hmacHex(hasher.pepper, `v${hasher.version}\n${canonicalKey}`);
}

/**
 * The network an address belongs to, for limits and quotas.
 * An IPv4 address stands for itself. An IPv6 address stands for its /64: one home or one server is handed a
 * whole /64 (18 quintillion addresses), so a limit per full address is no limit at all. An IPv4 address written
 * as IPv6 (`::ffff:203.0.113.9`) counts as that IPv4 address. Anything else (`local`, a malformed value) is
 * returned unchanged.
 */
export function networkOf(ip: string): string {
  const raw = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  if (!raw.includes(':')) return raw;
  const mapped = /^(?:0{0,4}:){0,5}:?ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(raw);
  if (mapped) return mapped[1]!;
  const halves = raw.split('::');
  if (halves.length > 2) return raw;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return raw;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return raw;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/** Daily network hash: HMAC(IP_SALT, network + UTC date), see `networkOf`. Raw IPs are never stored. */
export function hashIp(ipSalt: string, ip: string, now: Date): Promise<string> {
  if (!ipSalt) throw new Error('IP_SALT is missing');
  return hmacHex(ipSalt, `${networkOf(ip)}|${now.toISOString().slice(0, 10)}`);
}
