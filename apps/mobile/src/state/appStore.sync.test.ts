import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeStateFile, STATE_FILE, type SyncRow } from "@studium-autopilot/core";
import { memoryCloud } from "../services/sync/memoryCloud";
import type { AppStoreHandle } from "./appStore";
import { held, learn, openDevice, testClock, type Device } from "./testing/syncDevices";
import { until } from "./testing/until";

/** Monday 16 November 2026, 14:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;

const open: AppStoreHandle[] = [];
const track = (device: Device): Device => {
  open.push(device.store);
  return device;
};
// Scheduled syncs (3 s after a write, 1 s after another device's change) run only when a test moves the timers.
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  while (open.length) await open.pop()?.close();
  vi.useRealTimers();
});

const studyOf = (store: AppStoreHandle) => {
  const snap = store.getSnapshot();
  return {
    onboarded: snap.onboarded,
    profile: snap.study.profile,
    modules: snap.study.modules,
    todos: snap.todos,
    decks: snap.learning.decks,
  };
};

describe("two devices of one student", () => {
  it("end up with the same data after edits on both, offline ones, deletes, ratings and an undo on each", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.ready;
    await phone.store.actions.study.completeOnboarding({
      studyStart: "WS 2025/26",
      track: { id: "economics", of: "ecoba-po2023" },
    });
    await phone.store.actions.study.addTodo({ text: "Übungsblatt 3 abgeben" });
    await phone.store.actions.study.setModuleState("B110", { status: "passed", grade: 1.7 });
    const deck = await phone.store.actions.learning.addDeck({ title: "Makro", moduleCode: null });
    for (const front of ["BIP", "Inflation", "Zins"])
      await phone.store.actions.learning.addNote(deck, { kind: "basic", front, back: `${front}?` });
    await learn(phone.store, deck, [3, 1], 1);
    await phone.store.sync();

    // The iPad, installed now, takes everything before its first start, which it skips.
    let ipadOnline = true;
    clock.advance(MIN);
    const ipad = track(openDevice(clock, cloud, { online: () => ipadOnline }));
    await ipad.store.ready;
    expect(studyOf(ipad.store)).toEqual(studyOf(phone.store));

    // Offline on the iPad: a to-do, the phone's to-do deleted, ratings and an undo.
    ipadOnline = false;
    clock.advance(MIN);
    const phoneTodo = phone.store.getSnapshot().todos[0]!.id;
    await ipad.store.actions.study.addTodo({ text: "Bibliothek" });
    await ipad.store.actions.study.deleteTodo(phoneTodo);
    await learn(ipad.store, deck, [4, 2, 3], 1);
    await ipad.store.sync();
    expect(ipad.store.getSnapshot().settings.sync.problem).toBe("unavailable");
    // Meanwhile on the phone: the deleted to-do ticked, before the deletion's stamp, so the deletion wins; a grade changed after.
    await phone.store.actions.study.setTodoDone(phoneTodo, true);
    clock.advance(MIN);
    await phone.store.actions.study.setModuleState("B110", { status: "passed", grade: 1.3 });
    await learn(phone.store, deck, [3], 0);
    await phone.store.sync();

    ipadOnline = true;
    await ipad.store.sync();
    await phone.store.sync();
    const [onPhone, onIpad] = [await held(phone.env), await held(ipad.env)];
    expect(onIpad).toEqual(onPhone);
    expect(studyOf(ipad.store)).toEqual(studyOf(phone.store));
    expect(phone.store.getSnapshot().todos.map((todo) => todo.text)).toEqual(["Bibliothek"]);
    expect(phone.store.getSnapshot().study.modules.find((m) => m.code === "B110")?.grade).toBe(1.3);
    // Every event of both devices is in both logs; a rating either undid is in neither review log.
    const kinds = onPhone.events.map((event) => event.kind);
    expect(new Set(onPhone.events.map((event) => event.id.split(":")[0])).size).toBe(2);
    expect(kinds.filter((kind) => kind === "undo")).toHaveLength(2);
    expect(onPhone.reviews).toHaveLength(kinds.filter((kind) => kind === "rate").length - 2);
    expect(ipad.store.getSnapshot().settings.sync).toMatchObject({ on: true, problem: null, lastSyncAt: T0 + 3 * MIN });

    // A third device, installed later, restores all of it and skips its first start.
    clock.advance(MIN);
    const mac = track(openDevice(clock, cloud));
    await mac.store.ready;
    expect(mac.store.getSnapshot().onboarded).toBe(true);
    expect(studyOf(mac.store)).toEqual(studyOf(phone.store));
    expect({ ...(await held(mac.env)) }).toEqual(onPhone);
  });

  it("does nothing in a binary without the iCloud module: no sync, no switch, nothing breaks", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.sync();
    const before = new Map(cloud.files);
    const old = track(openDevice(clock, null));
    await old.store.ready;
    expect(old.store.getSnapshot().onboarded).toBe(false);
    expect(old.store.getSnapshot().settings.sync).toEqual({
      supported: false,
      on: true,
      running: false,
      lastSyncAt: null,
      problem: null,
    });
    await old.store.actions.study.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    await old.store.actions.study.addTodo({ text: "Nur hier" });
    await old.store.actions.settings.setSync(true);
    await old.store.sync();
    await old.store.foreground();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(cloud.files).toEqual(before);
    expect(old.env.errors).toEqual([]);
  });

  it("writes a change a few seconds later on its own, and reads another device's soon after it was written", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    const ipad = track(openDevice(clock, cloud));
    // The syncs of both launches are done: from here on only the scheduled ones run.
    await Promise.all([phone.store.sync(), ipad.store.sync()]);
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(cloud.files.size).toBe(0);
    // A second write moves the wait: both go out in one write.
    await phone.store.actions.study.addTodo({ text: "Mensa-Karte aufladen" });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(cloud.files.size).toBe(0);
    await vi.advanceTimersByTimeAsync(1_500);
    await until(() => expect([...cloud.files.keys()].filter((path) => path.endsWith("/state.json"))).toHaveLength(1));
    // The iPad hears the change and merges it a second later, without being asked.
    await until(() =>
      expect(ipad.store.getSnapshot().todos.map((todo) => todo.text)).toEqual(["Mensa-Karte aufladen"]),
    );
    expect(ipad.store.getSnapshot().onboarded).toBe(true);
  });

  it("writes a change waiting for its sync at once when the app goes to the background", async () => {
    const cloud = memoryCloud();
    const phone = track(openDevice(testClock(T0), cloud));
    await phone.store.sync();
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.actions.study.addTodo({ text: "Mensa-Karte aufladen" });
    expect(cloud.files.size).toBe(0);
    // iOS may not run the app again for a while: the write doesn't wait for its 3 s.
    await phone.store.background();
    expect([...cloud.files.keys()].filter((path) => path.endsWith("/state.json"))).toHaveLength(1);
  });

  it("plans an open learning session again when another device's rating arrives", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    const deck = await phone.store.actions.learning.addDeck({ title: "Makro", moduleCode: null });
    for (const front of ["BIP", "Inflation"])
      await phone.store.actions.learning.addNote(deck, { kind: "basic", front, back: `${front}?` });
    await phone.store.sync();
    const ipad = track(openDevice(clock, cloud));
    await ipad.store.ready;
    const session = await phone.store.actions.learning.startLearning({ deckId: deck });
    const first = session.getSnapshot().card?.cardId;
    // The student answers that card on the iPad too, Easy: it isn't due again today.
    const there = await ipad.store.actions.learning.startLearning({ deckId: deck });
    expect(there.getSnapshot().card?.cardId).toBe(first);
    await there.answer(4, 4000);
    there.close();
    await ipad.store.sync();
    await phone.store.sync();
    await until(() => expect(session.getSnapshot().card?.cardId).not.toBe(first));
    expect(session.getSnapshot().card).not.toBeNull();
    session.close();
  });

  it("syncs once after a burst of another device's changes, and never because of its own uploads", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.sync();
    await phone.store.actions.study.addTodo({ text: "Mensa-Karte aufladen" });
    await vi.advanceTimersByTimeAsync(3_000);
    await until(() => expect(cloud.files.size).toBe(1));
    const listed = phone.listings();
    // iCloud reports the phone's own upload (here once; while one runs, about once a second): nothing to read in it.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(phone.listings()).toBe(listed);

    const todo = (text: string, t: number): SyncRow => ({
      kind: "todo",
      key: "pad1",
      value: JSON.stringify({ id: "pad1", text, done: false, position: 1 }),
      t,
      device: "dPad",
      deleted: false,
    });
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [todo("Auf dem iPad notiert", T0 + MIN)]).text);
    await vi.advanceTimersByTimeAsync(500);
    cloud.put("dPad", STATE_FILE, encodeStateFile("dPad", [todo("Auf dem iPad geändert", T0 + 2 * MIN)]).text);
    await vi.advanceTimersByTimeAsync(900);
    expect(phone.listings()).toBe(listed);
    await vi.advanceTimersByTimeAsync(200);
    await until(() =>
      expect(
        phone.store
          .getSnapshot()
          .todos.map((one) => one.text)
          .sort(),
      ).toEqual(["Auf dem iPad geändert", "Mensa-Karte aufladen"]),
    );
    // The merge rewrote the phone's own file; that upload brought no further sync either.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(phone.listings()).toBe(listed + 1);
  });

  it("does not let an older bundle's unfinished whole-row profile in state.json overwrite local provisional first-start answers", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    // An older bundle started onboarding and wrote a whole-row profile with onboarded: false at a real timestamp into state.json.
    const olderWhole: SyncRow = {
      kind: "profile",
      key: "profile",
      value: JSON.stringify({
        programme: "ecoba-po2023",
        studyStart: null,
        track: "open",
        leaveSemesters: [],
        onboarded: false,
      }),
      t: T0,
      device: "dOlderBundle",
      deleted: false,
    };
    cloud.put("dOlderBundle", STATE_FILE, encodeStateFile("dOlderBundle", [olderWhole]).text);

    clock.advance(MIN);
    const phone = track(openDevice(clock, cloud));
    await phone.store.ready;
    // The student answers the first start provisionally on the updated bundle.
    await phone.store.actions.study.answerFirstStart({ programme: "msc-economics-po2023", firstName: "Lina" });
    expect(phone.store.getSnapshot().study.profile).toMatchObject({
      programme: "msc-economics-po2023",
      firstName: "Lina",
    });

    // A sync round-trip re-reading or merging against the older state.json must not resurrect the old unfinished whole-row.
    cloud.put("dOlderBundle", STATE_FILE, encodeStateFile("dOlderBundle", [{ ...olderWhole, t: T0 + 2 * MIN }]).text);
    await phone.store.sync();
    expect(phone.store.getSnapshot().study.profile).toMatchObject({
      programme: "msc-economics-po2023",
      firstName: "Lina",
    });
    expect(phone.store.getSnapshot().onboarded).toBe(false);
  });
});
