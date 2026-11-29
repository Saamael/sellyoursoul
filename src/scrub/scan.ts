// scan(text): verdict, classes and line numbers only. Never returns, stores or logs matched text.
// Order: secrets, then injection rules, then hidden text. The first class that fires gives the verdict.

import {
  OWN_KEY_RE,
  RULES,
  lineHasHighEntropy,
  type SecretClass,
} from './catalogue.ts';
import { injectionClasses, type InjectionClass } from './injection.ts';
import { compact, countInvisible, matchCopy, splitLines, SNEAKY_RE } from './normalise.ts';

export type FindingCode = 'secret_found' | 'injection_found' | 'hidden_text';
export type HiddenClass = 'invisible_chars' | 'bidi_or_tag_chars' | 'html_comment';

export interface Finding {
  code: FindingCode;
  class: SecretClass | InjectionClass | HiddenClass;
  line: number;
}

export type Verdict = 'clean' | FindingCode;

export interface ScanResult {
  verdict: Verdict;
  findings: Finding[];
}

export const MAX_FINDINGS = 200;
/** This many invisible characters on one line count as hidden text. Emoji joiners stay under it. */
export const INVISIBLE_PER_LINE = 3;

function pushOnce(out: Finding[], seen: Set<string>, f: Finding): void {
  const k = `${f.code}:${f.class}:${f.line}`;
  if (seen.has(k) || out.length >= MAX_FINDINGS) return;
  seen.add(k);
  out.push(f);
}

function secretFindings(lines: string[], copies: string[], out: Finding[], seen: Set<string>): void {
  const lowerAll = copies.join('\n').toLowerCase();
  const rules = RULES.filter((r) => r.keywords.some((k) => lowerAll.includes(k)));
  for (let i = 0; i < copies.length; i++) {
    const copy = copies[i] ?? '';
    if (copy.length < 8) continue;
    const line = i + 1;
    const lower = copy.toLowerCase();
    for (const r of rules) {
      if (!r.keywords.some((k) => lower.includes(k))) continue;
      for (const m of copy.matchAll(new RegExp(r.re.source, r.re.flags.includes('g') ? r.re.flags : r.re.flags + 'g'))) {
        if (!r.accept || r.accept(m)) {
          pushOnce(out, seen, { code: 'secret_found', class: r.cls, line });
          break;
        }
      }
    }
    if (OWN_KEY_RE.test(compact(copy))) pushOnce(out, seen, { code: 'secret_found', class: 'api_key', line });
    if (lineHasHighEntropy(copy)) pushOnce(out, seen, { code: 'secret_found', class: 'high_entropy', line });
  }
  void lines;
}

/** Secrets only. Used by the logger and by the question check. */
export function findSecrets(text: string): Finding[] {
  const lines = splitLines(text);
  const copies = lines.map(matchCopy);
  const out: Finding[] = [];
  secretFindings(lines, copies, out, new Set());
  return out;
}

export function containsSecret(text: string): boolean {
  return findSecrets(text).length > 0;
}

export function scan(text: string): ScanResult {
  const lines = splitLines(text);
  const copies = lines.map(matchCopy);
  const findings: Finding[] = [];
  const seen = new Set<string>();

  secretFindings(lines, copies, findings, seen);

  for (let i = 0; i < copies.length; i++) {
    for (const cls of injectionClasses(copies[i] ?? '')) {
      pushOnce(findings, seen, { code: 'injection_found', class: cls, line: i + 1 });
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? '';
    const line = i + 1;
    if (SNEAKY_RE.test(raw)) pushOnce(findings, seen, { code: 'hidden_text', class: 'bidi_or_tag_chars', line });
    else if (countInvisible(raw) >= INVISIBLE_PER_LINE) {
      pushOnce(findings, seen, { code: 'hidden_text', class: 'invisible_chars', line });
    }
    if ((copies[i] ?? '').includes('<!--')) pushOnce(findings, seen, { code: 'hidden_text', class: 'html_comment', line });
  }

  const order: FindingCode[] = ['secret_found', 'injection_found', 'hidden_text'];
  const verdict: Verdict = order.find((c) => findings.some((f) => f.code === c)) ?? 'clean';
  return { verdict, findings };
}

/** Line numbers of the findings with one code, sorted and unique. */
export function linesOf(result: ScanResult, code: FindingCode): number[] {
  return [...new Set(result.findings.filter((f) => f.code === code).map((f) => f.line))].sort((a, b) => a - b);
}
