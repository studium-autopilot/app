import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { Runtime } from "../services/runtime";
import type { SyncBackend } from "../services/sync/backend";
import { memoryCloud } from "../services/sync/memoryCloud";
import { setSync } from "../services/sync/runSync";
import { closeRuntime, raceDevice } from "../services/sync/testing/hookedRuntime";
import { ICLOUD_TIMING, RELAY_TIMING, syncDue } from "./syncWork";
import { syncWorks, type SyncWorks } from "./syncWorks";

const T0 = Date.UTC(2026, 10, 16, 13, 0);
const SEC = 1_000;
const MIN = 60 * SEC;

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => void vi.useRealTimers());

let now = T0;
const clock: Clock = { now: () => now };
/** Moves the clock and the timers together. */
const pass = async (ms: number) => {
  now += ms;
  await vi.advanceTimersByTimeAsync(ms);
};

const open: { rt: Runtime; works: SyncWorks }[] = [];
afterEach(async () => {
  for (const { rt, works } of open.splice(0)) {
    works.close();
    await works.idle();
    await closeRuntime(rt);
  }
});

/** A backend that notes each sync's start (its `availability`) and end (its `full`, the last call), by name and time. */
function noting(name: string, log: string[], times: number[] = [], gate: () => Promise<void> = async () => undefined): SyncBackend {
  const inner = memoryCloud(`${name}-1`, { sequenced: name === "relay", skipEchoWrites: name === "relay" }).backend();
  return {
    ...inner,
    availability: async () => {
      log.push(`${name}:start`);
      times.push(now - T0);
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

async function setUp(sync: SyncBackend, relay: SyncBackend): Promise<{ rt: Runtime; works: SyncWorks }> {
  now = T0;
  const { rt } = await raceDevice(11, clock);
  await setSync(rt, "relay", { on: true });
  const works = syncWorks({ sync, relay }, { emit: () => undefined, report: (error) => { throw error; }, merged: async () => undefined });
  open.push({ rt, works });
  return { rt, works };
}

describe("when each backend syncs after a write", () => {
  it("the due time: iCloud 3 s after the last write, the relay 60 s after it and at most 15 minutes after the first", () => {
    expect(syncDue(ICLOUD_TIMING, 40 * MIN, 0, ICLOUD_TIMING.writeDelayMs)).toBe(40 * MIN + 3 * SEC);
    expect(syncDue(RELAY_TIMING, 2 * MIN, 0, RELAY_TIMING.writeDelayMs)).toBe(3 * MIN);
    expect(syncDue(RELAY_TIMING, 14.5 * MIN, 0, RELAY_TIMING.writeDelayMs)).toBe(15 * MIN);
    expect(syncDue(RELAY_TIMING, 0, null, RELAY_TIMING.writeDelayMs)).toBe(MIN);
  });

  it("the relay waits a minute after the last write, and while writes keep coming, sends 15 minutes after the first", async () => {
    const times: number[] = [];
    const { rt, works } = await setUp(noting("icloud", [], []), noting("relay", [], times));
    works.relay.schedule(rt);
    await pass(MIN - SEC);
    expect(times).toEqual([]);
    await pass(SEC);
    expect(times).toEqual([MIN]);

    // A learning session: a rating every 30 s for 20 minutes.
    times.length = 0;
    const start = now - T0;
    for (let i = 0; i < 40; i++) {
      works.relay.schedule(rt);
      await pass(30 * SEC);
    }
    expect(times[0]).toBe(start + 15 * MIN);
  });

  it("iCloud syncs 3 s after the last write, however long writes keep coming", async () => {
    const times: number[] = [];
    const { rt, works } = await setUp(noting("icloud", [], times), noting("relay", []));
    for (let i = 0; i < 30; i++) {
      works.icloud.schedule(rt);
      await pass(2 * SEC);
    }
    expect(times).toEqual([]);
    await pass(SEC);
    expect(times).toEqual([61 * SEC]);
  });

  it("coming to the foreground: iCloud syncs every time, the relay at most once a minute", async () => {
    const log: string[] = [];
    const { rt, works } = await setUp(noting("icloud", log), noting("relay", log));
    await works.foreground(rt);
    await pass(30 * SEC);
    await works.foreground(rt);
    await pass(30 * SEC);
    await works.foreground(rt);
    expect(log.filter((one) => one.endsWith(":start"))).toEqual(["icloud:start", "relay:start", "icloud:start", "icloud:start", "relay:start"]);
  });

  it("coming to the foreground where it comes often (the Windows app's window shown again): the relay at most as often as the platform says", async () => {
    const log: string[] = [];
    now = T0;
    const { rt } = await raceDevice(11, clock);
    await setSync(rt, "relay", { on: true });
    const works = syncWorks(
      { sync: noting("icloud", log), relay: noting("relay", log), relayForegroundEveryMs: 5 * MIN },
      { emit: () => undefined, report: (error) => { throw error; }, merged: async () => undefined },
    );
    open.push({ rt, works });
    // A student restoring the window from the taskbar every minute for five minutes.
    for (let minute = 0; minute <= 5; minute++) {
      await works.foreground(rt);
      await pass(MIN);
    }
    expect(log.filter((one) => one === "relay:start")).toHaveLength(2);
  });

  it("coming to the foreground: the relay's clean-up at most once a minute, as its sync, whatever its switch", async () => {
    const log: string[] = [];
    const relay: SyncBackend = { ...noting("relay", log), cleanUp: async () => void log.push("relay:cleanUp") };
    const { rt, works } = await setUp(noting("icloud", log), relay);
    await setSync(rt, "relay", { on: false });
    for (let i = 0; i < 3; i++) {
      await works.foreground(rt);
      await pass(30 * SEC);
    }
    expect(log.filter((one) => one.startsWith("relay:"))).toEqual(["relay:cleanUp", "relay:cleanUp"]);
  });

  it("in demo mode the clean-up never runs, its data is invented; out of it, at the next foreground due", async () => {
    const log: string[] = [];
    const relay: SyncBackend = { ...noting("relay", log), cleanUp: async () => void log.push("relay:cleanUp") };
    const { rt, works } = await setUp(noting("icloud", log), relay);
    rt.device = { ...rt.device, demo: true };
    await works.foreground(rt);
    await pass(MIN);
    await works.foreground(rt);
    expect(log.filter((one) => one.startsWith("relay:"))).toEqual([]);
    rt.device = { ...rt.device, demo: false };
    await pass(MIN);
    await works.foreground(rt);
    expect(log.filter((one) => one.endsWith(":cleanUp"))).toEqual(["relay:cleanUp"]);
  });

  it("coming to the foreground after the clock was set back: the relay syncs too, it doesn't wait for the old time", async () => {
    const log: string[] = [];
    const { rt, works } = await setUp(noting("icloud", log), noting("relay", log));
    await works.foreground(rt);
    now -= 60 * MIN;
    await works.foreground(rt);
    await pass(30 * SEC);
    await works.foreground(rt);
    expect(log.filter((one) => one.endsWith(":start"))).toEqual(["icloud:start", "relay:start", "icloud:start", "relay:start", "icloud:start"]);
  });
});

describe("a slow cloud that answers each read just inside its 20 s", () => {
  /**
   * Ten other devices' state files to read, each answered after 19 s; the file of `never` waits out its whole time and doesn't
   * come. The relay's reads go on after one that didn't come, as `relayBackend`'s do (`newsFirst`).
   */
  const slowCloud = (name: "icloud" | "relay", reads: Record<"icloud" | "relay", number>, never?: string): SyncBackend => {
    const cloud = memoryCloud(`${name}-1`, { sequenced: name === "relay", skipEchoWrites: name === "relay" });
    for (let i = 0; i < 10; i++) cloud.put(`dother${i}`, "state.json", "{}");
    const inner = cloud.backend();
    return {
      ...inner,
      newsFirst: name === "relay",
      read: async (file, timeoutMs) => {
        const took = file.device === never ? timeoutMs : Math.min(timeoutMs, 19 * SEC);
        now += took;
        reads[name]++;
        return took < 19 * SEC || file.device === never ? { kind: "pending" } : inner.read(file, timeoutMs);
      },
    };
  };

  it("the relay reads on after a file that never comes, and still starts no read after its 45 s", async () => {
    const reads = { icloud: 0, relay: 0 };
    const { rt, works } = await setUp(slowCloud("icloud", reads), slowCloud("relay", reads, "dother0"));
    // dother0 takes its 20 s, dother1 answers at 39 s, dother2 has 6 s left and ends there; no other starts.
    let start = now;
    await works.relay.run(rt);
    expect([now - start, reads.relay]).toEqual([45 * SEC, 3]);
    start = now;
    await works.relay.run(rt);
    expect([now - start, reads.relay]).toEqual([45 * SEC, 6]);
  });

  it("holds the lock at most 45 s with the relay's reads, the rest read at the next sync; iCloud's reads have no such end", async () => {
    const reads = { icloud: 0, relay: 0 };
    const slow = (name: "icloud" | "relay") => slowCloud(name, reads);
    const { rt, works } = await setUp(slow("icloud"), slow("relay"));
    // Two reads answer, the third has 7 s left and ends there; no other starts.
    let start = now;
    await works.relay.run(rt);
    expect([now - start, reads.relay]).toEqual([45 * SEC, 3]);
    start = now;
    await works.relay.run(rt);
    expect([now - start, reads.relay]).toEqual([45 * SEC, 6]);
    start = now;
    await works.icloud.run(rt);
    expect([now - start, reads.icloud]).toEqual([190 * SEC, 10]);
  });
});

describe("the two backends' syncs", () => {
  it("never run at once: one waits for the other's to end", async () => {
    const log: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { rt, works } = await setUp(noting("icloud", log, [], () => gate), noting("relay", log));
    const both = works.run(rt);
    await vi.advanceTimersByTimeAsync(0);
    const whileHeld = [...log];
    release();
    await both;
    expect(whileHeld).toEqual(["icloud:start"]);
    expect(log).toEqual(["icloud:start", "icloud:end", "relay:start", "relay:end"]);
  });

  it("in the background task: the relay first when a write of its waits, otherwise after iCloud", async () => {
    const log: string[] = [];
    const { rt, works } = await setUp(noting("icloud", log), noting("relay", log));
    await works.background(rt, now);
    works.relay.schedule(rt);
    await works.background(rt, now);
    expect(log.filter((one) => one.endsWith(":start"))).toEqual(["icloud:start", "relay:start", "relay:start", "icloud:start"]);
  });
});
