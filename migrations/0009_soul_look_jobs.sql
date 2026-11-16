-- 0009_soul_look_jobs.sql: a picture for every new public soul, made on the server (src/souls/look-jobs.ts).
--
-- One row per soul that needs a picture. The minute cron moves a row one step at a time:
--   queued -> generating (Leonardo is drawing) -> cutting (Leonardo is removing the background) -> done
-- A step that fails sends the row back to queued for a later try, and to failed after 3 tries.
-- What goes to Leonardo is `topic`: a few words taken from the soul's tags. Never the soul's text or its name.
-- No foreign key: a side record must never make a delete or a money batch fail.

CREATE TABLE soul_look_jobs (
  soul_id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('queued', 'generating', 'cutting', 'done', 'failed')),
  topic TEXT NOT NULL,
  gen_id TEXT,                       -- Leonardo generation id of the picture
  cut_id TEXT,                       -- Leonardo generation id of the background removal
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT,                        -- a short code, never a reply body
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  next_at INTEGER NOT NULL           -- the row is left alone until this time
);
CREATE INDEX soul_look_jobs_due ON soul_look_jobs(state, next_at);
