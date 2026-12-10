-- The inbox (docs/connector.md › Inbox): a deck an AI client sent with send_flashcards, waiting for the app, one per link. deck:
-- the sealed blob (AES-256-GCM under K, base64), so the row holds no card text. digest (HMAC-SHA256 under K of the payload's JSON)
-- and sealed_title (the title, AES-256-GCM under K) let a send decide without opening the deck; only the server reads them (base64).
-- It goes with its link and its grant (Trennen), when the app takes or discards it, and after 14 days (expires_at, the daily
-- janitor). deck_day and decks_today count a link's sends per Berlin day (null before the first). links.decks: the link's app
-- announced it shows sent decks (1), so /mcp lists send_flashcards for it; an app that never does (1.0.0) keeps 0. Edited in place
-- before it was ever applied to a real D1 (U2.1f added digest and sealed_title, U2.4 links.decks).
CREATE TABLE inbox (
  link_id TEXT PRIMARY KEY REFERENCES links (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  grant_id TEXT NOT NULL REFERENCES grants (id) ON DELETE CASCADE,
  sent_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  deck TEXT NOT NULL,
  digest TEXT NOT NULL,
  sealed_title TEXT NOT NULL
) STRICT;
CREATE INDEX inbox_by_grant ON inbox (grant_id);
ALTER TABLE links ADD COLUMN deck_day TEXT;
ALTER TABLE links ADD COLUMN decks_today INTEGER NOT NULL DEFAULT 0;
ALTER TABLE links ADD COLUMN decks INTEGER NOT NULL DEFAULT 0;
