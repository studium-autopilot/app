/**
 * The relay's setup steps run alone (`SyncWork.exclusive`): after a sync of either backend that runs, iCloud's too, with the relay's
 * scheduled sync cleared, and a sync asked for meanwhile after them. Before, a step that left the space waited only for the relay's
 * own sync, so an iCloud sync could run beside a rename, and a scheduled relay sync could start in the middle of a step.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { Runtime } from "../services/runtime";
import type { SyncBackend } from "../services/sync/backend";
import { memoryCloud } from "../services/sync/memoryCloud";
import { setSync } from "../services/sync/runSync";
import { closeRuntime, raceDevice } from "../services/sync/testing/hookedRuntime";
import { syncWorks, type SyncWorks } from "./syncWorks";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const clock: Clock = { now: () => T0 };

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => void vi.useRealTimers());

const open: { rt: Runtime; works: SyncWorks }[] = [];
afterEach(async () => {
  for (const { rt, works } of open.splice(0)) {
    works.close();
    await works.idle();
    await closeRuntime(rt);
  }
});

/** A backend whose listing waits for `gate`, noting each sync's start and end. */
function noting(name: string, log: string[], gate: () => Promise<void> = async () => undefined): SyncBackend {
  const inner = memoryCloud(`${name}-1`, { sequenced: name === "relay", skipEchoWrites: name === "relay" }).backend();
  return {
    ...inner,
    availability: async () => {
      log.push(`${name}:start`);
      return inner.availability();
    },
    list: async (since) => {
      await gate();
      return inner.list(since);
    },
    full: async (device) => {
      log.push(`${name}:end`);
      return inner.full(device);
    },
  };
}

async function setUp(sync: SyncBackend, relay: SyncBackend) {
  const { rt } = await raceDevice(11, clock);
  await setSync(rt, "relay", { on: true });
  const works = syncWorks({ sync, relay }, { emit: () => undefined, report: (error) => { throw error; }, merged: async () => undefined });
  open.push({ rt, works });
  return { rt, works };
}

describe("a relay setup step", () => {
  it("waits for an iCloud sync that runs, and a sync asked for meanwhile runs after it", async () => {
    const log: string[] = [];
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    const { rt, works } = await setUp(noting("icloud", log, () => held), noting("relay", log));
    const icloud = works.icloud.run(rt);
    await vi.waitFor(() => expect(log).toEqual(["icloud:start"]));
    const step = works.relay.exclusive(async () => void log.push("step"));
    const after = works.relay.run(rt);
    await Promise.resolve();
    expect(log).toEqual(["icloud:start"]);
    release();
    await Promise.all([icloud, step, after]);
    expect(log).toEqual(["icloud:start", "icloud:end", "step", "relay:start", "relay:end"]);
  });

  it("clears the relay's scheduled sync", async () => {
    const log: string[] = [];
    const { rt, works } = await setUp(noting("icloud", log), noting("relay", log));
    works.relay.schedule(rt, 1_000);
    expect(works.relay.waiting()).toBe(true);
    await works.relay.exclusive(async () => undefined);
    expect(works.relay.waiting()).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(log).toEqual([]);
  });
});
