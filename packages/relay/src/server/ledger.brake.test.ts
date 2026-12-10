/**
 * The brake as an isolate knows it (`ledger.ts`): a read of the brake row that the isolate raised the brake during answers the row
 * from before the raise, and must not take the raise back; a read with no raise in between takes the row as it is, lowered too.
 */
import { describe, expect, it } from "vitest";
import { sqlDb } from "../testing/fake/sqlDb";
import { BRAKE_READ_MS, createLedger } from "./ledger";
import type { RelayDeps } from "./deps";
import type { RelayDb, RelayStatement } from "./storage";

const T0 = Date.UTC(2026, 11, 2, 12);
const BRAKE_READ = /^SELECT b\.step/;

/** The relay's database, whose brake reads run at arrival and answer only when the test releases them. */
async function heldReads() {
  const inner = await sqlDb();
  const waiting: (() => void)[] = [];
  const held = (statement: RelayStatement): RelayStatement => ({
    bind: (...values) => held(statement.bind(...values)),
    all: async <T>() => {
      const result = await statement.all<T>();
      return new Promise<typeof result>((resolve) => waiting.push(() => resolve(result)));
    },
    run: () => statement.run(),
  });
  const db: RelayDb = { prepare: (sql) => (BRAKE_READ.test(sql) ? held(inner.prepare(sql)) : inner.prepare(sql)), batch: (s) => inner.batch(s) };
  return { db, waiting, sql: (sql: string) => inner.prepare(sql).run() };
}

const ticks = async () => {
  for (let i = 0; i < 3; i++) await new Promise((resolve) => setImmediate(resolve));
};

describe("the brake an isolate holds", () => {
  it("keeps a raise made while a brake read was on its way, which answers the row from before it", async () => {
    const { db, waiting } = await heldReads();
    const now = T0;
    const ledger = createLedger({ db, clock: { now: () => now }, log: () => undefined, alert: () => undefined } as unknown as RelayDeps);
    const reading = ledger.current();
    await ticks();
    expect(waiting).toHaveLength(1);
    expect(await ledger.raise(3, "requests", T0 + 3_600_000)).toBe(true);
    waiting.splice(0).forEach((release) => release());
    await reading;
    expect((await ledger.current()).step).toBe(3);
  });

  it("takes the row as it is when nothing was raised meanwhile, a lowered one too", async () => {
    const { db, waiting, sql } = await heldReads();
    let now = T0;
    const ledger = createLedger({ db, clock: { now: () => now }, log: () => undefined, alert: () => undefined } as unknown as RelayDeps);
    await sql(`UPDATE relay_brake SET step = 2, until = ${T0 + 3_600_000}, reasons = 'classA' WHERE id = 1`);
    const first = ledger.current();
    await ticks();
    waiting.splice(0).forEach((release) => release());
    expect((await first).step).toBe(2);
    await sql("UPDATE relay_brake SET step = 0, until = 0, reasons = '' WHERE id = 1");
    now += BRAKE_READ_MS;
    const second = ledger.current();
    await ticks();
    waiting.splice(0).forEach((release) => release());
    expect((await second).step).toBe(0);
  });
});
