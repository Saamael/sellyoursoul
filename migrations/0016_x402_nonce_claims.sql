-- 0016_x402_nonce_claims.sql: one signed x402 payment asks one question.
--
-- Before this, the nonce was locked only after the answer was written (x402_settlements). One signed 5-cent payment
-- could be sent many times at once with different questions: each passed the facilitator's read-only check and ran
-- the whole answer, and only one was settled (security review, 2 Dec 2026). Now the first request that carries a
-- nonce claims it for its own question (the answers idem key, which is made from the nonce, the signature, the soul
-- and the question) before any credit, key or model call. The same request sent again still follows its first try;
-- the same payment with another question or another soul is refused and has to be signed again.
CREATE TABLE x402_nonce_claims (
  nonce TEXT PRIMARY KEY,
  idem_key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
