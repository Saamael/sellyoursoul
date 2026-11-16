-- 0008_soul_gaps.sql: what a soul could not answer, as a short topic, for its owner (src/answer/gaps.ts).
--
-- The question itself is never stored. When a soul cannot answer, or answers only part, the model that read the
-- question writes its topic in a few words; the topic is scrubbed (no key, contact detail, link or long number) and
-- cut to 80 characters before it gets here. A row is not linked to the answer, the buyer's key or a network: only
-- to the soul. Rows are deleted after 90 days, and with the soul.

CREATE TABLE soul_gaps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  soul_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('not_covered', 'partial')),
  topic TEXT NOT NULL CHECK (length(topic) BETWEEN 3 AND 80),
  created_at INTEGER NOT NULL
);
CREATE INDEX soul_gaps_soul ON soul_gaps(soul_id, created_at);
