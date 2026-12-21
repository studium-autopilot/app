/**
 * Where a database file of the app lives, from expo-sqlite's default folder (`data/expoDb.ts`).
 *
 * - iOS: `…/Documents/SQLite`, which the Files app would show next to the student's documents (`UIFileSharingEnabled`), becomes
 *   `…/Library/Application Support/<folder>`.
 * - Elsewhere (Android: `…/files/SQLite`): a folder `<folder>` beside the default one.
 *
 * Each folder name gets a folder of its own, never the main database's: the search index's folder is kept out of the backup, and
 * the main database must stay in it.
 */
export function databaseDirectory(defaultDirectory: string, folder: string): string {
  if (/\/Documents\/SQLite\/?$/.test(defaultDirectory))
    return defaultDirectory.replace(/\/Documents\/SQLite\/?$/, `/Library/Application Support/${folder}`);
  if (folder === "SQLite") return defaultDirectory;
  if (/\/SQLite\/?$/.test(defaultDirectory)) return defaultDirectory.replace(/\/SQLite\/?$/, `/${folder}`);
  return `${defaultDirectory.replace(/\/$/, "")}/${folder}`;
}
