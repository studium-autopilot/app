/**
 * Test support, imported only by tests: runtimes for races between a sync and the student's actions. The database calls a hook
 * right after a matching call was queued (the edit then queues behind it, as one the student makes at that moment would), on
 * the database itself and inside its transactions alike, so the race is the same wherever the code under test reads.
 */
import { publishedCalendar, type Clock } from "@studium-autopilot/core";
import type { Db } from "../../../data/db";
import { openNodeDb } from "../../../data/testing/nodeDb";
import { openRuntime } from "../../openRuntime";
import type { AppStoreDeps, Runtime } from "../../runtime";
import { createTestEnvironment, type TestEnvironment } from "../../testing/nodeDeps";

export interface DbHooks {
  /** Once, right after the first query whose SQL starts with `sql` was queued. */
  onQuery: { sql: string; run: () => void } | null;
  /** Once, right after the next transaction was queued. */
  onTransaction: (() => void) | null;
}

function hooked(inner: Db, hooks: DbHooks): Db {
  const query = <T>(call: Promise<T>, sql: string): Promise<T> => {
    const hook = hooks.onQuery;
    if (hook && sql.startsWith(hook.sql)) {
      hooks.onQuery = null;
      hook.run();
    }
    return call;
  };
  const wrap = (db: Db, outer: boolean): Db => ({
    exec: (sql) => db.exec(sql),
    run: (sql, params) => db.run(sql, params),
    get: (sql, params) => query(db.get(sql, params), sql),
    all: (sql, params) => query(db.all(sql, params), sql),
    transaction: (work) => {
      const result = db.transaction((tx) => work(wrap(tx, false)));
      if (outer && hooks.onTransaction) {
        const hook = hooks.onTransaction;
        hooks.onTransaction = null;
        hook();
      }
      return result;
    },
    close: () => db.close(),
  });
  return wrap(inner, true);
}

export interface RaceDevice {
  rt: Runtime;
  env: TestEnvironment;
  hooks: DbHooks;
}

/**
 * A device's runtime on its own database (`env` again: a restart), with its own random source and so its own device id; `extra`
 * adds or replaces dependencies (a device marker).
 */
export async function raceDevice(
  seed: number,
  clock: Clock,
  env: TestEnvironment = createTestEnvironment(),
  extra: Partial<AppStoreDeps> = {},
): Promise<RaceDevice> {
  let state = seed;
  const hooks: DbHooks = { onQuery: null, onTransaction: null };
  const rt = await openRuntime(
    {
      ...env.deps(clock),
      random: () => (state = (state * 48271) % 2147483647) / 2147483647,
      openDb: async () => hooked(openNodeDb(env.dbPath), hooks),
      ...extra,
    },
    publishedCalendar(),
    () => undefined,
  );
  return { rt, env, hooks };
}

export async function closeRuntime(rt: Runtime): Promise<void> {
  await rt.docs.search.close();
  await rt.db.close();
}
