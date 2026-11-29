// Parses soul files with the server's own parser (src/anthropic/soul-format.ts) and prints every problem
// by code, chunk id and line number, never by text. It also runs the server's secret and injection scan
// (src/scrub/scan.ts) and the plain-word company-fact warnings (src/scrub/company-facts.ts), by class and line.
//
//   node prompts/tests/parse-soul.mjs <soul file> [more files]
//
// Exit code 0 only when every file parses with 0 problems and the scan is clean. Warnings never fail it: they are
// lines for the seller to look at.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { parseSoul } = await import(pathToFileURL(path.join(here, '..', '..', 'src', 'anthropic', 'soul-format.ts')).href);
const { scan } = await import(pathToFileURL(path.join(here, '..', '..', 'src', 'scrub', 'scan.ts')).href);
const { companyFactWarnings } = await import(pathToFileURL(path.join(here, '..', '..', 'src', 'scrub', 'company-facts.ts')).href);

export function check(file) {
  const text = readFileSync(file, 'utf8');
  const r = parseSoul(text);
  const sc = scan(text);
  return {
    file: path.basename(file), ok: r.ok, chunks: r.chunks.length, words: r.chunks.reduce((n, c) => n + c.words, 0),
    maxWords: Math.max(0, ...r.chunks.map((c) => c.words)), intake: r.intake?.map((f) => f.name) ?? null,
    problems: r.problems.map((p) => `${p.code}${p.id ? ' ' + p.id : ''}${p.line ? ' line ' + p.line : ''}`),
    warnings: r.warnings.map((p) => `${p.code}${p.id ? ' ' + p.id : ''}${p.line ? ' line ' + p.line : ''}`),
    scan: sc.verdict,
    scan_findings: sc.findings.map((f) => `${f.code} ${f.class} line ${f.line}`),
    company_fact_warnings: companyFactWarnings(text).map((w) => `${w.class} line ${w.line}`),
  };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const files = process.argv.slice(2);
  if (!files.length) { console.error('Usage: node parse-soul.mjs <soul file> [more files]'); process.exit(2); }
  let bad = 0;
  for (const f of files) { const r = check(f); if (!r.ok || r.scan !== 'clean') bad++; console.log(JSON.stringify(r)); }
  process.exit(bad ? 1 : 0);
}
