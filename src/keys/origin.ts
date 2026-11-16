// Where a key, a soul or a question came from, as scrambled values only. Used to limit free keys and to spot
// farming (many keys from one place asking one soul). The raw network address and the raw device mark are never
// stored: only HMAC(IP_SALT, ...) of them. There is no time window in the hash, so two rows from one place match
// for as long as both exist; every table that holds one deletes its rows after ORIGIN_KEEP_DAYS.

import { hashScoped, networkOf } from './hash.ts';

/** Rows that hold an origin hash are deleted after this many days. */
export const ORIGIN_KEEP_DAYS = 90;

/** The scrambled network of an address (an IPv4 address, or the /64 of an IPv6 one). */
export async function originNet(ipSalt: string, ip: string): Promise<string> {
  return hashScoped(ipSalt, `origin-net|${networkOf(ip)}`);
}

/** The scrambled form of a device mark the page sent. */
export async function originMark(ipSalt: string, mark: string): Promise<string> {
  return hashScoped(ipSalt, `origin-mark|${mark}`);
}
