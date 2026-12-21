import { afterEach, describe, expect, it } from "vitest";
import { publishedCalendar, type Clock } from "@studium-autopilot/core";
import { saveDeviceValues } from "../data/deviceRepo";
import { allEvents, insertEvent } from "../data/learningRepo";
import { deleteTick, putModuleState, putTick, putTodo, weighed } from "../data/userRepo";
import { addDeck, addNote } from "./cardActions";
import { cardAction, rateCard } from "./learningLog";
import { openRuntime } from "./openRuntime";
import { mergeWrite, writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";
import { newDeviceId } from "./sync/deviceId";
import { memoryCloud } from "./sync/memoryCloud";
import { runSync } from "./sync/runSync";
import { closeRuntime, raceDevice } from "./sync/testing/hookedRuntime";
import { createTestEnvironment } from "./testing/nodeDeps";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

describe("a synced write", () => {
  it("can't run in a plain transaction: the writes of synced rows and the stamps take the one rowWrite.ts makes (typecheck)", () => {
    // The sixth review's probe, which passed both lint rules: a stamp and a module written from memory in a raw transaction,
    // which asked for no sync. Typecheck fails on an unused `@ts-expect-error`, so this holds only while both lines are errors.
    const probe = (rt: Runtime) =>
      rt.db.transaction(async (tx) => {
        // @ts-expect-error a plain transaction has no stamp to give
        const at = rt.stamper.next(tx);
        // @ts-expect-error nor can it write a synced row
        await putModuleState(tx, { code: "B110", status: "passed" }, at);
      });
    expect(probe).toBeTypeOf("function");
  });

  it("asks for a sync when it changed something, and not when it changed nothing", async () => {
    let asked = 0;
    const env = createTestEnvironment();
    const rt = await openRuntime(
      env.deps({ now: () => T0 }),
      publishedCalendar(),
      () => undefined,
      () => void asked++,
    );
    runtimes.push(rt);
    await writeRows(rt, async () => undefined);
    expect(asked).toBe(0);
    await writeRows(rt, (tx, at) => putTodo(tx, { id: "t1", text: "Heute notiert", done: false }, 0, at));
    expect(asked).toBe(1);
  });

  it("leaves a row housekeeping would write as it is (moving old ticks at each launch) with its stamp, and asks for no sync", async () => {
    let asked = 0;
    let now = T0;
    const env = createTestEnvironment();
    const rt = await openRuntime(
      env.deps({ now: () => now }),
      publishedCalendar(),
      () => undefined,
      () => void asked++,
    );
    runtimes.push(rt);
    const tick = { key: "B110:1", moduleCode: "B110", done: true };
    // The tick keeps who set it and when, as a move does.
    const kept = weighed({ origin: "student", at: T0 - MIN });
    const row = () =>
      rt.db.get(
        "SELECT value, deleted, updated_at, updated_by, origin, effective_at FROM user_row WHERE kind = 'tick'",
      );
    await writeRows(rt, (tx, at) => putTick(tx, tick, at, kept));
    const written = await row();
    now += MIN;
    await writeRows(rt, (tx, at) => putTick(tx, tick, at, kept));
    expect([await row(), asked]).toEqual([written, 1]);
    // A tombstone stays as it is too.
    await writeRows(rt, (tx, at) => deleteTick(tx, tick.key, at));
    const gone = await row();
    now += MIN;
    await writeRows(rt, (tx, at) => deleteTick(tx, tick.key, at));
    expect([await row(), asked]).toEqual([gone, 2]);
  });

  it("stamps a rating asked for while a merge ran after the events that merge brought, from a clock ahead too", async () => {
    let now = T0;
    const clock: Clock = { now: () => now };
    const cloud = memoryCloud();
    const phone = await raceDevice(11, clock);
    // The iPad's clock is five minutes ahead.
    const ipad = await raceDevice(29, { now: () => now + 5 * MIN });
    runtimes.push(phone.rt, ipad.rt);
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await addNote(phone.rt, deck, { kind: "basic", front: "BIP", back: "?" });
    await runSync(phone.rt, cloud.backend());
    await runSync(ipad.rt, cloud.backend());
    const card = phone.rt.learning.notes[0]?.id ?? "";
    now += MIN;
    const theirs = await rateCard(ipad.rt, card, 1, 4000);
    await runSync(ipad.rt, cloud.backend());
    // The student rates the card on the phone the moment the phone's sync merges the iPad's rating.
    let mine: ReturnType<typeof rateCard> | null = null;
    phone.hooks.onTransaction = () => void (mine = rateCard(phone.rt, card, 3, 4000));
    await runSync(phone.rt, cloud.backend());
    const { eventId } = await mine!;
    const times = new Map((await allEvents(phone.rt.db)).map((event) => [event.id, event.t]));
    expect(times.get(eventId)).toBeGreaterThan(times.get(theirs.eventId) ?? Infinity);
  });

  it("numbers two events asked for at once apart: each reads the log's number in its own transaction", async () => {
    const env = createTestEnvironment();
    const rt = await openRuntime(
      env.deps({ now: () => T0 }),
      publishedCalendar(),
      () => undefined,
      () => undefined,
    );
    runtimes.push(rt);
    await Promise.all([rateCard(rt, "c1", 3, 1_000), rateCard(rt, "c2", 3, 1_000), cardAction(rt, "c3", "suspend")]);
    const own = (await allEvents(rt.db)).filter((event) => event.device === rt.device.deviceId);
    expect(own.map((event) => event.seq).sort()).toEqual([0, 1, 2]);
  });

  it("writes an event under the id the database holds, not a copy in memory from before a rename", async () => {
    const env = createTestEnvironment();
    const rt = await openRuntime(
      env.deps({ now: () => T0 }),
      publishedCalendar(),
      () => undefined,
      () => undefined,
    );
    runtimes.push(rt);
    await rateCard(rt, "c1", 3, 1_000);
    const renamed = newDeviceId(rt);
    // A merge's rename, committed before this write: the copy in memory still holds the old id.
    await rt.db.transaction((tx) => saveDeviceValues(tx, { deviceId: renamed }));
    const { eventId } = await rateCard(rt, "c1", 3, 1_000);
    expect((await allEvents(rt.db)).find((event) => event.id === eventId)).toMatchObject({ device: renamed, seq: 0 });
  });

  it("stamps a card action after its card's latest event, one ahead past the skew cap too, without moving the clock that far", async () => {
    const env = createTestEnvironment();
    const rt = await openRuntime(
      env.deps({ now: () => T0 }),
      publishedCalendar(),
      () => undefined,
      () => undefined,
    );
    runtimes.push(rt);
    const ahead = T0 + DAY;
    // A rating of a device whose clock ran a day fast.
    await mergeWrite(rt, (tx) =>
      insertEvent(tx, {
        id: "dFast00000001:0.a1b2c3d4",
        device: "dFast00000001",
        seq: 0,
        t: ahead,
        kind: "rate",
        cardId: "c1",
        rating: 3,
        durationMs: 1_000,
      }),
    );
    await cardAction(rt, "c1", "suspend");
    const suspend = (await allEvents(rt.db)).find((event) => event.kind === "suspend");
    expect(suspend?.t).toBe(ahead + 1);
    expect(rt.learning.states.get("c1")?.suspended).toBe(true);
    expect(rt.stamper.last()).toBeLessThan(ahead);
    // A rating stays at the device's own time.
    await rateCard(rt, "c2", 3, 1_000);
    expect((await allEvents(rt.db)).find((event) => event.kind === "rate" && event.cardId === "c2")?.t).toBeLessThan(
      ahead,
    );
  });
});
