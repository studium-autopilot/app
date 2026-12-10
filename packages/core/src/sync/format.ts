/**
 * How this app reads the sync files (docs/sync.md › Files), as one number, kept with the read marks (`SyncValues.format`). A
 * device reads another's file again only once it changed, and a month past never changes; so an update that reads the files
 * differently from the app before it (takes in what that one dropped while reading the rest, or reads a fix of a bug in that)
 * raises it, and every device reads every file again once it updated. A file in which this app skipped a line or a row is read
 * at every sync anyway (`services/sync/syncFiles.ts`); this is for what the app before it read whole.
 */
export const SYNC_FORMAT = 1;
