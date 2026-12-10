-- The text pack (docs/connector.md › Document text): the text of the student's downloaded ILIAS documents, sealed by the app under
-- K, one object per link in R2 (`text/<link id>`), never in D1. text_at: when the last pack was taken (null while none is
-- stored), which also spaces uploads 10 minutes apart; text_bytes: its length, the first range a tool reads; text_day and
-- texts_today count a link's uploads per Berlin day (6 at most). A store without the R2 binding never writes them.
ALTER TABLE links ADD COLUMN text_at INTEGER;
ALTER TABLE links ADD COLUMN text_bytes INTEGER;
ALTER TABLE links ADD COLUMN text_day TEXT;
ALTER TABLE links ADD COLUMN texts_today INTEGER NOT NULL DEFAULT 0;
