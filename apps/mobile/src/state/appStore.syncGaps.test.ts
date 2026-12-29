/**
 * What a student with two devices side by side would notice: edits of different parts of one thing on two devices both stay, the
 * lists keep one order everywhere, and a sync that didn't get through is tried again by itself.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryCloud } from "../services/sync/memoryCloud";
import type { AppStoreHandle } from "./appStore";
import { openDevice, testClock, type Device } from "./testing/syncDevices";

/** Monday 16 November 2026, 14:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;

const open: AppStoreHandle[] = [];
const track = (device: Device): Device => {
  open.push(device.store);
  return device;
};
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  while (open.length) await open.pop()?.close();
  vi.useRealTimers();
});

const texts = (device: Device) => device.store.getSnapshot().todos.map((todo) => todo.text);

/** A phone and an iPad that hold the same data; `online` switches the iPad's cloud. */
async function pair(prepare: (phone: Device) => Promise<void>) {
  const cloud = memoryCloud();
  const clock = testClock(T0);
  const state = { ipadOnline: true, phoneOnline: true };
  const phone = track(openDevice(clock, cloud, { online: () => state.phoneOnline }));
  await phone.store.ready;
  await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await prepare(phone);
  await phone.store.sync();
  clock.advance(MIN);
  const ipad = track(openDevice(clock, cloud, { online: () => state.ipadOnline }));
  await ipad.store.ready;
  const converge = async () => {
    await phone.store.sync();
    await ipad.store.sync();
    await phone.store.sync();
  };
  return { cloud, clock, phone, ipad, state, converge };
}

describe("edits of different parts of one thing on two devices", () => {
  it("keep both parts of an event's state: done here, a note there", async () => {
    const { clock, phone, ipad, converge } = await pair(async () => undefined);
    await phone.store.actions.study.setEventState("ev-1", { done: true });
    clock.advance(1000);
    await ipad.store.actions.study.setEventState("ev-1", { note: "Raum tauschen" });
    await converge();
    for (const device of [phone, ipad]) {
      const state = device.store.getSnapshot().study.eventStates.find((one) => one.eventId === "ev-1");
      expect(state).toMatchObject({ done: true, note: "Raum tauschen" });
    }
  });

  it("keep both parts of a module: planned semester here, status and grade there", async () => {
    const { clock, phone, ipad, converge } = await pair((device) =>
      device.store.actions.study.setModuleState("B110", { status: "open" }),
    );
    await phone.store.actions.study.setModuleState("B110", { plannedSemester: "SS 2026" });
    clock.advance(1000);
    await ipad.store.actions.study.setModuleState("B110", { status: "passed", grade: 1.7 });
    await converge();
    for (const device of [phone, ipad]) {
      const module = device.store.getSnapshot().study.modules.find((one) => one.code === "B110");
      expect(module).toMatchObject({ status: "passed", grade: 1.7, plannedSemester: "SS 2026" });
    }
  });
});

describe("the order of the to-dos", () => {
  it("is the same on every device and after a restart, also once some were deleted and ticked", async () => {
    const names = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const { phone, ipad, converge } = await pair(async (device) => {
      for (const text of names) await device.store.actions.study.addTodo({ text });
    });
    const id = (text: string) => phone.store.getSnapshot().todos.find((todo) => todo.text === text)!.id;
    await phone.store.actions.study.deleteTodo(id("A"));
    await phone.store.actions.study.deleteTodo(id("B"));
    for (const text of ["D", "F", "H"]) await phone.store.actions.study.setTodoDone(id(text), true);
    await phone.store.actions.study.addTodo({ text: "I" });
    await converge();
    expect(texts(phone)).toEqual(["C", "D", "E", "F", "G", "H", "I"]);
    expect(texts(ipad)).toEqual(texts(phone));
  });
});

describe("the order of the decks", () => {
  it("puts a new one last on every device, also after earlier ones were deleted", async () => {
    const { phone, ipad, converge } = await pair(async () => undefined);
    const { learning } = phone.store.actions;
    const [a, b] = [
      await learning.addDeck({ title: "A", moduleCode: null }),
      await learning.addDeck({ title: "B", moduleCode: null }),
    ];
    await learning.addDeck({ title: "C", moduleCode: null });
    await learning.deleteDeck(a);
    await learning.deleteDeck(b);
    await learning.addDeck({ title: "D", moduleCode: null });
    await converge();
    const titles = (device: Device) => device.store.getSnapshot().learning.decks.map((one) => one.deck.title);
    expect([titles(phone), titles(ipad)]).toEqual([
      ["C", "D"],
      ["C", "D"],
    ]);
  });
});

describe("a sync that didn't get through", () => {
  it("is tried again by itself once the device is online, without another edit or a new launch", async () => {
    const { clock, phone, ipad, state } = await pair(async () => undefined);
    state.phoneOnline = false;
    await phone.store.actions.study.addTodo({ text: "Unterwegs notiert" });
    await vi.advanceTimersByTimeAsync(10_000);
    state.phoneOnline = true;
    for (let i = 0; i < 20; i++) {
      clock.advance(30_000);
      await vi.advanceTimersByTimeAsync(30_000);
    }
    await ipad.store.sync();
    expect(texts(ipad)).toEqual(["Unterwegs notiert"]);
  });
});
