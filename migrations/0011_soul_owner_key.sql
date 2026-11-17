-- 0011_soul_owner_key.sql: a soul uploaded through the MCP server belongs to the API key that uploaded it.
--
-- An agent connected to /mcp can write the person's soul and send it with the upload_soul tool. No soul key is
-- ever shown through MCP (a key is never echoed), so the soul's owner is the API key the connection runs as:
-- that key can list its souls, send a new version, confirm a draft and delete the soul.
--
-- souls.owner_key_id: the api_keys.id of that key. NULL for every soul uploaded on the site or over REST, which
-- stay owned by their soul key only. The souls row is a tombstone after a delete, so the column stays with it.

ALTER TABLE souls ADD COLUMN owner_key_id TEXT REFERENCES api_keys(id);

CREATE INDEX souls_owner_key ON souls(owner_key_id) WHERE owner_key_id IS NOT NULL;
