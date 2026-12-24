/** Only on the branch trial/tabs: a database in memory for the first start's test row; it goes when it is closed. */
import { openDatabaseAsync, type SQLiteBindValue } from "expo-sqlite";
import { serialDb, type Db, type SqlParams } from "./db";

const bind = (params: SqlParams): SQLiteBindValue[] => [...params];

export async function openMemoryDb(): Promise<Db> {
  // A connection of its own: expo-sqlite hands out one it has open under the same name, and the search index is a second one.
  const database = await openDatabaseAsync(":memory:", { useNewConnection: true });
  await database.execAsync("PRAGMA foreign_keys = ON;");
  return serialDb({
    exec: (sql) => database.execAsync(sql),
    run: async (sql, params) => (await database.runAsync(sql, bind(params))).changes,
    all: (sql, params) => database.getAllAsync(sql, bind(params)),
    get: (sql, params) => database.getFirstAsync(sql, bind(params)),
    close: () => database.closeAsync(),
  });
}
