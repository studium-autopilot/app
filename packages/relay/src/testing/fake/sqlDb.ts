/**
 * Test support: the relay's database on sql.js in memory, with the Worker's own migrations (`apps/connector/migrations/relay`), so
 * the fake runs the server's very SQL. sql.js is synchronous, so a batch (one transaction, as D1's) runs whole before anything
 * else does. It doesn't count rows read or written: `meta` has `changes` only (the Worker's tests measure rows in Miniflare).
 */
import initSqlJs from "sql.js/dist/sql-wasm-inline.js";
import relayMigration from "../../../../../apps/connector/migrations/relay/0001_relay.sql?raw";
import usageMigration from "../../../../../apps/connector/migrations/relay/0002_usage.sql?raw";
import openMigration from "../../../../../apps/connector/migrations/relay/0003_open.sql?raw";
import usedMigration from "../../../../../apps/connector/migrations/relay/0004_used_challenges.sql?raw";
import shareMigration from "../../../../../apps/connector/migrations/relay/0005_open_share.sql?raw";
import type { RelayDb, RelayStatement, RelayValue } from "../../server";

/** Every relay migration in order, as `wrangler d1 migrations apply` runs them (`fake.test.ts` checks none is missing). */
export const RELAY_MIGRATIONS: readonly string[] = [
  relayMigration,
  usageMigration,
  openMigration,
  usedMigration,
  shareMigration,
];

let engine: ReturnType<typeof initSqlJs> | null = null;

export async function sqlDb(): Promise<RelayDb> {
  engine ??= initSqlJs();
  const database = new (await engine).Database();
  for (const migration of RELAY_MIGRATIONS) database.exec(migration);
  const execute = (sql: string, values: readonly RelayValue[]) => {
    const statement = database.prepare(sql);
    try {
      statement.bind([...values]);
      const results: Record<string, unknown>[] = [];
      while (statement.step()) results.push(statement.getAsObject());
      const writes = !/^\s*SELECT/i.test(sql);
      return { results, meta: { changes: writes ? database.getRowsModified() : 0 } };
    } finally {
      statement.free();
    }
  };
  const statementOf = (
    sql: string,
    values: readonly RelayValue[],
  ): RelayStatement & { sql: string; values: readonly RelayValue[] } => ({
    sql,
    values,
    bind: (...bound) => statementOf(sql, bound),
    all: async <T>() => execute(sql, values) as unknown as { results: T[]; meta: { changes: number } },
    run: async () => ({ meta: execute(sql, values).meta }),
  });
  return {
    prepare: (sql) => statementOf(sql, []),
    async batch(statements) {
      database.exec("BEGIN");
      try {
        const answers = statements.map((one) => {
          const { sql, values } = one as ReturnType<typeof statementOf>;
          return execute(sql, values);
        });
        database.exec("COMMIT");
        return answers;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
