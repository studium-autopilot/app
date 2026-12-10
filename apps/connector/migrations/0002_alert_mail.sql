-- The alert mail's gate (docs/connector.md › Deploying › Alerts): one row per kind of mail. next_at is the earliest time (ms) the
-- next mail of that kind may be tried: an hour after a Worker claimed it (so a send that failed, or an isolate that died while
-- sending, is tried again an hour later), the next 00:00 UTC once a mail went out. A claim is one statement that writes only when
-- next_at has passed, so of any number of requests at once one mails. Holds no address, no text, nothing about a student.
CREATE TABLE alert_mail (
  kind TEXT PRIMARY KEY,
  next_at INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
