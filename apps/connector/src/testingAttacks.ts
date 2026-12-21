/**
 * Support for the attack tests (the security review of 17.11.2026, kept as regression tests): a D1 that meters rows written and
 * read as Miniflare counts them (index rows included, as Cloudflare bills them), variants of the demo snapshot, a tool result's
 * text whether it succeeded or not, and addresses of one IPv6 /64.
 */
import type { AgentSnapshot } from "@studium-autopilot/core";
import type { D1Database, D1Statement } from "./d1Store";
import { demoSnapshot, json, toolCall, type TestServer } from "./testing";

type Metered = D1Statement & { raw?: D1Statement; sql?: string };
type Meta = { rows_written?: number; rows_read?: number } | undefined;
/** One SQL statement's runs and rows, as D1's query insights count them (`wrangler d1 insights`). */
export interface StatementCount {
  runs: number;
  written: number;
  read: number;
}

/**
 * `db` with running totals of rows written and read, in all and per statement (its SQL with the white space folded); `first()`
 * runs as `all()` to see the counts.
 */
export function metered(db: D1Database) {
  const totals = { written: 0, read: 0 };
  // Queries as D1 counts them against its 50 a Worker invocation: one per statement run, one per batch whatever it holds.
  const asked = { queries: 0 };
  const statements = new Map<string, StatementCount>();
  const add = (sql: string, meta: Meta) => {
    totals.written += meta?.rows_written ?? 0;
    totals.read += meta?.rows_read ?? 0;
    const key = sql.replace(/\s+/g, " ").trim();
    const count = statements.get(key) ?? { runs: 0, written: 0, read: 0 };
    statements.set(key, {
      runs: count.runs + 1,
      written: count.written + (meta?.rows_written ?? 0),
      read: count.read + (meta?.rows_read ?? 0),
    });
  };
  const wrap = (statement: D1Statement, sql: string): Metered => ({
    raw: statement,
    sql,
    bind: (...values) => wrap(statement.bind(...values), sql),
    first: (async () => {
      const result = await statement.all();
      asked.queries += 1;
      add(sql, result.meta as Meta);
      return (result.results[0] ?? null) as never;
    }) as D1Statement["first"],
    all: (async () => {
      const result = await statement.all();
      asked.queries += 1;
      add(sql, result.meta as Meta);
      return result as never;
    }) as D1Statement["all"],
    run: async () => {
      const result = await statement.run();
      asked.queries += 1;
      add(sql, result.meta as Meta);
      return result;
    },
  });
  const wrapped: D1Database = {
    prepare: (sql) => wrap(db.prepare(sql), sql),
    batch: async (batch) => {
      const results = await db.batch(batch.map((one) => (one as Metered).raw ?? one));
      asked.queries += 1;
      results.forEach((result, i) => add((batch[i] as Metered).sql ?? "", result.meta as Meta));
      return results;
    },
  };
  return { db: wrapped, totals, statements, asked };
}

/** The demo snapshot with `change` applied to a deep copy. */
export async function variant(
  change: (snapshot: AgentSnapshot & Record<string, unknown>) => void,
): Promise<AgentSnapshot> {
  const copy = structuredClone(await demoSnapshot()) as AgentSnapshot & Record<string, unknown>;
  change(copy);
  return copy;
}

/** The text of a tool result, success or error. */
export async function toolText(server: TestServer, token: string, name: string, args: Record<string, unknown> = {}) {
  const response = await toolCall(server, token, name, args);
  if (response.status !== 200) return { status: response.status, text: response.body, isError: true };
  const result = json(response).result as { content: { text: string }[]; isError?: boolean };
  return { status: 200, text: result.content[0]?.text ?? "", isError: result.isError === true };
}

/** The `n`th address of one /64 (documentation prefix). */
export const IPV6 = (n: number) => `2001:db8:1:2::${n.toString(16)}`;

/**
 * One credential's D1 rows a UTC day at every limit but the files': `credentialWrites.test.ts` computes it from the rows it
 * measures and holds it here, `fileWrites.test.ts` adds the files' day to it (docs/connector.md › Limits › D1 rows written a day).
 */
export const CREDENTIAL_DAY = 7_550;
