import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { memoryCloud } from "../services/sync/memoryCloud";
import type { AppStoreHandle } from "./appStore";
import { openDevice, testClock, type Device } from "./testing/syncDevices";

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

const profileOf = (device: Device) => device.store.getSnapshot().study.profile;

describe("a first start on a new device before its first sync brought the student's data", () => {
  it("keeps the profile the other device had, also the fields the first start doesn't ask", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    await phone.store.actions.updateProfile({ firstName: "Alex", targetGrade: 1.5, leaveSemesters: ["SS 2026"] });
    await phone.store.sync();

    // The iPad's iCloud is slow: the phone's file doesn't come down in time, so the first start shows and is answered.
    clock.advance(MIN);
    let slow = true;
    const ipad = track(openDevice(clock, cloud, { pending: () => slow }));
    await ipad.store.ready;
    expect(ipad.store.getSnapshot().onboarded).toBe(false);
    await ipad.store.actions.answerFirstStart({ firstName: "A." });
    await ipad.store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    slow = false;
    await ipad.store.sync();
    await phone.store.sync();

    const kept = { firstName: "Alex", targetGrade: 1.5, leaveSemesters: ["SS 2026"], studyStart: "WS 2025/26", track: "economics" };
    expect(profileOf(phone)).toMatchObject(kept);
    expect(profileOf(ipad)).toMatchObject(kept);
    expect(ipad.store.getSnapshot().onboarded).toBe(true);
  });

  it("keeps the other device's profile when the student edits one field right after the new device's first start", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    await phone.store.actions.updateProfile({ firstName: "Alex", targetGrade: 1.5, leaveSemesters: ["SS 2026"] });
    await phone.store.sync();

    clock.advance(MIN);
    let slow = true;
    const ipad = track(openDevice(clock, cloud, { pending: () => slow }));
    await ipad.store.ready;
    await ipad.store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    // Then the Zielnote in Einstellungen, before the phone's file came down: an edit, of that one field.
    await ipad.store.actions.updateProfile({ targetGrade: 2 });
    slow = false;
    await ipad.store.sync();
    await phone.store.sync();

    const kept = { studyStart: "WS 2025/26", track: "economics", firstName: "Alex", leaveSemesters: ["SS 2026"], targetGrade: 2 };
    expect([profileOf(phone), profileOf(ipad)]).toMatchObject([kept, kept]);
  });

  it("brings two fresh devices that started at the same time to the same profile", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const a = track(openDevice(clock, cloud));
    const b = track(openDevice(clock, cloud));
    await Promise.all([a.store.ready, b.store.ready]);
    await a.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    await b.store.actions.answerFirstStart({ firstName: "Kim" });
    await b.store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    for (const device of [a, b, a]) await device.store.sync();
    expect(profileOf(a)).toEqual(profileOf(b));
    expect(profileOf(a).firstName).toBe("Kim");
  });

  it("keeps the other device's first-start answers when nothing was changed there since", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    // Months later, and nothing in it changed since: the phone's answers are still provisional, and the earlier first start's.
    await phone.store.sync();
    clock.advance(90 * 24 * 60 * MIN);

    clock.advance(MIN);
    let slow = true;
    const ipad = track(openDevice(clock, cloud, { pending: () => slow }));
    await ipad.store.ready;
    await ipad.store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    // A sync that couldn't read the phone's file leaves the iPad's answers provisional.
    await ipad.store.sync();
    slow = false;
    await ipad.store.sync();
    await phone.store.sync();

    expect(profileOf(phone)).toMatchObject({ studyStart: "WS 2025/26", track: "economics" });
    expect(profileOf(ipad)).toMatchObject({ studyStart: "WS 2025/26", track: "economics" });
  });
});

describe("a first start's answers, which stay provisional until the student edits the field", () => {
  it("never beat an edit the student made later on another device, also hours after the first start", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    await phone.store.sync();
    clock.advance(61 * MIN);
    await phone.store.sync();
    // A new iPad: its first start answers a Zielnote, which the phone never had, and the phone takes it.
    clock.advance(MIN);
    const ipad = track(openDevice(clock, cloud));
    await ipad.store.ready;
    await ipad.store.actions.answerFirstStart({ targetGrade: 2 });
    await ipad.store.sync();
    await phone.store.sync();
    expect(profileOf(phone).targetGrade).toBe(2);
    // The phone, offline from here: the student sets the Zielnote there on purpose, while the iPad syncs on for hours.
    clock.advance(10 * MIN);
    await phone.store.actions.updateProfile({ targetGrade: 1.3 });
    for (let i = 0; i < 3; i++) {
      clock.advance(30 * MIN);
      await ipad.store.sync();
    }
    clock.advance(MIN);
    for (const device of [phone, ipad, phone]) await device.store.sync();
    expect([profileOf(phone).targetGrade, profileOf(ipad).targetGrade]).toEqual([1.3, 1.3]);
  });

  it("give way to a later answer of the same field on the same device, though the clock moved on in between", async () => {
    const clock = testClock(T0);
    const phone = track(openDevice(clock, null));
    await phone.store.ready;
    await phone.store.actions.answerFirstStart({ firstName: "Alex" });
    clock.advance(10 * MIN);
    await phone.store.actions.answerFirstStart({ firstName: "Kim" });
    expect(profileOf(phone).firstName).toBe("Kim");
  });

  it("are the profile on their own: after a restart, and on a new device whose first sync brings them", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const env = createTestEnvironment();
    const phone = openDevice(clock, cloud, {}, env);
    await phone.store.ready;
    await phone.store.actions.answerFirstStart({ firstName: "Kim", targetGrade: 1.7 });
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    await phone.store.sync();
    await phone.store.close();
    clock.advance(24 * 60 * MIN);
    const again = track(openDevice(clock, cloud, {}, env));
    await again.store.ready;
    const ipad = track(openDevice(clock, cloud));
    await ipad.store.ready;
    const answered = { firstName: "Kim", targetGrade: 1.7, studyStart: "WS 2025/26", track: "economics" };
    expect([again.store.getSnapshot().onboarded, ipad.store.getSnapshot().onboarded]).toEqual([true, true]);
    expect([profileOf(again), profileOf(ipad)]).toMatchObject([answered, answered]);
  });
});
