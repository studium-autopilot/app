/** Test support, imported only by tests: expo-sqlite over Node's, telling which databases are opened. */
import { DatabaseSync } from "node:sqlite";

export function memorySqlite(opened: (name: string, options: unknown, directory: unknown) => void) {
  return {
    openDatabaseAsync: async (name: string, options: unknown, directory: unknown) => {
      opened(name, options, directory);
      const database = new DatabaseSync(name);
      return {
        execAsync: async (sql: string) => database.exec(sql),
        runAsync: async (sql: string, params: never[]) => ({
          changes: Number(database.prepare(sql).run(...params).changes),
        }),
        getAllAsync: async (sql: string, params: never[]) => database.prepare(sql).all(...params),
        getFirstAsync: async (sql: string, params: never[]) => database.prepare(sql).get(...params) ?? null,
        closeAsync: async () => database.close(),
      };
    },
  };
}
