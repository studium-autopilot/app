/**
 * The plan inbox's caps under writes at once (`d1PlanInbox.ts`): each holds in the statement that writes, not only in the state a
 * request read first. Fifty writes at once all read before most of them write, so without the caps in the statement more than
 * one would go in. One test forces the worst order: two writes both read four waiting, the first writes, and only then does the
 * second, whose write must be refused and whose second read must answer `changes_waiting`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { berlinToday } from "@studium-autopilot/core";
import { d1Store, type D1Database, type D1Statement } from "./d1Store";
import { metered } from "./testingAttacks";
import { secondConnection, testDatabase, testServer, type TestServer } from "./testing";
import { outcome, planShown, planStudent, tick, writePlan } from "./testingPlan";

let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, dispose } = await testDatabase()));
afterAll(() => dispose());

let meter: ReturnType<typeof metered>;
let server: TestServer;
beforeEach(() => {
  meter = metered(raw);
  server = testServer(raw, undefined, { store: d1Store(meter.db) });
});

const counted = async (linkId: string) =>
  (await raw.prepare("SELECT plan_changes_today AS today, (SELECT COUNT(*) FROM plan_inbox WHERE link_id = ?) AS waiting FROM links WHERE id = ?").bind(linkId, linkId).first()) as { today: number; waiting: number };
const tally = (outcomes: string[]) => Object.fromEntries([...new Set(outcomes)].sort().map((one) => [one, outcomes.filter((other) => other === one).length]));

/** D1 as two writes meet it at the worst moment: each reads the state and waits until the other has read it too; the first to write writes before the second does. */
function bothReadFirst(db: D1Database): D1Database {
  let reads = 0;
  let bothRead!: () => void;
  const read = new Promise<void>((resolve) => (bothRead = () => resolve()));
  let writes = 0;
  let firstWrote!: () => void;
  const wrote = new Promise<void>((resolve) => (firstWrote = () => resolve()));
  type Gated = D1Statement & { inner: D1Statement; sql: string };
  const gate = (inner: D1Statement, sql: string): Gated => ({
    inner,
    sql,
    bind: (...values) => gate(inner.bind(...values), sql),
    first: (async () => {
      const row = await inner.first();
      if (sql.includes("AS sent_today") && ++reads <= 2) {
        if (reads === 2) bothRead();
        await read;
      }
      return row;
    }) as D1Statement["first"],
    all: (() => inner.all()) as D1Statement["all"],
    run: () => inner.run(),
  });
  return {
    prepare: (sql) => gate(db.prepare(sql), sql),
    batch: async (statements) => {
      const gated = statements as Gated[];
      const inner = gated.map((one) => one.inner);
      if (!gated.some((one) => one.sql.includes("INSERT INTO plan_inbox"))) return db.batch(inner);
      const turn = ++writes;
      if (turn === 2) await wrote;
      const results = await db.batch(inner);
      if (turn === 1) firstWrote();
      return results;
    },
  };
}

describe("caps under writes at once", () => {
  it("50 writes at once with 4 waiting queue exactly 1; the other 49 answer changes_waiting and write nothing", async () => {
    const one = await planStudent(server);
    for (let i = 0; i < 4; i++) expect(outcome(await writePlan(server, one, tick(i)))).toBe("queued");
    const before = meter.totals.written;
    const answers = await Promise.all(Array.from({ length: 50 }, (_, i) => writePlan(server, one, tick(10 + i))));
    expect(tally(answers.map(outcome))).toEqual({ changes_waiting: 49, queued: 1 });
    expect(meter.totals.written - before).toBe(4);
    expect(await counted(one.link.id)).toEqual({ today: 5, waiting: 5 });
    expect(await planShown(server, one.link)).toHaveLength(5);
  });

  it("50 writes at once past the day's 49th queue exactly 1; the other 49 answer rate_limited", async () => {
    const one = await planStudent(server);
    await raw.prepare("UPDATE links SET plan_day = ?, plan_changes_today = 49 WHERE id = ?").bind(berlinToday({ now: () => server.now() }), one.link.id).run();
    const answers = await Promise.all(Array.from({ length: 50 }, (_, i) => writePlan(server, one, tick(i))));
    expect(tally(answers.map(outcome))).toEqual({ queued: 1, rate_limited: 49 });
    expect(await counted(one.link.id)).toEqual({ today: 50, waiting: 1 });
  });

  it("two connections that both read four waiting get one change in; the other's second read answers changes_waiting", async () => {
    const one = await planStudent(server);
    const two = await secondConnection(server, one);
    for (let i = 0; i < 4; i++) await writePlan(server, one, tick(i));
    const racing = testServer(raw, server.now(), { store: d1Store(bothReadFirst(raw)) });
    const answers = await Promise.all([one, two].map((who, i) => writePlan(racing, who, tick(20 + i))));
    expect(answers.map(outcome).sort()).toEqual(["changes_waiting", "queued"]);
    expect(await counted(one.link.id)).toEqual({ today: 5, waiting: 5 });
  });
});
