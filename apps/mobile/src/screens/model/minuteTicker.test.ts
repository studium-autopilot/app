import { describe, expect, it } from "vitest";
import { minuteTicker, MINUTE_MS } from "./minuteTicker";

function fakeDeps() {
  const intervals: { run: () => void; ms: number; stopped: boolean }[] = [];
  const actives: { run: () => void; stopped: boolean }[] = [];
  return {
    intervals,
    actives,
    deps: {
      every: (run: () => void, ms: number) => {
        const entry = { run, ms, stopped: false };
        intervals.push(entry);
        return () => void (entry.stopped = true);
      },
      onActive: (run: () => void) => {
        const entry = { run, stopped: false };
        actives.push(entry);
        return () => void (entry.stopped = true);
      },
    },
  };
}

describe("the shared minute clock", () => {
  it("runs one interval for every screen that listens, and tells each of them", () => {
    const { intervals, deps } = fakeDeps();
    const ticker = minuteTicker(deps);
    const heard: string[] = [];
    ticker.subscribe(() => heard.push("heute"));
    ticker.subscribe(() => heard.push("termine"));
    expect(intervals).toHaveLength(1);
    expect(intervals[0]!.ms).toBe(MINUTE_MS);
    intervals[0]!.run();
    expect(heard).toEqual(["heute", "termine"]);
    expect(ticker.tick()).toBe(1);
  });

  it("moves on when the app comes back to the front", () => {
    const { actives, deps } = fakeDeps();
    const ticker = minuteTicker(deps);
    ticker.subscribe(() => {});
    actives[0]!.run();
    expect(ticker.tick()).toBe(1);
  });

  it("stops once the last screen left, and starts again for the next", () => {
    const { intervals, actives, deps } = fakeDeps();
    const ticker = minuteTicker(deps);
    const leaveA = ticker.subscribe(() => {});
    const leaveB = ticker.subscribe(() => {});
    leaveA();
    expect(intervals[0]!.stopped).toBe(false);
    leaveB();
    expect(intervals[0]!.stopped).toBe(true);
    expect(actives[0]!.stopped).toBe(true);
    ticker.subscribe(() => {});
    expect(intervals).toHaveLength(2);
  });
});
