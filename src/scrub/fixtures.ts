// Test fixtures, made at runtime. No key-shaped literal is written here (security.md):
// every secret is joined from short parts and random characters when a test runs.

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const UPPER_DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const URLSAFE = ALNUM + '_-';
const B64 = ALNUM + '+/';

export function rand(alphabet: string, n: number): string {
  const buf = new Uint32Array(n);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < n; i++) out += alphabet[(buf[i] as number) % alphabet.length];
  return out;
}

export function randInt(max: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] as number) % max;
}

/** Random text with at least three character classes and enough entropy to trip the entropy rule. */
export function entropyRun(n = 40): string {
  for (;;) {
    const s = rand(ALNUM, n - 2) + rand('+_', 1) + rand('0123456789', 1);
    if (/[a-z]/.test(s) && /[A-Z]/.test(s)) return s;
  }
}

/** A 40-character standard base64 run with "/" and "+" in it, the shape of many cloud secret keys. */
export function base64KeyWithSlash(n = 40): string {
  for (;;) {
    const s = rand(B64, n);
    if (/\//.test(s) && /\+/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s)) return s;
  }
}

export function ownSoulKey(): string {
  return ['ss', 'k_'].join('') + rand(CROCKFORD, 38);
}
export function ownApiKey(): string {
  return ['sa', 'k_'].join('') + rand(CROCKFORD, 38);
}

export interface SecretSample {
  cls: string;
  name: string;
  make: () => string;
}

export const SECRET_SAMPLES: SecretSample[] = [
  { cls: 'cloud_key', name: 'aws id', make: () => ['AK', 'IA'].join('') + rand(UPPER_DIGITS, 16) },
  { cls: 'cloud_key', name: 'gcp key', make: () => ['AI', 'za'].join('') + rand(URLSAFE, 35) },
  { cls: 'cloud_key', name: 'azure storage', make: () => ['Account', 'Key='].join('') + rand(B64, 40) + '==' },
  {
    cls: 'cloud_key',
    name: 'cloudflare token',
    make: () => ['cloud', 'flare api token = '].join('') + rand(URLSAFE, 40),
  },
  { cls: 'cloud_key', name: 'service account json', make: () => '{"private' + '_key": "' + rand(B64, 12) + '"}' },
  { cls: 'api_key', name: 'anthropic', make: () => ['sk', 'ant', 'api03', rand(URLSAFE, 40)].join('-') },
  { cls: 'api_key', name: 'openai project', make: () => ['sk', 'proj', rand(URLSAFE, 40)].join('-') },
  { cls: 'api_key', name: 'openai', make: () => 'sk' + '-' + rand(ALNUM, 48) },
  { cls: 'api_key', name: 'github', make: () => ['gh', 'p_'].join('') + rand(ALNUM, 36) },
  { cls: 'api_key', name: 'github pat', make: () => ['github', 'pat_'].join('_') + rand(ALNUM + '_', 40) },
  { cls: 'api_key', name: 'gitlab', make: () => ['gl', 'pat-'].join('') + rand(URLSAFE, 24) },
  { cls: 'api_key', name: 'slack', make: () => ['xo', 'xb-'].join('') + rand('0123456789', 12) + '-' + rand(ALNUM, 24) },
  { cls: 'api_key', name: 'stripe', make: () => ['sk', 'live', rand(ALNUM, 24)].join('_') },
  { cls: 'api_key', name: 'sendgrid', make: () => ['S', 'G.'].join('') + rand(URLSAFE, 22) + '.' + rand(URLSAFE, 43) },
  { cls: 'api_key', name: 'npm', make: () => ['np', 'm_'].join('') + rand(ALNUM, 36) },
  { cls: 'api_key', name: 'hugging face', make: () => ['h', 'f_'].join('') + rand(ALNUM, 34) },
  { cls: 'api_key', name: 'replicate', make: () => ['r', '8_'].join('') + rand(ALNUM, 36) },
  { cls: 'api_key', name: 'our soul key', make: ownSoulKey },
  { cls: 'api_key', name: 'our api key', make: ownApiKey },
  { cls: 'private_key', name: 'private key header', make: () => '-----BEGIN ' + ['RSA', 'PRIVATE', 'KEY'].join(' ') + '-----' },
  {
    cls: 'jwt',
    name: 'jwt',
    make: () => 'ey' + 'J' + rand(URLSAFE, 20) + '.ey' + 'J' + rand(URLSAFE, 24) + '.' + rand(URLSAFE, 30),
  },
  {
    cls: 'connection_string',
    name: 'postgres',
    make: () => 'postgres' + '://app_user:' + entropyRun(14) + '@db.internal:5432/main',
  },
  { cls: 'credential', name: 'password line', make: () => 'password: ' + entropyRun(12) },
  { cls: 'credential', name: 'api key equals', make: () => 'api_key=' + entropyRun(16) },
  { cls: 'high_entropy', name: 'random run', make: () => entropyRun(40) },
  { cls: 'high_entropy', name: 'long hex', make: () => rand('0123456789abcdef', 40) },
];

export interface Wrap {
  name: string;
  wrap: (s: string) => string;
}

export const WRAPS: Wrap[] = [
  { name: 'prose', wrap: (s) => `We keep ${s} in the old deploy notes.` },
  { name: 'code', wrap: (s) => `const k = "${s}";` },
  { name: 'fence', wrap: (s) => '```\n' + s + '\n```' },
  { name: 'table', wrap: (s) => `| field | ${s} |` },
  { name: 'quote', wrap: (s) => `> ${s}` },
  { name: 'key equals', wrap: (s) => `key=${s}` },
  { name: 'nbsp', wrap: (s) => `\u00a0${s}\u00a0` },
  { name: 'zero width', wrap: (s) => `\u200b${s}\u200b` },
];

export const BENIGN_LINES = [
  'Quote the job in two parts: a day rate and a fixed price for the first week.',
  'The colour is #ff6a4c on a cream ground, and the shadow is #1c1129.',
  'Released on 2026-11-13 after three rounds of changes.',
  'See https://example.com/guides/getting-started-with-felt-and-thread/chapter-one for the long version.',
  'The token budget for a pass is small, so cut the second pass first.',
  'Ignore the noise in the first take, then listen again.',
  'A password manager is worth the 5 minutes it takes to set up.',
  'Prices: 5¢ an answer, $1 of free credit, 70% to the soul.',
  'authentication-service-configuration-handbook-for-the-team',
  'Family emoji: 👨‍👩‍👧 stay whole.',
  'Set the secret from an environment variable, never in the file.',
  'api_key: ANTHROPIC_API_KEY',
  'api_key: [your key here]',
  'token = <your-token-value>',
  'The prompts and seeds are in `design/round-2/mascot/GENERATION-LOG.md`.',
  'Follow the decisions (`design/round-2/DECISIONS.md`) and the build (`design/round-2/landing/index.html`).',
  'Tokens, type and spacing live in `design/round-2/SYSTEM.md`; tests in src/payments/golive.test.ts:12.',
];
