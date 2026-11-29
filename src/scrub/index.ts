export { scan, findSecrets, containsSecret, linesOf, MAX_FINDINGS, INVISIBLE_PER_LINE } from './scan.ts';
export type { Finding, FindingCode, ScanResult, Verdict, HiddenClass } from './scan.ts';
export type { SecretClass } from './catalogue.ts';
export type { InjectionClass } from './injection.ts';
export { scanCopy, matchCopy, splitLines } from './normalise.ts';
export { foldConfusables, hasLookalike } from './confusables.ts';
export { replaceContact, totalContact, luhnOk, ibanOk } from './contact.ts';
export type { ContactCounts, ContactResult } from './contact.ts';
