-- The plan inbox (docs/connector.md › Inbox › Plan): Lernplan changes an AI client sent with update_study_plan, waiting for the
-- app, up to five per link. Immutable: the app applies each once and deletes it, so a change the student undid is never served
-- again. change: the sealed blob (AES-256-GCM under K, base64), so the row holds no chapter id, module or share; sealed_bytes: its
-- length before base64, which the caps sum (2,048 sealed bytes waiting per link), never the text's LENGTH. A change goes with its
-- grant (Trennen) and its link, when the app applied it, and after 7 days (expires_at, the daily janitor). An ordinary rowid
-- table, not WITHOUT ROWID: there a row over about 1 KB spills into an overflow page of its own, and two changes of 1 KB took
-- 9.6 KB a link (3,000 links: 29 MB, past the 400 MB stop); here they share pages (registrationStorage.test.ts). The rowid also
-- orders two changes of one millisecond as they went in. plan_day and plan_changes_today count a link's writes per Berlin day
-- (null before the first). links.plan: the link's app announced it applies Lernplan changes (1), so /mcp lists update_study_plan
-- for it; an app that never does keeps 0.
CREATE TABLE plan_inbox (
  link_id TEXT NOT NULL REFERENCES links (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  grant_id TEXT NOT NULL REFERENCES grants (id) ON DELETE CASCADE,
  sent_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  change TEXT NOT NULL,
  sealed_bytes INTEGER NOT NULL,
  PRIMARY KEY (link_id, id)
) STRICT;
CREATE INDEX plan_inbox_by_grant ON plan_inbox (grant_id);
ALTER TABLE links ADD COLUMN plan_day TEXT;
ALTER TABLE links ADD COLUMN plan_changes_today INTEGER NOT NULL DEFAULT 0;
ALTER TABLE links ADD COLUMN plan INTEGER NOT NULL DEFAULT 0;
