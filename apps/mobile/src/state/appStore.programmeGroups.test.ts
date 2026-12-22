import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { memoryCloud } from "../services/sync/memoryCloud";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import type { AppStoreHandle } from "./appStore";
import { openDevice, testClock, type Device } from "./testing/syncDevices";

/** Monday 16 November 2026, 14:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 16, 13, 0);
const PIR = "ma-peace-research-and-international-relations-po2024";
// A group the crawl never reached (no container row): its module comes from its title, read with the student's catalog.
const GROUP = {
  refId: "9001",
  title: "M13 Peace Education, Tutorial 1",
  description: "",
  heading: "Wintersemester 2026/27",
};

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

/** A device whose ILIAS memberships page listed `GROUP`, opened again so it loads the group at start. */
async function deviceWithGroup(
  clock: ReturnType<typeof testClock>,
  cloud: ReturnType<typeof memoryCloud> | null,
): Promise<Device> {
  const env: TestEnvironment = createTestEnvironment();
  const first = openDevice(clock, cloud, {}, env);
  await first.store.ready;
  await first.store.close();
  const db = openNodeDb(env.dbPath);
  try {
    await db.run("INSERT INTO doc_group (ref_id, data) VALUES (?, ?)", [GROUP.refId, JSON.stringify(GROUP)]);
  } finally {
    await db.close();
  }
  const device = track(openDevice(clock, cloud, {}, env));
  await device.store.ready;
  return device;
}

const groupModules = (store: AppStoreHandle) =>
  store.getSnapshot().study.memberships?.map((one) => one.moduleCode) ?? [];

describe("a programme change and the ILIAS groups", () => {
  it("reads a group's module with the new programme's catalog when the student picks it here", async () => {
    const device = await deviceWithGroup(testClock(T0), null);
    await device.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    // EcoBA has no M13: the group has no module.
    expect(groupModules(device.store)).toEqual([]);
    await device.store.actions.study.updateProfile({ programme: PIR });
    expect(groupModules(device.store)).toEqual(["PIR-M13"]);
  });

  it("reads it with the new catalog when another device brings the programme", async () => {
    const cloud = memoryCloud();
    const clock = testClock(T0);
    const phone = track(openDevice(clock, cloud));
    await phone.store.ready;
    await phone.store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await phone.store.sync();
    clock.advance(60_000);
    const ipad = await deviceWithGroup(clock, cloud);
    await ipad.store.sync();
    expect(groupModules(ipad.store)).toEqual([]);

    await phone.store.actions.study.updateProfile({ programme: PIR });
    await phone.store.sync();
    clock.advance(60_000);
    await ipad.store.sync();
    expect(ipad.store.getSnapshot().study.profile.programme).toBe(PIR);
    expect(groupModules(ipad.store)).toEqual(["PIR-M13"]);
  });
});
