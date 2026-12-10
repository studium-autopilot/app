/**
 * What the ledger takes from D1's answers (`ledger.ts`). D1 here runs each statement at once and holds its answer until the test
 * lets it go, so answers come in any order and after midnight. Before: a flush sent before midnight and answered after it made
 * the day before's row the new day's totals, so a busy day braked the next one until its end; a batch in flight at midnight
 * counted in the new day; and an older row answered after a newer one took the totals back by a batch.
 */
import { describe, expect, it } from "vitest";
import { sqlDb } from "../testing/fake/sqlDb";
import type { RelayDeps } from "./deps";
import { createLedger } from "./ledger";
import type { RelayDb, RelayStatement } from "./storage";

interface Held {
  answer(): void;
}

/** The relay's database: statements matching `holding` run at once, and their answers wait for the test, in arrival order. */
async function lateAnswers(holding: RegExp) {
  const inner = await sqlDb();
  const waiting: Held[] = [];
  let arrived: () => void = () => undefined;
  let arrival = new Promise<void>((resolve) => (arrived = resolve));
  const held = (statement: RelayStatement): RelayStatement => ({
    bind: (...values) => held(statement.bind(...values)),
    all: async <T>() => {
      const result = await statement.all<T>();
      await new Promise<void>((resolve) => {
        waiting.push({ answer: resolve });
        arrived();
      });
      return result;
    },
    run: async () => statement.run(),
  });
  const db: RelayDb = { prepare: (sql) => (holding.test(sql) ? held(inner.prepare(sql)) : inner.prepare(sql)), batch: (statements) => inner.batch(statements) };
  return {
    db,
    /** The next answer held back, once its statement ran. */
    async next(): Promise<Held> {
      while (waiting.length === 0) {
        await arrival;
        arrival = new Promise<void>((resolve) => (arrived = resolve));
      }
      return waiting.shift() as Held;
    },
    rows: async (sql: string) => (await inner.prepare(sql).all()).results,
  };
}

const FLUSHES = /^INSERT INTO relay_day/;
const ledgerOn = (db: RelayDb, now: () => number) => createLedger({ db, clock: { now }, log: () => undefined, alert: () => undefined } as unknown as RelayDeps);

describe("the ledger's totals from D1's answers", () => {
  it("never go back when two flushes are answered out of order", async () => {
    const T = Date.UTC(2026, 11, 2, 12);
    const { db, next } = await lateAnswers(FLUSHES);
    const ledger = ledgerOn(db, () => T);
    await ledger.current();
    ledger.add({ requests: 200 });
    const first = ledger.flush();
    const heldFirst = await next();
    ledger.add({ requests: 100 });
    const second = ledger.flush();
    const heldSecond = await next();
    heldSecond.answer();
    await second;
    heldFirst.answer();
    await first;
    // D1 holds 300; the first flush's answer, which comes last, says 200.
    expect((await ledger.current()).totals.requests).toBe(300);
  });

  it("count a batch in flight while an empty flush sent before it is answered", async () => {
    const T = Date.UTC(2026, 11, 2, 12);
    const { db, next } = await lateAnswers(FLUSHES);
    const ledger = ledgerOn(db, () => T);
    await ledger.current();
    ledger.add({ requests: 200 });
    const first = ledger.flush();
    const heldFirst = await next();
    // Nothing new to send (a cron's flush right after a request's).
    const empty = ledger.flush();
    const heldEmpty = await next();
    heldFirst.answer();
    await first;
    ledger.add({ requests: 100 });
    const third = ledger.flush();
    const heldThird = await next();
    heldEmpty.answer();
    await empty;
    expect((await ledger.current()).totals.requests).toBe(300);
    heldThird.answer();
    await third;
    expect((await ledger.current()).totals.requests).toBe(300);
  });

  it("never go back when the brake row's read was answered after a flush's newer row", async () => {
    const T = Date.UTC(2026, 11, 2, 12);
    const { db, next } = await lateAnswers(/^(INSERT INTO relay_day|SELECT b\.step)/);
    const ledger = ledgerOn(db, () => T);
    const reading = ledger.current();
    const heldRead = await next();
    ledger.add({ requests: 300 });
    const flushing = ledger.flush();
    (await next()).answer();
    await flushing;
    heldRead.answer();
    await reading;
    expect((await ledger.current()).totals.requests).toBe(300);
  });

  it("stay the new day's when a flush sent before midnight is answered after it", async () => {
    let now = Date.UTC(2026, 11, 2, 23, 59, 59, 900);
    const { db, next, rows } = await lateAnswers(FLUSHES);
    // A busy day: other isolates brought the day's rows written to the relay's 30,000 (step 2 until midnight).
    const other = ledgerOn(db, () => now);
    other.add({ rowsWritten: 30_000 });
    const busy = other.flush();
    (await next()).answer();
    await busy;
    const ledger = ledgerOn(db, () => now);
    ledger.add({ requests: 150 });
    const late = ledger.flush();
    const heldLate = await next();
    now = Date.UTC(2026, 11, 3, 0, 0, 0, 100);
    // The new day's first request: the roll-over writes the day before's (empty) batch, then reads the new day.
    const first = ledger.current();
    (await next()).answer();
    // A batch of the day before, still on its way, counts for none of the new day.
    expect((await first).totals.requests).toBe(0);
    heldLate.answer();
    await late;
    const after = await ledger.current();
    await ledger.settle();
    // Rows written: only the isolate's own few statements of the new day.
    expect({ step: after.step, fewRowsWritten: after.totals.rowsWritten < 100, requests: after.totals.requests }).toEqual({ step: 0, fewRowsWritten: true, requests: 0 });
    expect(await rows("SELECT step FROM relay_brake WHERE id = 1")).toEqual([{ step: 0 }]);
  });
});
