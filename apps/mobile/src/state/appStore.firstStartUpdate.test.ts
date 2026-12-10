/**
 * A first start begun on a bundle before sync and finished after the update (docs/sync.md › First start): the older bundle wrote
 * the whole profile at a real stamp with `onboarded` false, and the first start's provisional answers since must still finish it,
 * on this device and on a device that synced that row (review of 25.11.).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MIGRATIONS, migrate } from "../data/migrations";
import { openNodeDb } from "../data/testing/nodeDb";
import { memoryCloud } from "../services/sync/memoryCloud";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import type { AppStoreHandle } from "./appStore";
import { openDevice, testClock } from "./testing/syncDevices";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const open: AppStoreHandle[] = [];
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  while (open.length) await open.pop()?.close();
  vi.useRealTimers();
});

/**
 * The profile an older bundle's first start wrote after its first answer: the whole row, `onboarded` false, at a real stamp. In
 * the database as that bundle left it (schema 8), or, as one that over-the-air updates rolled back to, in one this app opened.
 */
async function olderBundleAnsweredFirstStep(env: TestEnvironment, at: number, rolledBack: boolean): Promise<void> {
  if (rolledBack) await closed(openDevice(testClock(at - 1000), null, {}, env).store);
  const db = openNodeDb(env.dbPath);
  try {
    if (!rolledBack) {
      await migrate(db, MIGRATIONS.slice(0, 8));
      await db.run("INSERT INTO device_value (key, value) VALUES ('deviceId', ?)", [JSON.stringify("dOldBundle")]);
    }
    const device = JSON.parse((await db.get<{ value: string }>("SELECT value FROM device_value WHERE key = 'deviceId'"))!.value) as string;
    const value = JSON.stringify({ studyStart: null, track: "open", leaveSemesters: [], firstName: "Alex", onboarded: false });
    await db.run(
      "INSERT OR REPLACE INTO user_row (kind, key, value, deleted, updated_at, updated_by, origin, effective_at) VALUES ('profile', 'profile', ?, 0, ?, ?, 'student', NULL)",
      [value, at, device],
    );
  } finally {
    await db.close();
  }
}

async function closed(store: AppStoreHandle): Promise<void> {
  await store.ready;
  await store.close();
}

describe("a first start begun on an older bundle and finished after the update", () => {
  it.each([
    ["before the update", false],
    ["on a bundle the update rolled back to", true],
  ])("can be finished, with the answers given after it, when begun %s", async (_, rolledBack) => {
    const clock = testClock(T0 + 60_000);
    const env = createTestEnvironment();
    await olderBundleAnsweredFirstStep(env, T0, rolledBack);
    const updated = openDevice(clock, memoryCloud(), {}, env);
    open.push(updated.store);
    await updated.store.ready;
    expect(updated.store.getSnapshot().onboarded).toBe(false);
    await updated.store.actions.answerFirstStart({ firstName: "Kim" });
    await updated.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    const snapshot = updated.store.getSnapshot();
    expect({ onboarded: snapshot.onboarded, firstName: snapshot.study.profile.firstName, studyStart: snapshot.study.profile.studyStart }).toEqual({
      onboarded: true,
      firstName: "Kim",
      studyStart: "WS 2025/26",
    });
  });

  it("keeps the answers given after it over a first start begun ten minutes later on another device, as a fresh one does", async () => {
    const clock = testClock(T0);
    const cloud = memoryCloud();
    const env = createTestEnvironment();
    await olderBundleAnsweredFirstStep(env, T0 - 60_000, false);
    let online = false;
    const phone = openDevice(clock, cloud, { online: () => online }, env);
    open.push(phone.store);
    await phone.store.ready;
    await phone.store.actions.answerFirstStart({ firstName: "Kim" });
    await phone.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    clock.advance(10 * 60_000);
    const ipad = openDevice(clock, cloud, { online: () => online });
    open.push(ipad.store);
    await ipad.store.ready;
    await ipad.store.actions.answerFirstStart({ firstName: "Lee" });
    await ipad.store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    online = true;
    for (const device of [phone, ipad, phone, ipad]) await device.store.sync();
    const answers = (store: AppStoreHandle) => [store.getSnapshot().study.profile.firstName, store.getSnapshot().study.profile.studyStart];
    expect([answers(phone.store), answers(ipad.store)]).toEqual([
      ["Kim", "WS 2025/26"],
      ["Kim", "WS 2025/26"],
    ]);
  });

  it("can be finished on a new device that synced that row", async () => {
    const clock = testClock(T0 + 60_000);
    const cloud = memoryCloud();
    const env = createTestEnvironment();
    await olderBundleAnsweredFirstStep(env, T0, false);
    const phone = openDevice(clock, cloud, {}, env);
    open.push(phone.store);
    await phone.store.ready;
    await phone.store.sync();

    clock.advance(60_000);
    const ipad = openDevice(clock, cloud);
    open.push(ipad.store);
    await ipad.store.ready;
    expect(ipad.store.getSnapshot().onboarded).toBe(false);
    await ipad.store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    expect(ipad.store.getSnapshot().onboarded).toBe(true);
    expect(ipad.store.getSnapshot().study.profile.studyStart).toBe("WS 2025/26");
  });
});
