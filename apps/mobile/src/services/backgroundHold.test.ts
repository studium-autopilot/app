import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backgroundHold, type BackgroundTime } from "./backgroundHold";

/** iOS's time: 30 s once the app is away. */
function time() {
  const held = new Set<number>();
  let next = 0;
  let away = false;
  const fake: BackgroundTime = {
    begin: async () => (held.add(++next), next),
    end: async (id) => void held.delete(id),
    remainingMs: async () => (away ? 30_000 : null),
  };
  return { fake, held, leave: () => void (away = true) };
}
const report = (error: unknown) => {
  throw error;
};

describe("the time after leaving the app", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("is held from the work's start to its end, also when it throws", async () => {
    const { fake, held } = time();
    const hold = backgroundHold(fake, report);
    let during = 0;
    await hold.during(async () => void (during = held.size));
    expect([during, held.size]).toEqual([1, 0]);
    await expect(hold.during(() => Promise.reject(new Error("full")))).rejects.toThrow("full");
    expect(held.size).toBe(0);
  });

  it("stops a running refresh 5 seconds before its end, and says so on the return, once", async () => {
    const { fake, leave } = time();
    const hold = backgroundHold(fake, report);
    const signal = hold.signal();
    leave();
    await hold.left();
    await vi.advanceTimersByTimeAsync(24_999);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signal.aborted).toBe(true);
    expect([hold.returned(), hold.returned()]).toEqual([true, false]);
    expect(hold.signal().aborted).toBe(false);
  });

  it("stops nothing once the refresh ended, however late the student is back", async () => {
    const { fake, leave } = time();
    const hold = backgroundHold(fake, report);
    const signal = hold.signal();
    leave();
    await hold.left();
    await vi.advanceTimersByTimeAsync(5_000);
    hold.settled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect([signal.aborted, hold.returned()]).toEqual([false, false]);
  });

  it("stops a refresh that waited for another and starts with the student already gone, at the same time", async () => {
    const { fake, leave } = time();
    const hold = backgroundHold(fake, report);
    hold.signal();
    leave();
    await hold.left();
    await vi.advanceTimersByTimeAsync(10_000);
    hold.settled();
    const next = hold.signal();
    await vi.advanceTimersByTimeAsync(14_999);
    expect(next.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(next.aborted).toBe(true);
    expect(hold.returned()).toBe(true);
    // In front again no time runs out.
    const back = hold.signal();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(back.aborted).toBe(false);
  });

  it("stops nothing when the student is back in time, when nothing runs, or without the module", async () => {
    for (const [busy, there] of [
      [true, true],
      [false, true],
      [true, false],
    ] as const) {
      const { fake, leave } = time();
      const hold = backgroundHold(there ? fake : null, report);
      const signal = hold.signal();
      if (!busy) hold.settled();
      leave();
      await hold.left();
      await vi.advanceTimersByTimeAsync(10_000);
      if (busy && there) expect(hold.returned()).toBe(false);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(signal.aborted).toBe(false);
    }
  });
});
