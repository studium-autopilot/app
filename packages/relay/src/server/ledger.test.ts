import { describe, expect, it } from "vitest";
import { sqlDb } from "../testing/fake/sqlDb";
import type { RelayDeps } from "./deps";
import { createLedger } from "./ledger";
import type { RelayDb, RelayStatement } from "./storage";

const T0 = Date.UTC(2026, 11, 2, 12);

async function slowFlushes() {
  const inner = await sqlDb();
  const waiting: { release(): void; fail(): void }[] = [];
  let arrived: () => void = () => undefined;
  let arrival = new Promise<void>((resolve) => (arrived = resolve));
  const held = (statement: RelayStatement): RelayStatement => ({
    bind: (...values) => held(statement.bind(...values)),
    all: async <T>() => {
      await new Promise<void>((resolve, reject) => {
        waiting.push({ release: resolve, fail: () => reject(new Error("D1 failed")) });
        arrived();
      });
      return statement.all<T>();
    },
    run: () => statement.run(),
  });
  const db: RelayDb = {
    prepare: (sql) => (/^INSERT INTO relay_day/.test(sql) ? held(inner.prepare(sql)) : inner.prepare(sql)),
    batch: (s) => inner.batch(s),
  };
  return {
    db,
    async next() {
      if (waiting.length === 0) {
        await arrival;
        arrival = new Promise<void>((resolve) => (arrived = resolve));
      }
      return waiting.shift()!;
    },
  };
}

describe("the isolate's ledger", () => {
  it("keeps in-flight and failed batches counted so totals never dip below truth", async () => {
    const { db, next } = await slowFlushes();
    const ledger = createLedger({ db, clock: { now: () => T0 }, log: () => undefined } as unknown as RelayDeps);
    ledger.add({ requests: 200, unauthenticated: 200 });
    const flushing = ledger.flush();
    const first = await next();
    expect((await ledger.current()).totals).toMatchObject({ requests: 200, unauthenticated: 200 });
    first.fail();
    expect(await flushing).toBeNull();
    expect((await ledger.current()).totals).toMatchObject({ requests: 200, unauthenticated: 200 });
    const retry = ledger.flush();
    (await next()).release();
    expect(await retry).toMatchObject({ requests: 200, unauthenticated: 200 });
  });
});
