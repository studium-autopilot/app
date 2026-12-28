-- The card packs (docs/connector.md): the object lies in R2 (`cards/<link id>`), these columns say whether there is one, its
-- size, and count the day's uploads, as 0005 does for the text packs. `r2_writes` counts every link's pack uploads of a UTC day
-- together, so they stay within what R2 gives free, as `r2_reads` (0006) does for the reads. The link's `plan` column (0004)
-- also says whether the app takes cards: 3, beside 1 (Lernplan changes) and 2 (those and deletions). A waiting change says
-- whether it carries cards (`cards`), which only such an app is shown.
ALTER TABLE links ADD COLUMN cards_at INTEGER;
ALTER TABLE links ADD COLUMN cards_bytes INTEGER;
ALTER TABLE links ADD COLUMN cards_day TEXT;
ALTER TABLE links ADD COLUMN cards_today INTEGER NOT NULL DEFAULT 0;
ALTER TABLE plan_inbox ADD COLUMN cards INTEGER NOT NULL DEFAULT 0;
CREATE TABLE r2_writes (
  day INTEGER PRIMARY KEY,
  writes INTEGER NOT NULL
) STRICT;
