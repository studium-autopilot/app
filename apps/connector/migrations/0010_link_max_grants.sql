-- A link's own cap of grants; NULL is everyone's, `MAX_GRANTS` (docs/connector.md › Pairing). Set only by hand, for the
-- maintainer's own links: the storage budget (`registrationStorage.test.ts`) counts every link at 3.
ALTER TABLE links ADD COLUMN max_grants INTEGER;
