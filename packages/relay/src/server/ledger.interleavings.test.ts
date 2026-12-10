/**
 * The ledger (`ledger.ts`) under D1 answering in any order: random interleavings within one day of adds, flushes, brake reads,
 * answers, D1 committing at arrival or only at its answer, and flushes that fail before D1 committed. The isolate's count never
 * falls below the truth (the brake must not err low) and equals it once every answer is in; also not in the microtasks between a
 * flush's answer and the batch leaving the flights.
 */
import { describe, expect, it } from "vitest";
import { sqlDb } from "../testing/fake/sqlDb";
import type { RelayDeps } from "./deps";
import { createLedger } from "./ledger";
import type { RelayDb, RelayStatement } from "./storage";

interface Held {
  sql: string;
  /** D1 ran it at arrival (committed before its answer). */
  ran: boolean;
  ok(): void;
  fail(): void;
}

/** D1 whose answers to statements matching `holding` wait for the test; each runs at arrival when `early()` says so. */
async function controlled(holding: RegExp, early: () => boolean) {
  const inner = await sqlDb();
  const waiting: Held[] = [];
  const held = (sql: string, statement: RelayStatement): RelayStatement => ({
    bind: (...values) => held(sql, statement.bind(...values)),
    all: async <T>() => {
      const ran = early();
      const result = ran ? await statement.all<T>() : null;
      return new Promise<Awaited<ReturnType<RelayStatement["all"]>>>((resolve, reject) => {
        waiting.push({
          sql,
          ran,
          ok: () => (result ? resolve(result) : statement.all().then(resolve, reject)),
          fail: () => reject(new Error("D1_ERROR")),
        });
      }) as never;
    },
    run: async () => statement.run(),
  });
  const db: RelayDb = { prepare: (sql) => (holding.test(sql) ? held(sql, inner.prepare(sql)) : inner.prepare(sql)), batch: (s) => inner.batch(s) };
  return { db, waiting, rows: async (sql: string) => (await inner.prepare(sql).all()).results };
}

const ticks = async () => {
  for (let i = 0; i < 3; i++) await new Promise((resolve) => setImmediate(resolve));
};
const ledgerOn = (db: RelayDb, now: () => number) => createLedger({ db, clock: { now }, log: () => undefined, alert: () => undefined } as unknown as RelayDeps);
const FLUSH = /^INSERT INTO relay_day/;
const ANY = /^(INSERT INTO relay_day|SELECT b\.step)/;

function prng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x1_0000_0000;
  };
}

describe("the ledger under D1's answers in any order", () => {
  it("never counts below the truth, and equals it once every answer is in (random interleavings within a day)", async () => {
    const failures: string[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const rand = prng(seed);
      const { db, waiting, rows } = await controlled(ANY, () => rand() < 0.5);
      let now = Date.UTC(2026, 11, 2, 8);
      const ledger = ledgerOn(db, () => now);
      const first = ledger.current();
      await ticks();
      waiting.splice(0).forEach((held) => held.ok());
      await first;
      let truth = 0;
      const running: Promise<unknown>[] = [];
      for (let step = 0; step < 60; step++) {
        const r = rand();
        if (r < 0.35) {
          const n = 1 + Math.floor(rand() * 40);
          ledger.add({ requests: n });
          truth += n;
        } else if (r < 0.55) running.push(ledger.flush());
        else if (r < 0.62) {
          now += 61_000;
          running.push(ledger.current());
        } else if (waiting.length > 0) {
          const [held] = waiting.splice(Math.floor(rand() * waiting.length), 1) as [Held];
          if (!held.ran && rand() < 0.3) held.fail();
          else held.ok();
        }
        await ticks();
        // No brake read is due here (the clock moved only above, and that read set its time): this doesn't wait on D1.
        const seen = (await ledger.current()).totals.requests;
        if (seen < truth) failures.push(`seed ${seed} step ${step}: ${seen} < ${truth}`);
      }
      // Every answer in (all ok from here), then a flush sends again whatever failed.
      const drain = async () => {
        let done = false;
        void Promise.all(running.splice(0)).then(() => (done = true));
        while (!done) {
          waiting.splice(0).forEach((held) => held.ok());
          await ticks();
        }
      };
      await drain();
      running.push(ledger.flush());
      await drain();
      const d1 = ((await rows("SELECT requests FROM relay_day"))[0] as { requests: number } | undefined)?.requests ?? 0;
      const seen = (await ledger.current()).totals.requests;
      if (d1 !== truth || seen !== truth) failures.push(`seed ${seed} end: D1 ${d1}, isolate ${seen}, truth ${truth}`);
    }
    expect(failures.slice(0, 5)).toEqual([]);
  }, 180_000);

  it("counts a batch while its answer is being taken", async () => {
    const T = Date.UTC(2026, 11, 2, 12);
    const { db, waiting } = await controlled(FLUSH, () => true);
    const ledger = ledgerOn(db, () => T);
    await ledger.current();
    ledger.add({ requests: 200 });
    const flushing = ledger.flush();
    await ticks();
    (waiting.shift() as Held).ok();
    const seen: Promise<number>[] = [];
    for (let i = 0; i < 12; i++) {
      seen.push(ledger.current().then((answer) => answer.totals.requests));
      await Promise.resolve();
    }
    await flushing;
    expect(Math.min(...(await Promise.all(seen)))).toBe(200);
  });
});
