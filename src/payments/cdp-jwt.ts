// Bearer JWTs for Coinbase Developer Platform APIs (the x402 facilitator), built with WebCrypto so the Worker needs no
// SDK. Same claims as @coinbase/cdp-sdk `generateJwt`: sub = key id, iss = "cdp", nbf = iat = now, exp = now + 120,
// uris = ["<METHOD> <host><path>"], header { alg, kid, typ: "JWT", nonce: 16 random bytes as hex }.
//
// Key formats CDP hands out:
//   - Ed25519 (the default for new keys): base64 of 64 bytes, seed then public key. Signs with EdDSA.
//   - ECDSA P-256 as PKCS#8 PEM ("BEGIN PRIVATE KEY"). Signs with ES256.
// A SEC1 PEM ("BEGIN EC PRIVATE KEY") is refused with a clear reason: make an Ed25519 key in the CDP portal instead.

const enc = new TextEncoder();

function b64urlBytes(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const b64urlJson = (v: unknown) => b64urlBytes(enc.encode(JSON.stringify(v)));

function fromB64(text: string): Uint8Array | null {
  try {
    const bin = atob(text.replace(/\s+/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export class CdpKeyError extends Error {
  readonly reason: 'sec1_pem' | 'bad_key';
  constructor(reason: 'sec1_pem' | 'bad_key') {
    super(reason === 'sec1_pem' ? 'CDP key is a SEC1 EC key. Create an Ed25519 API key in the CDP portal.' : 'CDP key secret is not an Ed25519 or PKCS#8 EC key.');
    this.name = 'CdpKeyError';
    this.reason = reason;
  }
}

type Signer = { alg: 'EdDSA' | 'ES256'; key: CryptoKey };

export async function importCdpSecret(secret: string): Promise<Signer> {
  const s = secret.replace(/\\n/g, '\n').trim();
  if (s.includes('BEGIN EC PRIVATE KEY')) throw new CdpKeyError('sec1_pem');
  if (s.includes('BEGIN PRIVATE KEY')) {
    const der = fromB64(s.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, ''));
    if (!der) throw new CdpKeyError('bad_key');
    try {
      const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      return { alg: 'ES256', key };
    } catch {
      throw new CdpKeyError('bad_key');
    }
  }
  const raw = fromB64(s);
  if (!raw || raw.length !== 64) throw new CdpKeyError('bad_key');
  const jwk = { kty: 'OKP', crv: 'Ed25519', d: b64urlBytes(raw.subarray(0, 32)), x: b64urlBytes(raw.subarray(32)) };
  try {
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'Ed25519' }, false, ['sign']);
    return { alg: 'EdDSA', key };
  } catch {
    throw new CdpKeyError('bad_key');
  }
}

export interface CdpJwtArgs {
  keyId: string;
  secret: string;
  method: string;
  /** Host only, e.g. api.cdp.coinbase.com */
  host: string;
  path: string;
  nowSec?: number;
  expiresIn?: number;
}

export async function cdpJwt(a: CdpJwtArgs): Promise<string> {
  const signer = await importCdpSecret(a.secret);
  const now = a.nowSec ?? Math.floor(Date.now() / 1000);
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = [...nonceBytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const header = { alg: signer.alg, kid: a.keyId, typ: 'JWT', nonce };
  const claims = { sub: a.keyId, iss: 'cdp', uris: [`${a.method.toUpperCase()} ${a.host}${a.path}`], iat: now, nbf: now, exp: now + (a.expiresIn ?? 120) };
  const input = `${b64urlJson(header)}.${b64urlJson(claims)}`;
  const algo = signer.alg === 'EdDSA' ? { name: 'Ed25519' } : { name: 'ECDSA', hash: 'SHA-256' };
  // WebCrypto ECDSA returns the raw r||s form that JWS ES256 wants.
  const sig = new Uint8Array(await crypto.subtle.sign(algo, signer.key, enc.encode(input)));
  return `${input}.${b64urlBytes(sig)}`;
}
