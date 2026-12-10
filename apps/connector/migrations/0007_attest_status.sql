-- Google's attestation status list as the `android-key` gate reads it (docs/connector.md › Android key): one row, written only by
-- the status cron. serials: the revoked and suspended certificate serials, sorted, one per line (47 KB for 1,810 on 04.12.2026);
-- last_modified: the list's Last-Modified header, sent back as If-Modified-Since; fetched_at: the last successful check (ms), a 304
-- or an accepted list, from which the gate counts the list's age. Google's public data only: nothing about a student or a device.
CREATE TABLE attest_status (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  serials TEXT NOT NULL,
  last_modified TEXT,
  fetched_at INTEGER NOT NULL
) STRICT;
