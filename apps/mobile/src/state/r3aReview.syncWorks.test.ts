import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { Runtime } from "../services/runtime";
import type { SyncBackend } from "../services/sync/backend";
import { memoryCloud } from "../services/sync/memoryCloud";
import { closeRuntime, raceDevice } from "../services/sync/testing/hookedRuntime";
import { syncWorks, type SyncWorks } from "./syncWorks";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const HOUR = 3_600_000;

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => void vi.useRealTimers());

let now = T0;
const clock: Clock = { now: () => now };
const open: { rt: Runtime; works: SyncWorks }[] = [];
afterEach(async () => {
  for (const { rt, works } of open.splice(0)) {
    works.close();
    await works.idle();
    await closeRuntime(rt);
  }
});

function noting(log: string[]): SyncBackend {
  const inner = memoryCloud("icloud-1").backend();
  return { ...inner, availability: async () => (log.push("icloud:start"), inner.availability()) };
}

describe("R3a review: iCloud at the foreground", () => {
  it("syncs every time it comes to the foreground, also after the device clock was set back", async () => {
    now = T0;
    const log: string[] = [];
    const { rt } = await raceDevice(11, clock);
    const works = syncWorks({ sync: noting(log) }, { emit: () => undefined, report: (error) => { throw error; }, merged: async () => undefined });
    open.push({ rt, works });
    await works.foreground(rt);
    // The student set the clock back an hour (or iOS corrected a clock that ran ahead).
    now -= HOUR;
    await works.foreground(rt);
    expect(log).toEqual(["icloud:start", "icloud:start"]);
  });
});
