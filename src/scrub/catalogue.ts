// Secret catalogue (design doc 03 section 3.3). Our own code, written from the public,
// MIT-licensed gitleaks rule set. Each rule has keyword pre-filters, so most rules skip
// a text without running their regex. No literal key-shaped strings live in this file:
// patterns only describe shapes.

import { shannon } from './normalise.ts';

export type SecretClass =
  | 'cloud_key'
  | 'api_key'
  | 'private_key'
  | 'jwt'
  | 'connection_string'
  | 'credential'
  | 'high_entropy';

export interface Rule {
  id: string;
  cls: SecretClass;
  /** Lower-case. The rule runs only when the text contains one of these. */
  keywords: string[];
  re: RegExp;
  /** Return false to drop a match (allowlist). */
  accept?: (match: RegExpMatchArray) => boolean;
}

const PLACEHOLDER_RE = /\[[^\]]*\]|<[^>\n]*>|\{\{.*\}\}|x{6,}|\*{4,}|•{4,}|EXAMPLE|REDACTED/i;

export function isPlaceholder(s: string): boolean {
  return PLACEHOLDER_RE.test(s);
}

const PLAIN_WORD_RE = /^[A-Za-z]+(?:[_.-][A-Za-z]+)*$/;
const ENV_NAME_RE = /^[A-Z][A-Z0-9_]{3,}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+Z?)?$/;

function notPlaceholder(m: RegExpMatchArray): boolean {
  return !isPlaceholder(m[0]);
}

export const RULES: Rule[] = [
  // cloud_key
  { id: 'aws_id', cls: 'cloud_key', keywords: ['akia', 'asia', 'agpa'], re: /\b(?:AKIA|ASIA|AGPA)[A-Z0-9]{16}\b/, accept: notPlaceholder },
  {
    id: 'aws_secret',
    cls: 'cloud_key',
    keywords: ['aws', 'secret'],
    re: /(?:aws|secret)[\w .-]{0,30}["']?\s*[:=]\s*["']?[A-Za-z0-9/+=]{40}(?![A-Za-z0-9/+=])/i,
    accept: notPlaceholder,
  },
  { id: 'gcp_key', cls: 'cloud_key', keywords: ['aiza'], re: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/ },
  { id: 'gcp_service_account', cls: 'cloud_key', keywords: ['"private_key"'], re: /"private_key"\s*:/ },
  { id: 'azure_storage', cls: 'cloud_key', keywords: ['accountkey='], re: /AccountKey=[A-Za-z0-9+/=]{20,}/i, accept: notPlaceholder },
  {
    id: 'cloudflare_token',
    cls: 'cloud_key',
    keywords: ['cloudflare', 'cf_', 'cf-'],
    re: /(?:cloudflare|\bcf)[\w .-]{0,20}(?:token|key)[\w .-]{0,10}["']?\s*[:=]\s*["']?[A-Za-z0-9_-]{37,40}(?![A-Za-z0-9_-])/i,
    accept: notPlaceholder,
  },

  // api_key
  { id: 'anthropic', cls: 'api_key', keywords: ['sk-ant-'], re: /\bsk-ant-[A-Za-z0-9_-]{20,}/i },
  { id: 'openai_proj', cls: 'api_key', keywords: ['sk-proj-'], re: /\bsk-proj-[A-Za-z0-9_-]{20,}/i },
  { id: 'openai', cls: 'api_key', keywords: ['sk-'], re: /\bsk-[A-Za-z0-9]{32,}(?![A-Za-z0-9])/, accept: notPlaceholder },
  { id: 'github', cls: 'api_key', keywords: ['ghp_', 'gho_', 'ghs_', 'ghu_', 'ghr_'], re: /\bgh[pousr]_[A-Za-z0-9]{30,}/ },
  { id: 'github_pat', cls: 'api_key', keywords: ['github_pat_'], re: /\bgithub_pat_[A-Za-z0-9_]{22,}/ },
  { id: 'gitlab', cls: 'api_key', keywords: ['glpat-'], re: /\bglpat-[A-Za-z0-9_-]{20,}/ },
  { id: 'slack', cls: 'api_key', keywords: ['xox'], re: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { id: 'stripe', cls: 'api_key', keywords: ['_live_'], re: /\b[sr]k_live_[A-Za-z0-9]{16,}/ },
  { id: 'sendgrid', cls: 'api_key', keywords: ['sg.'], re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/ },
  { id: 'npm', cls: 'api_key', keywords: ['npm_'], re: /\bnpm_[A-Za-z0-9]{30,}/ },
  { id: 'huggingface', cls: 'api_key', keywords: ['hf_'], re: /\bhf_[A-Za-z0-9]{30,}/ },
  { id: 'replicate', cls: 'api_key', keywords: ['r8_'], re: /\br8_[A-Za-z0-9]{30,}/ },

  // private_key
  {
    id: 'private_key_block',
    cls: 'private_key',
    keywords: ['private key'],
    re: /-----BEGIN (?:RSA |EC |OPENSSH |PGP |ENCRYPTED |DSA )?PRIVATE KEY/,
  },

  // jwt
  { id: 'jwt', cls: 'jwt', keywords: ['eyj'], re: /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/ },

  // connection_string
  {
    id: 'connection_string',
    cls: 'connection_string',
    keywords: ['://'],
    re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqps?|ftp|smtp|https?):\/\/[^\s:/@]+:[^\s@/]+@[^\s]+/i,
    accept: notPlaceholder,
  },

  // credential
  {
    id: 'credential',
    cls: 'credential',
    keywords: ['key', 'secret', 'token', 'passw', 'pwd', 'bearer', 'auth'],
    re: /(?:api[_-]?key|secret|token|passw(?:or)?d|pwd|bearer|auth)(["']?)\s*([:=]|\s)\s*["']?([^\s"'`,;)<>\]]{8,})/i,
    accept: (m) => credentialValueOk(m[2] ?? '', m[3] ?? ''),
  },
];

function credentialValueOk(sep: string, value: string): boolean {
  if (isPlaceholder(value)) return false;
  if (PLAIN_WORD_RE.test(value)) return false; // plain words, such as "authentication-service"
  if (ENV_NAME_RE.test(value)) return false; // a reference to a variable name
  if (/^(?:\$|%|\{\{|process\.env|env\.|os\.environ|import\.meta)/i.test(value)) return false;
  if (/[(]/.test(value)) return false; // a function call
  if (/^[*•x.]+$/i.test(value)) return false;
  if (/^(?:https?:)?\/\//i.test(value)) return false; // a URL with no credentials in it
  // Written as prose ("token budget is ..."): the value must look like a secret, not a word.
  if (sep !== ':' && sep !== '=') {
    return /\d/.test(value) && /[A-Za-z]/.test(value);
  }
  return true;
}

// Our own key formats: `ssk_` or `sak_`, 32 Crockford base32 characters and a 6 character checksum.
// Read after upper-casing and removing spaces and hyphens. 20 or more characters is enough to
// reject a truncated key.
export const OWN_KEY_RE = /(?:SSK|SAK)_[0-9A-HJKMNP-TV-Z]{20,}/;
export const OWN_KEY_RE_G = new RegExp(OWN_KEY_RE.source, 'g');

const TOKEN_RE = /[A-Za-z0-9+/=_.~-]{20,}/g;

// A relative file path, such as `design/round-2/mascot/GENERATION-LOG.md`: a "/" and a last segment that ends in a
// file extension. Base64 and base64url have no ".", so a key alone never ends this way. Such a path is split at "/"
// like a URL and every segment is still checked, so a key used as a folder name is still found.
const FILE_PATH_RE = /\/[^/]*\.[A-Za-z][A-Za-z0-9]{0,7}$/;

function classCount(s: string): number {
  let n = 0;
  if (/[a-z]/.test(s)) n++;
  if (/[A-Z]/.test(s)) n++;
  if (/\d/.test(s)) n++;
  if (/[+/=_.~-]/.test(s)) n++;
  return n;
}

export function isHighEntropy(seg: string): boolean {
  if (seg.length < 20) return false;
  if (isPlaceholder(seg)) return false;
  if (ISO_DATE_RE.test(seg)) return false;
  if (PLAIN_WORD_RE.test(seg)) return false;
  if (/^[0-9a-fA-F]{32,}$/.test(seg)) return shannon(seg) >= 3.0;
  return shannon(seg) >= 4.0 && classCount(seg) >= 3;
}

/** True when a run of characters on this line looks like a random secret. */
export function lineHasHighEntropy(copy: string): boolean {
  for (const m of copy.matchAll(TOKEN_RE)) {
    const start = m.index ?? 0;
    const token = m[0].replace(/^[.=~-]+|[.=~-]+$/g, '');
    if (token.length < 20) continue;
    // URL paths and relative file paths are split at "/"; elsewhere a "/" can belong to a base64 secret.
    let ws = start;
    while (ws > 0 && !/\s/.test(copy[ws - 1] ?? '')) ws--;
    let we = start + m[0].length;
    while (we < copy.length && !/\s/.test(copy[we] ?? '')) we++;
    const word = copy.slice(ws, we);
    const pathLike = /:\/\//.test(word) || /^[./~]/.test(word) || FILE_PATH_RE.test(token);
    const segs = (pathLike ? token.split('/') : [token]).flatMap((s) => s.replace(/=+$/, '').split('='));
    for (const seg of segs) if (isHighEntropy(seg)) return true;
    // A base64 key holds "/" itself, so a path split cuts it into pieces (and a key can start with "/"). Outside URLs,
    // the path without its file name is also read as one run, and caught when that run mixes upper case, lower case
    // and digits, as a random key does.
    if (pathLike && !/:\/\//.test(word)) {
      const run = FILE_PATH_RE.test(token) ? token.slice(0, token.lastIndexOf('/')) : token;
      if (/[a-z]/.test(run) && /[A-Z]/.test(run) && /\d/.test(run) && isHighEntropy(run)) return true;
    }
  }
  return false;
}
