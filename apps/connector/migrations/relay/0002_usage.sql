-- The relay's own budget (docs/relay.md › Budgets and the brake): the day's counts, the brake, and each device's counts of its
-- UTC day. Nothing here names a student: a UTC day, numbers, a step and the names of the budgets that set it.

-- One row a UTC day. Each isolate adds what it counted (requests, rows read and written, R2 reads and lists) every 5 minutes or
-- 200 requests and reads the new totals back; a creation adds itself in its own batch.
CREATE TABLE relay_day (
  day TEXT PRIMARY KEY,
  requests INTEGER NOT NULL DEFAULT 0,
  unauthenticated INTEGER NOT NULL DEFAULT 0,
  rows_read INTEGER NOT NULL DEFAULT 0,
  rows_written INTEGER NOT NULL DEFAULT 0,
  r2_reads INTEGER NOT NULL DEFAULT 0,
  r2_lists INTEGER NOT NULL DEFAULT 0,
  creations INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- The brake: its step (1 no new devices, 2 no file PUTs as well, 3 every relay route) until a time, and the budgets or shared
-- limits that set it. Each isolate reads it at most once a minute.
CREATE TABLE relay_brake (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  step INTEGER NOT NULL DEFAULT 0,
  until INTEGER NOT NULL DEFAULT 0,
  reasons TEXT NOT NULL DEFAULT ''
);
INSERT INTO relay_brake (id) VALUES (1);

-- A device's requests and rows read on `use_day` (UTC), written with its PUT's claim, its last-seen day and when it reaches its cap.
ALTER TABLE relay_device ADD COLUMN use_day TEXT;
ALTER TABLE relay_device ADD COLUMN requests INTEGER NOT NULL DEFAULT 0;
ALTER TABLE relay_device ADD COLUMN rows_read INTEGER NOT NULL DEFAULT 0;
