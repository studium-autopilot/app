/** The plan writer's rules over a plan inbox in memory that keeps the store's own (`testing.ts`). */
import { describe, expect, it } from "vitest";
import { berlinToUtc, type Clock } from "@studium-autopilot/core";
import { MAX_SEALED_PLAN_BYTES } from "../client/contract";
import type { PlanInboxStore } from "../store";
import { fixedClock, MONDAY_MS, TEST_LINK } from "../testing";
import type { PlanChange } from "./planChange";
import { PLAN_WRITES_PER_DAY } from "./planStore";
import { memoryPlanInbox, testPlanWriter } from "./testing";

const tick = (id: string): PlanChange => ({ v: 1, module: "S100", semester: "WS 2026/27", understood: [id] });
const DAY_MS = 86_400_000;

/** Ids of `length` random characters from a fixed sequence, which gzip can't shrink much. */
function randomIds(count: number, length: number, seed: number): string[] {
  let state = seed;
  const next = () => ((state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0), state >>> 8);
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const id = () => `${chars[next() % 26]}${Array.from({ length: length - 1 }, () => chars[next() % 36]).join("")}`;
  return Array.from({ length: count }, () => `${id()}/${id()}`);
}

function movable(start = MONDAY_MS): Clock & { set(ms: number): void } {
  let now = start;
  return { now: () => now, set: (ms) => (now = ms) };
}

describe("the plan writer", () => {
  it("queues, then answers unchanged for this grant's newest change, but writes another grant's same change", async () => {
    const inbox = memoryPlanInbox();
    const clock = fixedClock();
    const writer = testPlanWriter(clock, inbox.store);
    expect(await writer.write(tick("1"))).toMatchObject({ kind: "queued", waiting: 1, expiresAt: MONDAY_MS + 7 * DAY_MS });
    expect(await writer.write(tick("1"))).toMatchObject({ kind: "unchanged", waiting: 1 });
    expect(await testPlanWriter(clock, inbox.store, "grant-2").write(tick("1"))).toMatchObject({ kind: "queued", waiting: 2 });
    // Only the newest is compared: an older change sent again is a new step after the one between.
    await writer.write(tick("2"));
    expect(await writer.write(tick("1"))).toMatchObject({ kind: "queued", waiting: 4 });
    expect([inbox.calls.put, await writer.waiting()]).toEqual([4, 4]);
  });

  it(`is full at five waiting or ${MAX_SEALED_PLAN_BYTES} sealed bytes, counting only changes that haven't run out`, async () => {
    const inbox = memoryPlanInbox();
    const clock = movable();
    const writer = testPlanWriter(clock, inbox.store);
    for (const id of ["1", "2", "3", "4", "5"]) expect((await writer.write(tick(id))).kind).toBe("queued");
    expect(await writer.write(tick("6"))).toEqual({ kind: "full", waiting: 5 });
    clock.set(MONDAY_MS + 7 * DAY_MS);
    expect((await writer.write(tick("6"))).kind).toBe("queued");

    const bytes = memoryPlanInbox();
    const big = testPlanWriter(fixedClock(), bytes.store);
    const many = (seed: number): PlanChange => ({ v: 1, module: "S100", semester: "WS 2026/27", understood: randomIds(130, 5, seed) });
    expect((await big.write(many(1))).kind).toBe("queued");
    const sealed = bytes.entries[0]!.sealed.length;
    const second = await big.write(many(2));
    expect(second, `first ${sealed} bytes`).toEqual({ kind: "full", waiting: 1 });
    expect(sealed * 2).toBeGreaterThan(MAX_SEALED_PLAN_BYTES);
  });

  it("measures the waiting bytes as the store does, in sealed bytes: a change that fills the cap exactly is queued, one byte over is full", async () => {
    const measured = memoryPlanInbox();
    await testPlanWriter(fixedClock(), measured.store).write(tick("1"));
    const length = measured.entries[0]!.sealed.length;
    /** An inbox where another grant's change of `bytes` sealed bytes waits. */
    const waitingBeside = (bytes: number) => {
      const inbox = memoryPlanInbox();
      inbox.entries.push({ id: "other-change-0123456789", linkId: TEST_LINK, grantId: "grant-0", sentAt: MONDAY_MS, expiresAt: MONDAY_MS + DAY_MS, sealed: new Uint8Array(bytes) });
      return inbox;
    };
    const exact = waitingBeside(MAX_SEALED_PLAN_BYTES - length);
    expect(await testPlanWriter(fixedClock(), exact.store).write(tick("1"))).toMatchObject({ kind: "queued", waiting: 2 });
    // The writer refuses it itself; with another measure than the store's it would ask the store, be refused twice and say busy.
    const over = waitingBeside(MAX_SEALED_PLAN_BYTES - length + 1);
    expect([await testPlanWriter(fixedClock(), over.store).write(tick("1")), over.calls.put]).toEqual([{ kind: "full", waiting: 1 }, 0]);
  });

  it(`refuses the ${PLAN_WRITES_PER_DAY + 1}st write of a Berlin day until midnight`, async () => {
    const inbox = memoryPlanInbox();
    const clock = movable();
    const writer = testPlanWriter(clock, inbox.store);
    for (let n = 0; n < PLAN_WRITES_PER_DAY; n++) {
      expect((await writer.write(tick(`${n}`))).kind).toBe("queued");
      inbox.entries.length = 0;
    }
    const midnight = berlinToUtc("2026-11-17", 0);
    expect(await writer.write(tick("x"))).toEqual({ kind: "limited", retryAfter: Math.ceil((midnight - MONDAY_MS) / 1000) });
    clock.set(midnight);
    expect((await writer.write(tick("x"))).kind).toBe("queued");
  });

  it("answers ended for an ended grant or a link that is gone, and busy when the store refuses twice without a reason", async () => {
    const inbox = memoryPlanInbox();
    inbox.grant.live = false;
    expect(await testPlanWriter(fixedClock(), inbox.store).write(tick("1"))).toEqual({ kind: "ended" });
    const gone: PlanInboxStore = { ...memoryPlanInbox().store, state: async () => null };
    expect(await testPlanWriter(fixedClock(), gone).write(tick("1"))).toEqual({ kind: "ended" });
    let puts = 0;
    const racing: PlanInboxStore = { ...memoryPlanInbox().store, put: async () => (puts++, false) };
    expect([await testPlanWriter(fixedClock(), racing).write(tick("1")), puts]).toEqual([{ kind: "busy" }, 2]);
  });

  it("refuses a change that seals past the cap of one, without asking the store", async () => {
    const inbox = memoryPlanInbox();
    const change: PlanChange = { v: 1, module: "S100", semester: "WS 2026/27", understood: randomIds(200, 12, 3) };
    const written = await testPlanWriter(fixedClock(), inbox.store).write(change);
    expect(written.kind).toBe("tooLarge");
    expect(inbox.calls).toEqual({ state: 0, put: 0 });
  });
});
