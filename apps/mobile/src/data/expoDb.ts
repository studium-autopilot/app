/**
 * The device database: expo-sqlite's async API behind `Db`, in WAL mode.
 *
 * Location (`databaseDirectory.ts`): expo-sqlite defaults to `Documents/SQLite` on iOS, which the Files app would show next to
 * the student's documents (`UIFileSharingEnabled`). The database moves to `Library/Application Support`, which stays out of the
 * Files app and, unlike the downloaded documents, is backed up: it holds the student's own data (ticks, cards, review log, notes).
 */
import { defaultDatabaseDirectory, openDatabaseAsync, type SQLiteBindValue } from "expo-sqlite";
import { AppState, Platform } from "react-native";
import { databaseDirectory } from "./databaseDirectory";
import { serialDb, type Db, type SqlParams } from "./db";

const DATABASE_NAME = "studium-autopilot.db";

const bind = (params: SqlParams): SQLiteBindValue[] => [...params];

/**
 * Android's backup takes the database and its log, at most 25 MB together (docs/app-data.md › Android's backup). SQLite keeps the
 * log at the size of its largest transaction (20 MB beside a 21 MB database after three heavy years went in at once), so on
 * Android the log is cut to 4 MB at the next commit after a checkpoint, and emptied when the app goes to the background, where a
 * backup finds it.
 */
const ANDROID_LOG_LIMIT = "PRAGMA journal_size_limit = 4194304;";

export async function openExpoDb(name: string = DATABASE_NAME, folder = "SQLite"): Promise<Db> {
  const directory =
    typeof defaultDatabaseDirectory === "string" ? databaseDirectory(defaultDatabaseDirectory, folder) : undefined;
  const database = await openDatabaseAsync(name, {}, directory);
  // WAL with synchronous=NORMAL: commits don't wait for fsync (a power cut can lose the last commits, never corrupt the file),
  // which the document sync's many small writes need on a phone.
  const setup =
    "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;";
  const android = Platform.OS === "android";
  await database.execAsync(android ? `${setup} ${ANDROID_LOG_LIMIT}` : setup);
  const db = serialDb({
    exec: (sql) => database.execAsync(sql),
    run: async (sql, params) => (await database.runAsync(sql, bind(params))).changes,
    all: (sql, params) => database.getAllAsync(sql, bind(params)),
    get: (sql, params) => database.getFirstAsync(sql, bind(params)),
    close: () => database.closeAsync(),
  });
  if (!android) return db;
  // Through the queue: a checkpoint inside a running transaction would fail.
  const background = AppState.addEventListener("change", (state) => {
    if (state === "background") void db.exec("PRAGMA wal_checkpoint(TRUNCATE)").catch(() => undefined);
  });
  return {
    ...db,
    close: () => {
      background.remove();
      return db.close();
    },
  };
}

/**
 * The search index's own database (`data/searchIndex.ts`) in a folder of its own (`Search`). That folder stays out of the backup:
 * the index is rebuilt from the PDFs on the device, and the documents' text would otherwise cost iCloud space. Never the main
 * database's folder, which must stay in the backup.
 */
export async function openSearchDb(excludeFromBackup: (locations: readonly string[]) => Promise<void>): Promise<Db> {
  const db = await openExpoDb("search.db", "Search");
  if (typeof defaultDatabaseDirectory !== "string") return db;
  const search = databaseDirectory(defaultDatabaseDirectory, "Search");
  if (search !== databaseDirectory(defaultDatabaseDirectory, "SQLite")) await excludeFromBackup([search]);
  return db;
}
