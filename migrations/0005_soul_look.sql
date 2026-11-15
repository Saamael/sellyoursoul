-- 0005_soul_look.sql: a soul can have its own picture (its "look"), shown where the house ghost would be.
-- look_rev is NULL when the soul has none. The image lives in R2 at looks/<soul_id>/<look_rev>.<look_type>.
-- Apply this before deploying code that reads the columns: GET /api/souls selects look_rev.

ALTER TABLE souls ADD COLUMN look_rev INTEGER;
ALTER TABLE souls ADD COLUMN look_type TEXT CHECK (look_type IS NULL OR look_type IN ('png', 'webp', 'jpeg'));
