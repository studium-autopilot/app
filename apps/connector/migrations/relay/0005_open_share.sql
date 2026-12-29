-- What spaces of class `open` used of the day (docs/relay.md › Limits), counted beside the day's totals and within them: past their
-- share of any, `open` spaces wait until 00:00 UTC and the attested ones go on.
ALTER TABLE relay_day ADD COLUMN open_requests INTEGER NOT NULL DEFAULT 0;
ALTER TABLE relay_day ADD COLUMN open_rows_read INTEGER NOT NULL DEFAULT 0;
ALTER TABLE relay_day ADD COLUMN open_rows_written INTEGER NOT NULL DEFAULT 0;
ALTER TABLE relay_day ADD COLUMN open_r2_reads INTEGER NOT NULL DEFAULT 0;
-- Beside the relay's PUTs of `put_day`, raised with them.
ALTER TABLE relay_totals ADD COLUMN open_puts INTEGER NOT NULL DEFAULT 0;
