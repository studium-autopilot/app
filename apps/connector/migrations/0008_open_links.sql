-- Links made without an attestation (`open`, a proof of work; docs/connector.md › Linking without an attestation): how many on
-- open_link_day (UTC, days since 1970), against their own cap besides the day's links. Kept on the totals row the link's
-- statement writes anyway, so the cap costs no row more. The day only moves forward, as link_day's.
ALTER TABLE totals ADD COLUMN open_link_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE totals ADD COLUMN open_links_today INTEGER NOT NULL DEFAULT 0;
