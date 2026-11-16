// What Cloudflare says about the network a request came from (request.cf), and whether that network is a hosting,
// cloud or VPN network. Free browser keys are not given out on those networks: a person at home or on a phone is
// not on one, and a script that takes key after key usually is. Agents are not checked here (they run on servers).
//
// request.cf is missing locally and in most tests: every field is then null, and a missing network is not hosting.

/**
 * Hosting, cloud and VPN networks by AS number. Each was looked up on ipinfo.io (and bgp.he.net or PeeringDB where
 * the first look was unclear) on 2026-11-16. AS8100 was dropped: it now belongs to an Australian home ISP.
 * Apple Private Relay's partners Akamai (36183), Fastly (54113) and Cloudflare (13335, also WARP) are left out on
 * purpose: refusing them would refuse ordinary Safari users. The device mark and the daily ceiling cover that gap.
 */
export const HOSTING_ASNS: ReadonlySet<number> = new Set([
  16509, 14618, // Amazon
  15169, 396982, // Google
  8075, // Microsoft
  14061, // DigitalOcean
  16276, // OVH
  24940, 213230, // Hetzner
  63949, // Akamai Connected Cloud (Linode)
  20473, // Vultr (The Constant Company)
  9009, // M247
  60068, 212238, // Datacamp / CDN77
  60781, 28753, 30633, // Leaseweb
  51167, // Contabo
  12876, // Scaleway
  31898, // Oracle
  45102, 37963, // Alibaba
  132203, 45090, // Tencent
  36352, // ColoCrossing, now named HostPapa
  46606, // Unified Layer
  53667, // FranTech (BuyVM)
  62240, // Clouvider
  136787, 147049, // PacketHub
  29802, // Hivelocity
  55286, // ServerMania (B2 Net Solutions)
  46562, // Performive
  49981, // WorldStream
]);

/**
 * Words in an AS organisation name that mark a hosting or VPN network. Whole words, except "vpn" anywhere
 * ("NordVPN") and "hosting" at a word's end ("Webhosting").
 */
const HOSTING_ORG_RE = /\b(?:vps|data\s?-?cent(?:er|re)s?|colocation|proxy|dedicated\s+servers?)\b|hosting\b|vpn/i;

/** True for a hosting, cloud, datacenter or VPN network. Unknown (null) is not hosting. */
export function isHostingNetwork(asn: number | null, org: string | null): boolean {
  if (asn !== null && HOSTING_ASNS.has(asn)) return true;
  return org !== null && HOSTING_ORG_RE.test(org);
}

export interface RequestNetwork {
  asn: number | null;
  org: string | null;
  /** Two-letter country code, upper case, or null. */
  country: string | null;
  /** Cloudflare's own "this country is in the EU" flag. */
  isEU: boolean;
}

/** The fields of request.cf this site reads, each checked; anything missing or odd is null (false for isEU). */
export function cfOf(request: Request): RequestNetwork {
  const cf = (request as { cf?: unknown }).cf;
  const o = cf && typeof cf === 'object' ? (cf as Record<string, unknown>) : {};
  const asnRaw = typeof o.asn === 'string' ? Number(o.asn) : o.asn;
  const asn = typeof asnRaw === 'number' && Number.isInteger(asnRaw) && asnRaw > 0 && asnRaw < 2 ** 32 ? asnRaw : null;
  const org = typeof o.asOrganization === 'string' && o.asOrganization !== '' ? o.asOrganization.slice(0, 200) : null;
  const country = typeof o.country === 'string' && /^[A-Za-z0-9]{2}$/.test(o.country) ? o.country.toUpperCase() : null;
  return { asn, org, country, isEU: o.isEUCountry === '1' || o.isEUCountry === true };
}

/** Countries outside the EU where the same consent rule for reading a device applies (EEA and UK, Switzerland). */
const CONSENT_COUNTRIES: ReadonlySet<string> = new Set(['GB', 'CH', 'NO', 'IS', 'LI']);

/** In the EU, the EEA, the UK or Switzerland, where reading a device for a mark needs consent. */
function inConsentCountry(net: RequestNetwork): boolean {
  return net.isEU || (net.country !== null && CONSENT_COUNTRIES.has(net.country));
}

/**
 * How this visitor's page treats the device mark, and whether the server takes one from them:
 *   read  the page computes a mark without asking (GET /api/site `device_mark`), and the server uses it;
 *   ask   the page asks first (`device_mark_ask`); the server makes a free key only for a mark sent with device_consent;
 *   off   no mark: one that is sent anyway is dropped unread.
 * DEVICE_MARK: "off"; "all" (read everywhere); "ask_eu" (read, but ask in the consent countries); or "non_eu"
 * (the default, and what any other value reads as: read, but off in the consent countries).
 */
export function deviceMarkRule(env: { DEVICE_MARK?: string }, net: RequestNetwork): 'read' | 'ask' | 'off' {
  const mode = (env.DEVICE_MARK ?? '').trim().toLowerCase();
  if (mode === 'off') return 'off';
  if (mode === 'all') return 'read';
  if (mode === 'ask_eu') return inConsentCountry(net) ? 'ask' : 'read';
  return inConsentCountry(net) ? 'off' : 'read';
}

/** True when the page computes a mark without asking (the rule is "read"). */
export function deviceMarkWanted(env: { DEVICE_MARK?: string }, net: RequestNetwork): boolean {
  return deviceMarkRule(env, net) === 'read';
}

/** CANDLE_HOSTING_BLOCK: "off" switches the hosting refusal off; anything else leaves it on. */
export function hostingBlockOn(env: { CANDLE_HOSTING_BLOCK?: string }): boolean {
  return (env.CANDLE_HOSTING_BLOCK ?? '').trim().toLowerCase() !== 'off';
}
