import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchJoin } from "./relayWatch";

const T0 = Date.UTC(2026, 10, 16, 13, 2);
const CODE_MS = 10 * 60_000;

beforeEach(() => void vi.useFakeTimers({ now: T0 }));
afterEach(() => void vi.useRealTimers());

function watched(joinAfter = Infinity) {
  const asks: number[] = [];
  let expired = 0;
  const stop = watchJoin({
    startedAt: T0,
    expiresAt: T0 + CODE_MS,
    now: () => Date.now(),
    poll: async () => (asks.push(Date.now() - T0), asks.length >= joinAfter),
    expired: () => void expired++,
  });
  return { asks, expired: () => expired, stop };
}

describe("the code card's watch", () => {
  it("asks every 3 s in the first minute, then every 15 s, and stops when the code runs out: 56 asks at most", async () => {
    const watch = watched();
    await vi.advanceTimersByTimeAsync(CODE_MS + 60_000);
    expect(watch.asks.slice(0, 3)).toEqual([3_000, 6_000, 9_000]);
    expect(watch.asks.filter((at) => at <= 60_000)).toHaveLength(20);
    expect(watch.asks.at(20)! - watch.asks.at(19)!).toBe(15_000);
    expect(watch.asks.length).toBeLessThanOrEqual(56);
    expect(Math.max(...watch.asks)).toBeLessThanOrEqual(CODE_MS);
    expect(watch.expired()).toBe(1);
  });

  it("stops at the first join", async () => {
    const watch = watched(2);
    await vi.advanceTimersByTimeAsync(CODE_MS + 60_000);
    expect([watch.asks, watch.expired()]).toEqual([[3_000, 6_000], 0]);
  });

  it("asks nothing more once stopped (the sheet closed, the app in the background)", async () => {
    const watch = watched();
    await vi.advanceTimersByTimeAsync(7_000);
    watch.stop();
    await vi.advanceTimersByTimeAsync(CODE_MS);
    expect([watch.asks, watch.expired()]).toEqual([[3_000, 6_000], 0]);
  });
});
