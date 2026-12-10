-- Spaces made through the `open` gate (a proof of work, docs/relay.md › Creating a space): `relay_space.class` is `open` until an
-- attested device joins. Their pool is counted on rows the creation writes anyway: the day's `open_creations` beside
-- `creations`, and the spaces of class `open` standing now in `relay_totals.open_spaces`, kept by the creation, the upgrade and
-- the deletion, so no check counts rows. `lone_at` is when the space last came to have one device (ms): an `open` space alone
-- for 24 hours is deleted (the days of `lone_day` are too coarse for that).
ALTER TABLE relay_space ADD COLUMN lone_at INTEGER;
ALTER TABLE relay_day ADD COLUMN open_creations INTEGER NOT NULL DEFAULT 0;
ALTER TABLE relay_totals ADD COLUMN open_spaces INTEGER NOT NULL DEFAULT 0;
