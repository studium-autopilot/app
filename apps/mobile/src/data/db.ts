/**
 * The one database interface the repositories, migrations and services use. Two drivers implement the raw calls: expo-sqlite on
 * the device (`expoDb.ts`) and Node's built-in `node:sqlite` in tests (`testing/nodeDb.ts`), so everything above runs unchanged
 * in both.
 *
 * All calls are serialised in JS. expo-sqlite's async API lets queries from other code interleave with a running transaction on
 * the same connection; a queue makes `transaction` really atomic for everything else in the app, and costs nothing for a
 * database this small.
 */

export type SqlValue = string | number | null | Uint8Array;
export type SqlParams = readonly SqlValue[];

export interface Db {
  exec(sql: string): Promise<void>;
  /** Returns the number of changed rows. */
  run(sql: string, params?: SqlParams): Promise<number>;
  all<T>(sql: string, params?: SqlParams): Promise<T[]>;
  get<T>(sql: string, params?: SqlParams): Promise<T | null>;
  /**
   * Runs `work` inside BEGIN IMMEDIATE … COMMIT; any throw rolls back. Inside, use only `tx`: the outer `Db` waits for the
   * transaction to end, so calling it from `work` would never return. Nested calls on `tx` join the running transaction.
   */
  transaction<T>(work: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** The raw calls a driver provides; no locking, no transactions. */
export interface SqlDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params: SqlParams): Promise<number>;
  all<T>(sql: string, params: SqlParams): Promise<T[]>;
  get<T>(sql: string, params: SqlParams): Promise<T | null>;
  close(): Promise<void>;
}

export function serialDb(driver: SqlDriver): Db {
  let queue: Promise<unknown> = Promise.resolve();

  const locked = <T>(work: () => Promise<T>): Promise<T> => {
    const result = queue.then(work);
    queue = result.catch(() => undefined);
    return result;
  };

  const inside: Db = {
    exec: (sql) => driver.exec(sql),
    run: (sql, params = []) => driver.run(sql, params),
    all: (sql, params = []) => driver.all(sql, params),
    get: (sql, params = []) => driver.get(sql, params),
    transaction: (work) => work(inside),
    close: () => Promise.reject(new Error("close() inside a transaction")),
  };

  return {
    exec: (sql) => locked(() => driver.exec(sql)),
    run: (sql, params = []) => locked(() => driver.run(sql, params)),
    all: (sql, params = []) => locked(() => driver.all(sql, params)),
    get: (sql, params = []) => locked(() => driver.get(sql, params)),
    transaction: (work) =>
      locked(async () => {
        await driver.exec("BEGIN IMMEDIATE");
        try {
          const value = await work(inside);
          await driver.exec("COMMIT");
          return value;
        } catch (error) {
          await driver.exec("ROLLBACK").catch(() => undefined);
          throw error;
        }
      }),
    close: () => locked(() => driver.close()),
  };
}

/** SQLite has no booleans: 1 and 0. */
export const flag = (value: boolean): number => (value ? 1 : 0);

/** JSON column → value; a damaged cell reads as `fallback` instead of taking the whole load down. */
export function parseJson<T>(text: string | null, fallback: T): T {
  if (text === null) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
