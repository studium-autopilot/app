-- The app's answers to sign-ins it was asked to approve (docs/connector.md › Approving in the app), at most one per link. key:
-- HMAC(pepper, the request's random id). answer: yes (wrapped: K under the pepper and the id, until the browser that holds the
-- sign-in takes it), used (taken; wrapped emptied) or no. nonce: random per answer, so the statements after the insert act only
-- for the request that wrote it, never for a repeat. A row stays until its request runs out, so a request is answered once;
-- the link's next answer replaces it, the janitor deletes it once it ran out, and deleting the link deletes it. WITHOUT ROWID:
-- a row is small, and a rowid table would write an index row for its key besides.
CREATE TABLE approvals (
  key TEXT PRIMARY KEY,
  link_id TEXT NOT NULL REFERENCES links (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  answer TEXT NOT NULL CHECK (answer IN ('yes', 'no', 'used')),
  wrapped TEXT,
  nonce TEXT NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX approvals_by_link ON approvals (link_id);
