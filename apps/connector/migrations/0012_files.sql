-- get_document (docs/connector.md › Files): an assistant asks for a document's file, the link's device is woken and sends it sealed
-- under K, and the copy stays an hour in R2 (`file/<request id>`), never in D1.
-- On the link: file_kind, how its app takes requests (apns, fcm or desktop), null while it takes none. file_push, its push address
-- sealed under K by the app (base64), null for desktop or until it has one. file_at, the registration's last change (an hour
-- apart at least). file_day and files_today count the requests and wakes a Berlin day (FILES_PER_DAY at most).
ALTER TABLE links ADD COLUMN file_kind TEXT;
ALTER TABLE links ADD COLUMN file_push TEXT;
ALTER TABLE links ADD COLUMN file_at INTEGER;
ALTER TABLE links ADD COLUMN file_day TEXT;
ALTER TABLE links ADD COLUMN files_today INTEGER NOT NULL DEFAULT 0;
-- The requests. id: HMAC under K of the link, the document and the pages (`file/requestBlob.ts`), so D1 holds no document id.
-- request: what was asked, sealed under K (base64). state: waiting, claimed (an upload is on its way), stored (the copy is in R2)
-- or unavailable (the device said why, or the upload failed: reason). bytes: the copy's length from its claim on. mark: random
-- per write, so the statements after it act only for the request that wrote it; a copy's object is named by its claim's
-- (file/<id>/<mark>). No foreign key: a row outlives its link until the hourly sweep, which deletes its copy first.
CREATE TABLE file_requests (
  id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  pushed_at INTEGER NOT NULL,
  request TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('waiting', 'claimed', 'stored', 'unavailable')),
  reason TEXT,
  bytes INTEGER,
  answered_at INTEGER,
  mark TEXT NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX file_requests_by_link ON file_requests (link_id);
-- Everyone's requests together, kept beside the table so a write checks its caps reading one row: live, the requests there are
-- (MAX_WAITING at most); stored, the bytes their copies hold or will (80 MB); uploads on upload_day (UTC, days since 1970; 3,000 a day).
CREATE TABLE file_totals (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  live INTEGER NOT NULL,
  stored INTEGER NOT NULL,
  upload_day INTEGER NOT NULL,
  uploads INTEGER NOT NULL
) STRICT;
INSERT INTO file_totals (id, live, stored, upload_day, uploads) VALUES (1, 0, 0, 0, 0);
