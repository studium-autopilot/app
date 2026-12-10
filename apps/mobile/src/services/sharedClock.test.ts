import { afterEach, describe, expect, it } from "vitest";
import { publishedCalendar, type Clock } from "@studium-autopilot/core";
import { allEvents, insertEvent } from "../data/learningRepo";
import { migrate } from "../data/migrations";
import { openNodeDb } from "../data/testing/nodeDb";
import { syncedTx } from "../data/testing/syncedTx";
import { addDeck, addNote } from "./cardActions";
import { cardAction, rateCard } from "./learningLog";
import { openRuntime } from "./openRuntime";
import type { Runtime } from "./runtime";
import * as study from "./studyActions";
import { memoryCloud } from "./sync/memoryCloud";
import { runSync } from "./sync/runSync";
import { closeRuntime, raceDevice } from "./sync/testing/hookedRuntime";
import { createTestEnvironment } from "./testing/nodeDeps";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const clock: Clock = { now: () => T0 };

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) {
    await rt.search.close();
    await rt.db.close();
  }
});

describe("one clock for rows and learning events", () => {
  it("stamps a row after an event another device stamped ahead of this device's time", async () => {
    const env = createTestEnvironment();
    const db = openNodeDb(env.dbPath);
    await migrate(db);
    await insertEvent(syncedTx(db), { id: "dIpad:0", device: "dIpad", seq: 0, t: T0 + 5 * MIN, kind: "bury", cardId: "k1" }, "dIpad");
    await db.close();
    const rt = await openRuntime(env.deps(clock), publishedCalendar(), () => undefined);
    runtimes.push(rt);
    expect(rt.stamper.next(syncedTx(rt.db)).at).toBeGreaterThan(T0 + 5 * MIN);
  });

  it("stamps an event after a row merged from another device, and a row after that event", async () => {
    const env = createTestEnvironment();
    const writes: string[] = [];
    const rt = await openRuntime(env.deps(clock), publishedCalendar(), () => undefined, () => void writes.push("wrote"));
    runtimes.push(rt);
    rt.stamper.observe(T0 + 3 * MIN);
    await cardAction(rt, "k1", "bury");
    const event = await rt.db.get<{ t: number }>("SELECT t FROM learning_event");
    expect(event?.t).toBeGreaterThan(T0 + 3 * MIN);
    await study.addTodo(rt, { text: "Danach notiert" });
    const row = await rt.db.get<{ t: number }>("SELECT updated_at AS t FROM user_row WHERE kind = 'todo'");
    expect(row?.t).toBeGreaterThan(event?.t ?? Infinity);
    // Both writes asked for a sync.
    expect(writes).toEqual(["wrote", "wrote"]);
  });

  it.each([
    ["a row", (rt: Runtime) => study.addTodo(rt, { text: "vom iPad" })],
    ["a rating", (rt: Runtime) => rateCard(rt, rt.learning.notes[0]?.id ?? "", 1, 4000)],
  ])("moves this device's times no further than the skew cap for a device whose clock is a day ahead, after %s, also after a restart", async (_, write) => {
    const DAY = 24 * 60 * MIN;
    const cloud = memoryCloud();
    const phone = await raceDevice(11, clock);
    const ipad = await raceDevice(29, { now: () => T0 + DAY });
    runtimes.push(ipad.rt);
    const deck = await addDeck(phone.rt, { title: "Makro", moduleCode: null });
    await addNote(phone.rt, deck, { kind: "basic", front: "BIP", back: "?" });
    await runSync(phone.rt, cloud.backend());
    await runSync(ipad.rt, cloud.backend());
    await write(ipad.rt);
    await runSync(ipad.rt, cloud.backend());
    await runSync(phone.rt, cloud.backend());
    const card = phone.rt.learning.notes[0]?.id ?? "";
    const timeOf = async (rt: Runtime, id: string) => (await allEvents(rt.db)).find((event) => event.id === id)?.t;

    const first = await rateCard(phone.rt, card, 3, 4000);
    expect(await timeOf(phone.rt, first.eventId)).toBeLessThanOrEqual(T0 + 10 * MIN + 10);
    expect(phone.rt.stamper.next(syncedTx(phone.rt.db)).at).toBeLessThanOrEqual(T0 + 10 * MIN + 10);

    // The app restarts: the iPad's write a day ahead is in the database now.
    await closeRuntime(phone.rt);
    const again = await raceDevice(11, clock, phone.env);
    runtimes.push(again.rt);
    const second = await rateCard(again.rt, card, 3, 4000);
    expect(await timeOf(again.rt, second.eventId)).toBeLessThanOrEqual(T0 + 10 * MIN + 10);
    expect(again.rt.stamper.next(syncedTx(again.rt.db)).at).toBeLessThanOrEqual(T0 + 10 * MIN + 10);
  });
});
