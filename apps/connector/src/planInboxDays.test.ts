/**
 * The plan inbox over days and weeks on D1 (`d1PlanInbox.ts`): what a link keeps on disk when the daily janitor never runs (a day
 * whose writes are used up before it does, Residual risks), and the day of the link's write count, which only moves forward.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PlanRecord } from "@studium-autopilot/connector";
import { MAX_PLAN_ENTRIES, MAX_SEALED_PLAN_BYTES } from "@studium-autopilot/connector/client";
import { d1PlanInbox } from "./d1PlanInbox";
import type { D1Database } from "./d1Store";
import { appCall, testDatabase, testServer, type TestServer, type TestStudent } from "./testing";
import { outcome, planStudent, refreshed, tick, writePlan } from "./testingPlan";

let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, dispose } = await testDatabase()));
afterAll(() => dispose());

let server: TestServer;
beforeEach(() => {
  server = testServer(raw);
});

const DAY_MS = 86_400_000;
const onDisk = async (linkId: string) =>
  (await raw.prepare("SELECT COUNT(*) AS rows, COALESCE(SUM(sealed_bytes), 0) AS bytes FROM plan_inbox WHERE link_id = ?").bind(linkId).first()) as { rows: number; bytes: number };

describe("without the janitor", () => {
  it("a link that writes to the caps every week for 4 weeks keeps at most the caps' worth on disk", async () => {
    let one: TestStudent = await planStudent(server);
    const kept: { rows: number; bytes: number }[] = [];
    for (let week = 0; week < 4; week++) {
      const answers: string[] = [];
      for (let i = 0; answers.at(-1) !== "changes_waiting"; i++) answers.push(outcome(await writePlan(server, one, tick(week * 10 + i))));
      expect(answers.filter((answer) => answer === "queued"), `week ${week + 1}`).toHaveLength(MAX_PLAN_ENTRIES);
      kept.push(await onDisk(one.link.id));
      // A week on: the changes ran out unapplied, the app checked in, the client refreshed; no janitor ran.
      server.advance(7 * DAY_MS);
      expect((await appCall(server, one.link, "POST", "/v1/snapshot/checked")).status).toBe(200);
      one = await refreshed(server, one);
    }
    for (const week of kept) {
      expect(week.rows).toBeLessThanOrEqual(MAX_PLAN_ENTRIES);
      expect(week.bytes).toBeLessThanOrEqual(MAX_SEALED_PLAN_BYTES);
    }
  }, 120_000);
});

describe("the day of the link's write count", () => {
  const change = (who: TestStudent, id: string, now: number): PlanRecord => ({ id, linkId: who.link.id, grantId: who.grant, sentAt: now, expiresAt: now + 7 * DAY_MS, sealed: new Uint8Array(64).fill(1) });
  const rules = (now: number, day: string) => ({ now, day, perDay: 50, maxEntries: 5, maxBytes: MAX_SEALED_PLAN_BYTES });
  const counted = async (linkId: string) => raw.prepare("SELECT plan_day, plan_changes_today FROM links WHERE id = ?").bind(linkId).first();

  it("never moves back: a write stamped before midnight that commits after one of the new day is refused and leaves the count", async () => {
    const plans = d1PlanInbox(raw);
    const one = await planStudent(server);
    const now = server.now();
    expect(await plans.put(change(one, "plan-tuesday", now), rules(now, "2026-11-17"))).toBe(true);
    expect(await plans.put(change(one, "plan-monday", now), rules(now, "2026-11-16"))).toBe(false);
    expect(await counted(one.link.id)).toEqual({ plan_day: "2026-11-17", plan_changes_today: 1 });
    expect(await plans.put(change(one, "plan-tuesday-2", now), rules(now, "2026-11-17"))).toBe(true);
    expect(await counted(one.link.id)).toEqual({ plan_day: "2026-11-17", plan_changes_today: 2 });
    expect(await plans.put(change(one, "plan-wednesday", now), rules(now, "2026-11-18"))).toBe(true);
    expect(await counted(one.link.id)).toEqual({ plan_day: "2026-11-18", plan_changes_today: 1 });
  });
});
