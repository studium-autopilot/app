-- A challenge that made a space, or attested a join, stays used until it runs out (`until`, ms), also after that space was
-- deleted: one proof makes one space, and one join's attestation lifts one space (docs/relay.md › Creating a space). `space` is
-- the space it was used for: the one it made, or the one the join lifted. Each creation and attested join first clears the marks
-- that ran out, so the table holds about the last 5 minutes' and no cron touches it.
CREATE TABLE relay_used_challenge (
  id TEXT PRIMARY KEY,
  space TEXT NOT NULL,
  until INTEGER NOT NULL
) WITHOUT ROWID;
