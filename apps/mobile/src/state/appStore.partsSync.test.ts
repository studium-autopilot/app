/**
 * A degree made of parts on two devices: Einstellungen picking the programme the student already has writes nothing, so it never
 * undoes the degree another device composed meanwhile.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { familyOf } from "@studium-autopilot/core";
import { memoryCloud } from "../services/sync/memoryCloud";
import type { AppStoreHandle } from "./appStore";
import { openDevice, testClock, type Device } from "./testing/syncDevices";

/** Monday 16 November 2026, 14:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 16, 13, 0);
const MIN = 60_000;
const BED = "bed-wiwi-po2015";

const open: AppStoreHandle[] = [];
const track = (device: Device): Device => {
  open.push(device.store);
  return device;
};
// Scheduled syncs run only when a test moves the timers.
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  while (open.length) await open.pop()?.close();
  vi.useRealTimers();
});

describe("a degree made of parts on two devices", () => {
  it("keeps the degree the iPad composed when the phone picks the same B.Ed. again later and its part step is dismissed", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.ready;
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.actions.study.updateProfile({ programme: BED });
    await phone.store.sync();
    let ipadOnline = true;
    clock.advance(MIN);
    const ipad = track(openDevice(clock, cloud, { online: () => ipadOnline }));
    await ipad.store.ready;
    expect(ipad.store.getSnapshot().study.profile.programme).toBe(BED);

    // Offline, the iPad makes the B.Ed. a degree made of parts ("Mein Fach fehlt").
    ipadOnline = false;
    clock.advance(MIN);
    await ipad.store.actions.study.chooseParts(BED, [BED]);
    expect(ipad.store.getSnapshot().study.catalog.composition?.parts[0]?.id).toBe(BED);

    // Later the phone picks the same B.Ed. in Einstellungen and dismisses the part step: nothing changed there.
    clock.advance(MIN);
    const family = familyOf(BED);
    if (!family) throw new Error("B.Ed. is pickable");
    await phone.store.actions.study.chooseFamily(family);
    await phone.store.sync();

    ipadOnline = true;
    clock.advance(MIN);
    await ipad.store.sync();
    await phone.store.sync();
    for (const device of [phone, ipad])
      expect(device.store.getSnapshot().study.catalog.composition?.parts[0]?.id).toBe(BED);
  });
});
