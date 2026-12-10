/**
 * The isolate's counts while a flush waits for D1 (`ledger.ts`): the batch it sent still counts until D1 answers, so the requests
 * an isolate admits meanwhile are judged against the whole day. Without that, a slow flush hid up to a batch of 200 requests from
 * the totals, and a flood of challenges ran that far past its 5,000.
 */
import { describe, expect, it } from "vitest";
import { sqlDb } from "../testing/fake/sqlDb";
import type { RelayDeps } from "./deps";
import { createLedger } from "./ledger";
import type { RelayDb, RelayStatement } from "./storage";

const T0 = Date.UTC(2026, 11, 2, 12);

interface Held {
  release(): void;
  fail(): void;
}

/** The relay's database, whose writes of the day row (a flush) wait until the test releases or fails each one. */
async function slowFlushes(): Promise<{ db: RelayDb; next(): Promise<Held> }> {
  const inner = await sqlDb();
  const waiting: Held[] = [];
  let arrived: () => void = () => undefined;
  let arrival = new Promise<void>((resolve) => (arrived = resolve));
  const gate = () =>
    new Promise<void>((resolve, reject) => {
      waiting.push({ release: resolve, fail: () => reject(new Error("D1 failed")) });
      arrived();
    });
  const held = (statement: RelayStatement): RelayStatement => ({
    bind: (...values) => held(statement.bind(...values)),
    all: async <T>() => {
      await gate();
      return statement.all<T>();
    },
    run: async () => {
      await gate();
      return statement.run();
    },
  });
  return {
    db: { prepare: (sql) => (/^INSERT INTO relay_day/.test(sql) ? held(inner.prepare(sql)) : inner.prepare(sql)), batch: (statements) => inner.batch(statements) },
    async next() {
      await arrival;
      arrival = new Promise<void>((resolve) => (arrived = resolve));
      const one = waiting.shift();
      if (!one) throw new Error("no flush waits");
      return one;
    },
  };
}

/** A ledger over `db`: it uses only the database, the clock and the log of the relay's dependencies. */
const ledgerOn = (db: RelayDb) => createLedger({ db, clock: { now: () => T0 }, log: () => undefined } as unknown as RelayDeps);

describe("the isolate's counts while a flush waits for D1", () => {
  it("count the batch it sent until D1 answers, and once after", async () => {
    const { db, next } = await slowFlushes();
    const ledger = ledgerOn(db);
    ledger.add({ requests: 200, unauthenticated: 200 });
    const flushing = ledger.flush();
    const flush = await next();
    expect((await ledger.current()).totals).toMatchObject({ requests: 200, unauthenticated: 200 });
    ledger.add({ requests: 1, unauthenticated: 1 });
    expect((await ledger.current()).totals).toMatchObject({ requests: 201, unauthenticated: 201 });
    flush.release();
    await flushing;
    expect((await ledger.current()).totals).toMatchObject({ requests: 201, unauthenticated: 201 });
  });

  it("keep a batch D1 refused counted, and send it again", async () => {
    const { db, next } = await slowFlushes();
    const ledger = ledgerOn(db);
    ledger.add({ requests: 200, unauthenticated: 200 });
    const refused = ledger.flush();
    (await next()).fail();
    expect(await refused).toBeNull();
    expect((await ledger.current()).totals).toMatchObject({ requests: 200, unauthenticated: 200 });
    const again = ledger.flush();
    (await next()).release();
    expect(await again).toMatchObject({ requests: 200, unauthenticated: 200 });
  });
});
