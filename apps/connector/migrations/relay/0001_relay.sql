-- The sync relay's own D1 database (binding RELAY, docs/relay.md): the index of what the bucket SYNC holds, its counters and the
-- sweep's cursor. Nothing here is readable without the students' space keys: a space id and a device slot are random, a token is
-- kept as SHA-256 of `<space>.<slot>.<T>`, labels and file names are sealed, a file is known by its pathId (an HMAC).

-- A sync space. `seq` is raised by each claim and is a file's version; `list_seq` by everything a listing shows (a confirm, a
-- join, a label, a removal, a release), and is the listing's ETag. `devices`, `files` and `bytes` are kept here so no check
-- counts rows. `bytes` is what the space's files book: a file being replaced books the larger of its old and new size until its
-- confirm. `claim` is the token the last claim's other statements check. `lone_day` is the Berlin day the space last had a
-- single device. The open join (one a space) rides on the row.
CREATE TABLE relay_space (
  id TEXT PRIMARY KEY,
  class TEXT NOT NULL,
  created_day TEXT NOT NULL,
  lone_day TEXT NOT NULL,
  devices INTEGER NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0,
  list_seq INTEGER NOT NULL DEFAULT 0,
  claim TEXT,
  files INTEGER NOT NULL DEFAULT 0,
  bytes INTEGER NOT NULL DEFAULT 0,
  put_day TEXT,
  puts INTEGER NOT NULL DEFAULT 0,
  join_lookup TEXT,
  join_blob TEXT,
  join_until INTEGER,
  join_day TEXT,
  joins INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- A claim finds the open join by its lookup alone.
CREATE UNIQUE INDEX relay_space_join ON relay_space (join_lookup) WHERE join_lookup IS NOT NULL;

-- A member device: its token's hash, its sealed label (null until the device sends it), the Berlin day it was last seen and its
-- PUTs that day.
CREATE TABLE relay_device (
  space TEXT NOT NULL,
  slot TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  label TEXT,
  seen_day TEXT NOT NULL,
  put_day TEXT,
  puts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (space, slot)
) WITHOUT ROWID;

-- A file, by its pathId. `version`, `size` and `name` are the confirmed upload's (null while only a first claim is open);
-- `pending_*` the open claim: its version, its size and the deadline its body must have arrived by. The object is
-- `<space>/<path>` in SYNC.
CREATE TABLE relay_file (
  space TEXT NOT NULL,
  path TEXT NOT NULL,
  version INTEGER,
  size INTEGER,
  name TEXT,
  booked INTEGER NOT NULL,
  pending_seq INTEGER,
  pending_size INTEGER,
  pending_until INTEGER,
  PRIMARY KEY (space, path)
) WITHOUT ROWID;

-- The open claims only, so the hourly janitor never scans every file row.
CREATE INDEX relay_file_pending ON relay_file (pending_until) WHERE pending_seq IS NOT NULL;

-- One row: the relay's booked bytes against its cap, its PUTs on `put_day` (UTC), and the weekly sweep's place in the bucket.
CREATE TABLE relay_totals (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  bytes INTEGER NOT NULL DEFAULT 0,
  put_day TEXT,
  puts INTEGER NOT NULL DEFAULT 0,
  sweep_cursor TEXT,
  sweep_started INTEGER
);
INSERT INTO relay_totals (id) VALUES (1);
