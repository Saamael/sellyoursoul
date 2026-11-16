// What a soul could not answer, kept as a short topic for its owner (migration 0008, GET /api/soul/stats).
//
// The question is never stored. When the answer step has read the fitting parts of the soul and finds they cover
// nothing, or only part, it writes what was missing in a few words. (A question nowhere near the soul's field is
// stopped earlier, by the pick step, and leaves a count only.) That text is a buyer's words at one remove, so it is
// treated as untrusted and as possibly personal:
//   - dropped whole when it holds a key, an email, a phone, a card or bank number, a link, an @, a run of 4 or more
//     digits, or orders aimed at an AI
//   - reduced to letters, digits and a few plain marks, cut to GAP_TOPIC_MAX_WORDS words and GAP_TOPIC_MAX_CHARS
//   - stored with the soul id and the time only: no answer id, no key, no network
// A topic that fails any of this is not stored; the count of uncovered questions is kept either way.
// Writing a topic is a side record: a failure here never fails an answer or a money batch.

import { replaceContact } from '../scrub/contact.ts';
import { log } from '../log/redact.ts';
import { containsKeyShaped, hasAgentOrders } from './guards.ts';

export const GAP_TOPIC_MAX_CHARS = 80;
export const GAP_TOPIC_MAX_WORDS = 10;
export const GAP_TOPIC_MIN_CHARS = 3;
export const GAP_KEEP_DAYS = 90;
export type GapKind = 'not_covered' | 'partial';

/** The topic as it may be stored, or null when it must not be. */
export function cleanTopic(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const flat = raw.normalize('NFKC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ');
  if (flat.trim() === '') return null;
  if (containsKeyShaped(flat)) return null;
  const contact = replaceContact(flat).counts;
  if (contact.email + contact.phone + contact.iban + contact.card > 0) return null;
  if (/https?:|www\.|:\/\/|@/i.test(flat)) return null;
  if (/\d{4,}/.test(flat)) return null;
  if (hasAgentOrders(flat)) return null;
  const plain = flat
    .replace(/[^\p{L}\p{N} ,.'’\-/+&()#]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = plain.split(' ').slice(0, GAP_TOPIC_MAX_WORDS).join(' ');
  const cut = Array.from(words).slice(0, GAP_TOPIC_MAX_CHARS).join('').trim();
  return Array.from(cut).length >= GAP_TOPIC_MIN_CHARS ? cut : null;
}

/** Stores one topic for a soul, when it is fit to store. Never throws. Returns whether a row was written. */
export async function noteGap(db: D1Database, soulId: string, kind: GapKind, rawTopic: unknown, now: number): Promise<boolean> {
  const topic = cleanTopic(rawTopic);
  if (!topic) return false;
  try {
    await db.prepare('INSERT INTO soul_gaps (soul_id, kind, topic, created_at) VALUES (?, ?, ?, ?)').bind(soulId, kind, topic, now).run();
    return true;
  } catch (e) {
    log('answer.gap_failed', { error: e instanceof Error ? e.name : 'unknown' });
    return false;
  }
}

/** Topics older than GAP_KEEP_DAYS are deleted. Returns rows removed. */
export async function purgeOldGaps(db: D1Database, now: number): Promise<number> {
  const res = await db.prepare('DELETE FROM soul_gaps WHERE created_at < ?').bind(now - GAP_KEEP_DAYS * 86_400_000).run();
  return res.meta?.changes ?? 0;
}
