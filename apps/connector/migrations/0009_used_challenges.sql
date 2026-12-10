-- A link's challenge that made a link stays used until it runs out (`expires_at`, ms), also after that link was deleted: one
-- attestation or proof of work makes one link (docs/connector.md › App Attest). Each attested link first clears the marks that ran
-- out, so the table holds about the last 5 minutes' and no cron touches it. The id is the link's, random.
CREATE TABLE used_challenges (
  id TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
) STRICT;
