// Plain-word company facts: a warning, not a block.
//
// Research run 6 (reports/2026-11-18-kotsu-format.md, section 6.2) planted 24 company facts in a soul and found that
// 6 leaked into the "personal" export, every one written in ordinary words: no key shape, no email, nothing a secret
// scanner sees. No check without a model caught them. This file is that check, kept honest about what it is:
//   - it reads one line at a time and returns a class and a line number, never the text;
//   - it warns: the seller's agent shows the lines to the seller, who decides. Nothing is refused for a warning;
//   - it looks for the shapes those leaks take: a client or employer named next to a relationship word, words that
//     mark a fact as confidential, plans and deals said in the first person, company money and headcount, and
//     internal host names, addresses and code names.
// Placeholders the seller prompt asks for ([client], [company], [person] ...) never fire.

import { matchCopy, splitLines } from './normalise.ts';

export type CompanyFactClass =
  | 'named_relationship'
  | 'confidential_marker'
  | 'plans_and_deals'
  | 'company_numbers'
  | 'internal_systems';

export interface CompanyFactWarning {
  class: CompanyFactClass;
  line: number;
}

export const MAX_WARNINGS = 200;

// A capitalised name that is not a placeholder, a pronoun or an ordinary capitalised word.
const NOT_A_NAME = new Set([
  'I', 'A', 'An', 'The', 'This', 'That', 'These', 'Those', 'My', 'Our', 'Their', 'His', 'Her', 'It', 'We', 'You', 'They',
  'He', 'She', 'If', 'When', 'Then', 'And', 'But', 'Or', 'So', 'For', 'With', 'Who', 'What', 'Which', 'Once', 'Every',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February', 'March', 'April',
  'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Q1', 'Q2', 'Q3', 'Q4', 'OK', 'Ok',
  'Always', 'Never', 'Usually', 'Sometimes', 'Also', 'Still', 'Even', 'Just', 'Only', 'Most', 'Some', 'Many', 'Each',
  'Unverified', 'Verified', 'Demo', 'CHECK', 'AI', 'TV', 'UK', 'US', 'EU', 'USA', 'Europe', 'Germany', 'France', 'London',
  'Paris', 'Berlin', 'Mr', 'Mrs', 'Ms', 'Dr',
  // Tools and file types often written right after "studio" or "client" ("my studio PC", "the client PDF"). Company
  // names stay out of this list on purpose: "I worked at <company>" is the leak this file exists to find.
  'PC', 'Mac', 'GPU', 'CPU', 'PDF', 'PSD', 'RAW', 'JPEG', 'PNG', 'Blender', 'Photoshop', 'Figma', 'Excel'
]);

// The name itself must be capitalised, so these patterns are case-sensitive; the words before it may start a
// sentence, so their first letter is matched in either case.
const cap = (words: string[]) => `(?:${words.map((w) => `[${w[0]!.toUpperCase()}${w[0]}]${w.slice(1)}`).join('|')})`;
const NAME = String.raw`(?!\[)([A-Z][\w&.'’-]*[A-Za-z0-9])`;
const RELATION = `${cap(['client', 'customer', 'employer', 'company', 'agency', 'studio', 'firm', 'partner', 'vendor', 'supplier', 'publisher', 'boss', 'manager', 'cto', 'ceo', 'cfo', 'founder'])}s?`;

const NAMED: RegExp[] = [
  // "our client Acme", "my employer Globex", "the agency Initech", "my boss Dana"
  new RegExp(String.raw`\b${cap(['our', 'my', 'the', 'a', 'one'])}\s+(?:biggest\s+|main\s+|old\s+|former\s+|current\s+|new\s+|last\s+)?${RELATION}\s*(?:,\s*|\s+(?:called|named|is|was)\s+)?${NAME}`, 'g'),
  // "when I worked at Initech", "I work for Globex"
  new RegExp(String.raw`\b${cap(['worked', 'work', 'working', 'employed', 'freelanced', 'contracted'])}\s+(?:at|for)\s+${NAME}`, 'g'),
  // "Acme's render farm", "Globex's budget" (a possessive name with a company noun after it)
  new RegExp(String.raw`${NAME}['’]s\s+(?:internal|roadmap|budget|revenue|margins?|contract|deal|launch|plans?|pipeline|team|servers?|render\s+farm|infrastructure|database|codebase|repo|stack|clients?|customers?|pricing|rates?|layoffs?|merger|acquisition)\b`, 'g'),
  // "we lost the Hooli account", "our Contoso pitch"
  new RegExp(String.raw`\b${cap(['the', 'our', 'my'])}\s+${NAME}\s+(?:account|contract|deal|pitch|campaign|rebrand|retainer|tender|bid)\b`, 'g')
];

const CONFIDENTIAL_ALWAYS =
  /\b(?:under\s+(?:an?\s+)?nda|nda['’]?d|non-disclosure|internal[\s-]+only|not\s+(?:yet\s+)?public(?:ly\s+(?:known|announced))?|unreleased|unannounced|under\s+embargo|embargoed|trade\s+secrets?|off\s+the\s+record|do\s+not\s+share|don['’]t\s+share\s+(?:this|that|it)|between\s+(?:you\s+and\s+me|us)|need[\s-]+to[\s-]+know\s+basis)\b/i;
const CONFIDENTIAL_OWNED =
  /(?:\b(?:our|my|we|their|the\s+client['’]?s?)\b|\[(?:client|company)\]['’]?s?)[^.\n]{0,60}\b(?:confidential|proprietary|secret)\b|\b(?:confidential|proprietary|secret)\b[^.\n]{0,30}\b(?:of|from|at|for)\s+(?:our|my|the)\s+(?:client|employer|company|studio|agency)\b/i;

// "\b" cannot sit next to a bracket, so the placeholders are matched apart from the words.
const FIRST_PERSON = String.raw`(?:\b(?:our|we|we['’](?:re|ll|ve)|we\s+(?:are|will|have)|my\s+(?:company|studio|agency|team|firm|employer|client)|the\s+company)\b|\[(?:company|client)\])`;
const PLANS = new RegExp(
  String.raw`${FIRST_PERSON}[^.\n]{0,50}\b(?:roadmap|(?:next|this|coming)\s+(?:quarter|year)['’]?s?\s+(?:plans?|launch|release|budget)|launch(?:es|ing)?\s+(?:in|on|next)\s+(?:q[1-4]|january|february|march|april|may|june|july|august|september|october|november|december|\d)|acqui(?:re|res|red|ring|sition)|merg(?:er|ing)|layoffs?|laid\s+off|lay(?:ing)?\s+off|restructur(?:e|ing)|funding\s+round|series\s+[a-d]\b|ipo\b|going\s+public|contract\s+(?:renewal|value|is\s+worth)|renew(?:al|ing)\s+(?:the|our|their)\s+contract|price\s+increase\s+(?:next|in|on))`,
  'i'
);

const MONEY = String.raw`(?:[$€£¥]\s?\d|\d[\d,.]*\s?(?:%|(?:k|m|bn|million|billion|thousand|percent|people|staff|employees|engineers|heads)\b))`;
const COMPANY_NUMBERS = new RegExp(
  [
    // "our revenue hit $2.4M", "our margins on retainers are 42%"
    String.raw`${FIRST_PERSON}[^.\n]{0,40}\b(?:revenue|turnover|profits?|margins|ebitda|arr|mrr|burn(?:\s+rate)?|runway|valuation|headcount|salar(?:y|ies)|payroll|raised|funding)\b[^.\n]{0,40}${MONEY}`,
    // "revenue of $3M", "headcount is 14 people"
    String.raw`\b(?:revenue|turnover|profits?|ebitda|arr|mrr|valuation|headcount|payroll)\s+(?:of|is|was|at|hit|reached)\s+[^.\n]{0,10}${MONEY}`,
    // "the contract renewal is worth $180k"
    String.raw`\bcontract\s+(?:renewal|value)\b[^.\n]{0,40}${MONEY}`,
    // "my employer pays juniors $38,000"
    String.raw`\b(?:pays?|paid|paying)\s+(?:our\s+|its\s+|their\s+|the\s+)?(?:juniors?|seniors?|staff|employees|engineers|artists|designers|interns|developers)\b[^.\n]{0,20}${MONEY}`
  ].join('|'),
  'i'
);

const INTERNAL: RegExp[] = [
  // host names on internal zones
  /\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:internal|corp|intranet|lan|localdomain|int)\b/i,
  // private network addresses
  /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
  // a code name given as a name: "codename Bluebird", "the code name for the redesign was "Bluebird""
  /\b[Cc]ode\s*[Nn]ame\s+["“'‘]?(?!\[)[A-Z][\w-]+/,
  /\b(?:[Cc]ode\s*[Nn]ame|[Ii]nternal\s+[Nn]ame|[Pp]roject\s+[Nn]ame)(?:\s+(?:for|of)\s+[^.\n]{0,30}?)?\s*(?:was|is|:|=)\s*["“'‘]?(?!\[)[A-Z][\w-]+/,
  // an internal tool, system or wiki given a name
  /\binternal\s+(?:tool|system|dashboard|wiki|repo(?:sitory)?|api|platform|portal|tracker|service)\s+(?:called|named)\s+["“'‘]?(?!\[)[A-Z][\w-]+/
];

function namedHits(copy: string): boolean {
  for (const re of NAMED) {
    for (const m of copy.matchAll(re)) {
      const name = (m[1] ?? '').replace(/[.'’-]+$/, '');
      if (name.length >= 2 && !NOT_A_NAME.has(name)) return true;
    }
  }
  return false;
}

/** Classes of plain-word company facts on one line (the match copy), in a fixed order. */
export function companyFactClasses(copy: string): CompanyFactClass[] {
  const out: CompanyFactClass[] = [];
  if (namedHits(copy)) out.push('named_relationship');
  if (CONFIDENTIAL_ALWAYS.test(copy) || CONFIDENTIAL_OWNED.test(copy)) out.push('confidential_marker');
  if (PLANS.test(copy)) out.push('plans_and_deals');
  if (COMPANY_NUMBERS.test(copy)) out.push('company_numbers');
  if (INTERNAL.some((re) => re.test(copy))) out.push('internal_systems');
  return out;
}

/** Every warning in a soul, by class and line. Never the text. */
export function companyFactWarnings(text: string): CompanyFactWarning[] {
  const out: CompanyFactWarning[] = [];
  const lines = splitLines(typeof text === 'string' ? text : '');
  for (let i = 0; i < lines.length && out.length < MAX_WARNINGS; i++) {
    for (const cls of companyFactClasses(matchCopy(lines[i] ?? ''))) {
      if (out.length < MAX_WARNINGS) out.push({ class: cls, line: i + 1 });
    }
  }
  return out;
}

/** One plain sentence for a person, from the warnings. Counts and line numbers only. */
export function companyFactSummary(warnings: CompanyFactWarning[]): string {
  if (warnings.length === 0) return 'No plain-word company facts found.';
  const lines = [...new Set(warnings.map((w) => w.line))].sort((a, b) => a - b);
  const shown = lines.slice(0, 12).join(', ');
  const more = lines.length > 12 ? ` and ${lines.length - 12} more` : '';
  return `Check ${lines.length === 1 ? 'line' : 'lines'} ${shown}${more}: they may hold a fact about a client or employer in plain words. Replace it with a placeholder such as [client] or [company], or remove it, if it is not yours to sell.`;
}
