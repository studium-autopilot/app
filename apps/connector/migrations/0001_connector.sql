-- The connector's store (docs/connector.md › Store). Nothing here is readable alone: `snapshot` is sealed with the link's key K,
-- K appears only wrapped under live secrets (`grants.tokens`, `pending.wrapped`), and every secret is a hash. Blobs are base64
-- text: D1 returns BLOB columns as arrays of numbers, which costs CPU to read back.

-- A student's device link. credential_hash: SHA-256 of "<id>.<upload secret>". paired_at: the last pairing code; code_day and
-- codes_today count codes per Berlin day (null before the first), upload_day and uploads_today uploads.
CREATE TABLE links (
  id TEXT PRIMARY KEY,
  credential_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  paired_at INTEGER NOT NULL,
  code_day TEXT,
  codes_today INTEGER NOT NULL DEFAULT 0,
  seen_at INTEGER NOT NULL,
  snapshot TEXT,
  uploaded_at INTEGER,
  checked_at INTEGER,
  upload_day TEXT,
  uploads_today INTEGER NOT NULL DEFAULT 0,
  last_upload_at INTEGER
) STRICT;

-- One row: how many links and registered clients exist, how many links were made on link_day and how many clients registered
-- on registration_day (UTC, days since 1970). The store's statements keep them and the janitor recounts links and clients, so
-- each cap costs one row read, not a count over a table. A day only moves forward: a request stamped before midnight that
-- commits after one stamped after it doesn't set the count back.
CREATE TABLE totals (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  links INTEGER NOT NULL,
  link_day INTEGER NOT NULL DEFAULT 0,
  links_today INTEGER NOT NULL DEFAULT 0,
  clients INTEGER NOT NULL DEFAULT 0,
  registration_day INTEGER NOT NULL DEFAULT 0,
  registrations INTEGER NOT NULL DEFAULT 0
) STRICT;
INSERT INTO totals (id, links) VALUES (1, 0);

-- One AI client's connection to a link. tokens: JSON of token hashes, expiries and K wrapped under each token. refresh_day and
-- refreshes_today count refreshes per Berlin day. ended_at: a grant that ended before the app acknowledged it stays as a
-- tombstone, its tokens emptied, until the app does.
CREATE TABLE grants (
  id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL REFERENCES links (id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  client_kind TEXT NOT NULL,
  client_host TEXT NOT NULL,
  resource TEXT NOT NULL,
  scope TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  refresh_expires_at INTEGER NOT NULL,
  refreshed_at INTEGER NOT NULL,
  acknowledged_at INTEGER,
  ended_at INTEGER,
  version INTEGER NOT NULL DEFAULT 0,
  refresh_day TEXT,
  refreshes_today INTEGER NOT NULL DEFAULT 0,
  tokens TEXT NOT NULL
) STRICT;
CREATE INDEX grants_by_link ON grants (link_id);

-- Short-lived rows: pairing codes (key: HMAC with the pepper) and authorization codes (key: SHA-256), each with K wrapped under
-- it. data: the request's fields as JSON, no secret. A sign-in waiting for its code is no row: the browser holds it sealed.
-- Only rows of a link are indexed: an index row is a row written.
CREATE TABLE pending (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('pairing', 'authorization')),
  link_id TEXT REFERENCES links (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  data TEXT NOT NULL,
  wrapped TEXT
) STRICT;
CREATE INDEX pending_by_link ON pending (link_id) WHERE link_id IS NOT NULL;

-- Clients that registered with /register (RFC 7591): their redirect URIs only.
CREATE TABLE clients (
  id TEXT PRIMARY KEY,
  redirect_uris TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
