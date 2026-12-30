import { describe, expect, it } from "vitest";
import { THROTTLE } from "../config";
import { createThrottle, notUrgent, raise, type Lane } from "./throttle";
import { createVirtualTime } from "./virtualTime";

/** Requests of `lanes`, all asked for at once, each running `ms`; returns the order and time they started in. */
async function started(asks: readonly { name: string; lane?: Lane; ms: number; after?: number }[]) {
  const time = createVirtualTime(0);
  const throttle = createThrottle(THROTTLE.ilias, time);
  const starts: { name: string; at: number }[] = [];
  let inFlight = 0;
  let peak = 0;
  await time.run(
    Promise.all(
      asks.map(async ({ name, lane, ms, after = 0 }) => {
        if (after) await time.sleep(after);
        const release = await throttle.acquire(lane);
        starts.push({ name, at: time.clock.now() });
        peak = Math.max(peak, ++inFlight);
        await time.sleep(ms);
        inFlight--;
        release();
      }),
    ),
  );
  return { names: starts.map((start) => start.name), at: starts.map((start) => start.at), peak };
}

describe("the throttle's lanes", () => {
  it("lets a tapped file pass every file loaded ahead, in the place those leave free", async () => {
    const ahead = Array.from({ length: 6 }, (_, i) => ({ name: `video ${i}`, lane: "bulk" as const, ms: 30_000 }));
    const { names, at } = await started([...ahead, { name: "tapped", lane: "now", ms: 1_000, after: 5_000 }]);
    expect(names.slice(0, 4)).toEqual(["video 0", "video 1", "video 2", "tapped"]);
    expect(at[3]).toBe(5_000);
  });

  it("lets small files ahead use every place: they give it back soon", async () => {
    const small = Array.from({ length: 5 }, (_, i) => ({ name: `sheet ${i}`, lane: "file" as const, ms: 2_000 }));
    const { peak } = await started(small);
    expect(peak).toBe(THROTTLE.ilias.parallel);
  });

  it("starts no file ahead while the student waits for one, and goes on after it", async () => {
    const { names } = await started([
      { name: "tapped", lane: "now", ms: 10_000 },
      { name: "ahead", lane: "bulk", ms: 100 },
      { name: "page", lane: "page", ms: 100, after: 5_000 },
    ]);
    expect(names).toEqual(["tapped", "page", "ahead"]);
  });

  it("keeps the limits whatever the lanes: never over 4 at once, starts at least 250 ms apart", async () => {
    const lanes: Lane[] = ["bulk", "page", "now", "file"];
    const { at, peak } = await started(
      Array.from({ length: 40 }, (_, i) => ({ name: String(i), lane: lanes[i % 4] as Lane, ms: 900, after: i * 10 })),
    );
    expect(peak).toBeLessThanOrEqual(THROTTLE.ilias.parallel);
    for (let i = 1; i < at.length; i++)
      expect((at[i] as number) - (at[i - 1] as number)).toBeGreaterThanOrEqual(THROTTLE.ilias.spacingMs);
    expect(at).toHaveLength(40);
  });

  it("goes on after one spacing when the device's clock stands still or is set back", async () => {
    const waits: number[] = [];
    let now = 1_000_000;
    const throttle = createThrottle(THROTTLE.ilias, {
      clock: { now: () => now },
      sleep: async (ms) => void waits.push(ms),
    });
    await throttle.acquire();
    await throttle.acquire();
    now = 0;
    await throttle.acquire();
    expect(waits).toEqual([THROTTLE.ilias.spacingMs, THROTTLE.ilias.spacingMs]);
  });

  it("starts a waiting file at once when the student starts to wait for it, also in the place big files leave free", async () => {
    const time = createVirtualTime(0);
    const throttle = createThrottle(THROTTLE.ilias, time);
    const urgency = notUrgent();
    for (let i = 0; i < 3; i++) await time.run(throttle.acquire("bulk"));
    const fourth = throttle.acquire("bulk", { urgency });
    raise(urgency);
    (await time.run(fourth))();
    expect(time.clock.now()).toBeLessThan(5 * THROTTLE.ilias.spacingMs);
  });

  it("lets go of a request given up while it waits, and of nothing else", async () => {
    const time = createVirtualTime(0);
    const throttle = createThrottle(THROTTLE.alma, time);
    const release = await time.run(throttle.acquire());
    const listeners: (() => void)[] = [];
    const signal = {
      aborted: false,
      addEventListener: (_: "abort", run: () => void) => void listeners.push(run),
      removeEventListener: () => undefined,
    };
    const up = throttle.acquire("page", { signal });
    const next = throttle.acquire();
    signal.aborted = true;
    for (const run of listeners) run();
    await expect(up).rejects.toThrow("aborted");
    release();
    (await time.run(next))();
    await expect(throttle.acquire("page", { signal })).rejects.toThrow("aborted");
  });

  it("gives a service with one place to files too, or none would ever load", async () => {
    const time = createVirtualTime(0);
    const throttle = createThrottle(THROTTLE.alma, time);
    const release = await time.run(throttle.acquire("bulk"));
    release();
  });
});
