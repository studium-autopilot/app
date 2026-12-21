/**
 * Test support, imported only by tests: Node's built-in SQLite (`node:sqlite`, Node 24) behind the same `Db` as the device, so
 * migrations, repositories and services run in Vitest without a device. Never bundled into the app.
 */
import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";
import { serialDb, type Db, type SqlParams } from "../db";

/**
 * `:memory:` or a file path (a test that restarts the store reopens the same file). `alive` is asked before every statement: once
 * it says no, the app was killed right there, as iOS kills it. The file closes (an open transaction rolls back) and no call
 * returns from then on.
 */
export function openNodeDb(path = ":memory:", alive: (sql: string, params: SqlParams) => boolean = () => true): Db {
  const database = new DatabaseSync(path);
  database.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;");
  const statements = new Map<string, StatementSync>();
  const prepared = (sql: string): StatementSync => {
    let statement = statements.get(sql);
    if (!statement) {
      statement = database.prepare(sql);
      statements.set(sql, statement);
    }
    return statement;
  };
  const values = (params: SqlParams): SQLInputValue[] => [...params];
  // Rows come with a null prototype; spread them so tests can compare with toEqual.
  const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;
  let dead = false;
  const killed = (sql: string, params: SqlParams = []): boolean => {
    if (dead || alive(sql, params)) return dead;
    dead = true;
    database.close();
    return true;
  };
  const never = new Promise<never>(() => undefined);

  return serialDb({
    exec: async (sql) => {
      if (killed(sql)) return never;
      database.exec(sql);
    },
    run: async (sql, params) => (killed(sql, params) ? never : Number(prepared(sql).run(...values(params)).changes)),
    all: async <T>(sql: string, params: SqlParams) =>
      killed(sql, params)
        ? never
        : prepared(sql)
            .all(...values(params))
            .map((row) => plain<T>(row)),
    get: async <T>(sql: string, params: SqlParams) => {
      if (killed(sql, params)) return never;
      const row = prepared(sql).get(...values(params));
      return row === undefined ? null : plain<T>(row);
    },
    close: async () => {
      if (!dead) database.close();
    },
  });
}
