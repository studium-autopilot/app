/**
 * Two of the student's devices open side by side through the relay (a phone and a PC, no iCloud): a change on one is on the other
 * in seconds, without a tap, and what was missed while a line was down or the app away comes with the next contact.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CANTEENS } from "@studium-autopilot/uni";
import { memoryCloud } from "../services/sync/memoryCloud";
import { relayWorld } from "../services/relay/testing/relayWorld";
import { closeAll, fakeTimers, pass, sideDevice, type Side } from "./testing/sideBySide";
import { held, learn } from "./testing/syncDevices";

beforeEach(fakeTimers);
afterEach(closeAll);

const todos = (side: Side) => side.store.getSnapshot().todos.map((todo) => `${todo.done ? "x" : "-"} ${todo.text}`);

async function sideBySide() {
  const world = await relayWorld();
  const phone = await sideDevice(world, 11);
  await phone.store.ready;
  await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await phone.store.sync();
  const pc = await sideDevice(world, 37);
  await pc.store.ready;
  await pass(world, 3_000);
  return { world, phone, pc };
}

describe("two devices open side by side", () => {
  it("show each other's changes within seconds, both ways, and settle without a word more", async () => {
    const { world, phone, pc } = await sideBySide();
    await phone.store.actions.study.addTodo({ text: "Übungsblatt" });
    await pass(world, 4_000);
    expect(todos(pc)).toEqual(["- Übungsblatt"]);
    await pc.store.actions.study.setTodoDone(pc.store.getSnapshot().todos[0]!.id, true);
    await pass(world, 4_000);
    expect(todos(phone)).toEqual(["x Übungsblatt"]);
    phone.sent();
    pc.sent();
    await pass(world, 10 * 60_000);
    expect([phone.sent(), pc.sent()]).toEqual([[], []]);
  }, 60_000);

  it("keep both edits of one to-do made at the same moment", async () => {
    const { world, phone, pc } = await sideBySide();
    await phone.store.actions.study.setEventState("ev", { done: true });
    await pc.store.actions.study.setEventState("ev", { note: "Raum 5" });
    await pass(world, 10_000);
    for (const side of [phone, pc])
      expect(side.store.getSnapshot().study.eventStates.find((one) => one.eventId === "ev")).toMatchObject({
        done: true,
        note: "Raum 5",
      });
  }, 60_000);

  it("show the canteen picked last on either", async () => {
    const { world, phone, pc } = await sideBySide();
    const other = CANTEENS.find((one) => one.id !== pc.store.getSnapshot().mensa.canteen)!;
    await phone.store.actions.mensa.chooseCanteen(other.id);
    await pass(world, 4_000);
    expect(pc.store.getSnapshot().mensa.canteen).toBe(other.id);
  }, 60_000);

  it("hand over what waits as soon as the other device opens, not a minute later", async () => {
    const { world, phone, pc } = await sideBySide();
    pc.front = false;
    await pc.store.background();
    await pass(world, 1_000);
    phone.sent();
    await phone.store.actions.study.addTodo({ text: "Unterwegs" });
    await pass(world, 5_000);
    // Alone, the phone waits: nobody looks.
    expect(phone.sent()).toEqual([]);
    pc.front = true;
    await pc.store.foreground();
    await pass(world, 3_000);
    expect(todos(pc)).toEqual(["- Unterwegs"]);
  }, 60_000);

  it("catch up after a broken line, and after being offline, without a tap", async () => {
    const { world, phone, pc } = await sideBySide();
    world.fake.live.drop();
    await phone.store.actions.study.addTodo({ text: "Während die Leitung weg war" });
    await pass(world, 6_000);
    expect(todos(pc)).toHaveLength(1);
    pc.online = false;
    world.fake.live.drop();
    await pc.store.actions.study.addTodo({ text: "Offline am PC" });
    await phone.store.actions.study.addTodo({ text: "Inzwischen am Handy" });
    await pass(world, 90_000);
    pc.online = true;
    await pass(world, 90_000);
    expect(todos(pc)).toHaveLength(3);
    expect(todos(phone)).toEqual(todos(pc));
  }, 60_000);

  it("stay inside the day's uploads while the student learns for an hour with both open", async () => {
    const { world, phone, pc } = await sideBySide();
    const deck = await phone.store.actions.learning.addDeck({ title: "Makro", moduleCode: null });
    for (let i = 0; i < 40; i++)
      await phone.store.actions.learning.addNote(deck, { kind: "basic", front: `F${i}`, back: "A" });
    await pass(world, 10_000);
    phone.sent();
    for (let i = 0; i < 180; i++) {
      await learn(phone.store, deck, [3]);
      await phone.store.actions.study.setEventState("ev", { note: `Karte ${i}` });
      await pass(world, 20_000);
    }
    expect(phone.sent().filter((method) => method === "PUT").length).toBeLessThanOrEqual(50);
    expect(phone.store.getSnapshot().settings.relay.problem).toBeNull();
    // The last of it comes by itself, once the longest wait for a batch is over.
    await pass(world, 5 * 60_000 + 10_000);
    const { eventStates } = pc.store.getSnapshot().study;
    expect(eventStates.find((state) => state.eventId === "ev")?.note).toBe("Karte 179");
    expect(pc.store.getSnapshot().learning.decks.map((one) => one.deck.title)).toEqual(["Makro"]);
  }, 120_000);
});

describe("a PC that was offline for an hour", () => {
  it("has its live line again as soon as the relay answers, not after the longest wait", async () => {
    const { world, phone, pc } = await sideBySide();
    pc.online = false;
    world.fake.live.drop();
    await pass(world, 60 * 60_000);
    pc.online = true;
    // Its next look finds the relay; from then on it hears each change in seconds.
    await pass(world, 11 * 60_000);
    await phone.store.actions.study.addTodo({ text: "Wieder da" });
    await pass(world, 6_000);
    expect(todos(pc)).toEqual(["- Wieder da"]);
  }, 120_000);
});

describe("an iPad in iCloud and a PC on the relay, with a phone on both", () => {
  it("brings every rating across although nothing else changes, also those within an hour of the last", async () => {
    const world = await relayWorld();
    const cloud = memoryCloud();
    const phone = await sideDevice(world, 11, { cloud });
    await phone.store.ready;
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    const deck = await phone.store.actions.learning.addDeck({ title: "Mikro", moduleCode: null });
    for (const front of ["F1", "F2"])
      await phone.store.actions.learning.addNote(deck, { kind: "basic", front, back: "A" });
    await phone.store.sync();
    const ipad = await sideDevice(world, 37, { relay: false, cloud });
    const pc = await sideDevice(world, 59);
    await Promise.all([ipad.store.ready, pc.store.ready]);
    await pass(world, 5_000);
    const onPc = async () => (await held(pc.env)).events.length;
    await learn(ipad.store, deck, [3]);
    await pass(world, 15_000);
    expect(await onPc()).toBe(1);
    await pass(world, 2 * 60_000);
    await learn(ipad.store, deck, [3]);
    await pass(world, 62 * 60_000);
    expect(await onPc()).toBe(2);
  }, 120_000);
});

describe("a phone whose network lets no WebSocket through", () => {
  it("still finds the other device's change by itself within about a minute", async () => {
    const { world, phone, pc } = await sideBySide();
    world.fake.connectLive = async () => ({ status: 404, end: null });
    world.fake.live.drop();
    await pass(world, 2_000);
    await phone.store.actions.study.addTodo({ text: "Ohne Leitung" });
    await phone.store.background();
    await pass(world, 70_000);
    expect(todos(pc)).toEqual(["- Ohne Leitung"]);
  }, 60_000);
});
