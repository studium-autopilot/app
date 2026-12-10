import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUIT_HOLD_MS, holdClose, quitHold, type ClosingWindow, type QuitHoldDeps } from "./quitHold";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** A hold whose page answers after `answerMs` (null: never) and whose uploads end after `uploadMs` (null: never). */
function setUp(answerMs: number | null, uploadMs: number | null, inSpace = true) {
  const asked: number[] = [];
  const deps: QuitHoldDeps = {
    inSpace: async () => inSpace,
    askFlush: () => {
      asked.push(Date.now());
      if (answerMs !== null) setTimeout(() => hold.flushed(), answerMs);
    },
    uploadsDone: () => new Promise((resolve) => uploadMs !== null && setTimeout(resolve, uploadMs)),
    sleep: (ms, signal) =>
      new Promise((resolve) => {
        const timer = setTimeout(resolve, ms);
        signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
      }),
  };
  const hold = quitHold(deps);
  return { hold, asked };
}

/** When `hold` ends, in ms after it started (fake time). */
async function endsAfter(run: () => Promise<void>): Promise<number> {
  const start = Date.now();
  let ended: number | null = null;
  void run().then(() => (ended = Date.now() - start));
  for (let i = 0; i < 100 && ended === null; i++) await vi.advanceTimersByTimeAsync(100);
  return ended ?? Number.POSITIVE_INFINITY;
}

describe("the window's close", () => {
  it("waits for the page's flush and the uploads in flight", async () => {
    const { hold, asked } = setUp(1_000, 1_500);
    expect(await endsAfter(() => hold.hold())).toBe(2_500);
    expect(asked).toHaveLength(1);
  });

  it("waits at most 5 s for an upload that doesn't end, or a page that never answers", async () => {
    expect(QUIT_HOLD_MS).toBe(5_000);
    expect(await endsAfter(() => setUp(100, null).hold.hold())).toBe(5_000);
    expect(await endsAfter(() => setUp(null, 0).hold.hold())).toBe(5_000);
  });

  it("asks nothing and waits for nothing on a PC in no space", async () => {
    const { hold, asked } = setUp(1_000, 1_000, false);
    expect(await endsAfter(() => hold.hold())).toBe(0);
    expect(asked).toEqual([]);
  });

  it("is held once: a second close while it holds waits for the same, and the close after it goes through", async () => {
    const listeners: ((event: { preventDefault(): void }) => void)[] = [];
    let prevented = 0;
    let closes = 0;
    const event = { preventDefault: () => void prevented++ };
    const window: ClosingWindow = {
      on: (_name, listener) => void listeners.push(listener),
      isDestroyed: () => false,
      close: () => {
        closes++;
        for (const listener of listeners) listener(event);
      },
    };
    let holds = 0;
    holdClose(window, () => {
      holds++;
      return new Promise((resolve) => setTimeout(resolve, 2_000));
    });
    for (const listener of listeners) listener(event);
    for (const listener of listeners) listener(event);
    expect([holds, prevented, closes]).toEqual([1, 2, 0]);
    await vi.advanceTimersByTimeAsync(2_000);
    expect([holds, prevented, closes]).toEqual([1, 2, 1]);
  });

  it("leaves no 5 s timer behind when what waited was sent sooner", async () => {
    const { hold } = setUp(100, 100);
    expect(await endsAfter(() => hold.hold())).toBe(200);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("doesn't close a window Windows destroyed while it held", async () => {
    let destroyed = false;
    let closes = 0;
    let listener: ((event: { preventDefault(): void }) => void) | null = null;
    const window: ClosingWindow = {
      on: (_name, added) => void (listener = added),
      isDestroyed: () => destroyed,
      close: () => {
        closes++;
        throw new Error("Object has been destroyed");
      },
    };
    holdClose(window, () => new Promise((resolve) => setTimeout(resolve, 1_000)));
    listener!({ preventDefault: () => undefined });
    destroyed = true;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(closes).toBe(0);
  });
});
