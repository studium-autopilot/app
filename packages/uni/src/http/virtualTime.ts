/**
 * Test support, imported only by tests: a clock and a `sleep` on virtual time, so work that waits at once (requests in flight,
 * the throttle's spacing) takes as long on the test clock as it would on a phone, without real waiting. `run` lets everything
 * that can go on go on, then moves the clock to the next wake-up, until the work settles.
 */
import type { Sleep } from "./throttle";

export interface VirtualTime {
  clock: { now(): number; set(ms: number): void; advance(ms: number): void };
  sleep: Sleep;
  run<T>(work: Promise<T>): Promise<T>;
}

const timers = globalThis as unknown as {
  setImmediate(run: () => void): unknown;
  setTimeout(run: () => void, ms: number): unknown;
};
/** Real time's next turn: every reaction already queued has run. Not a timer, whose shortest wait on Windows is some 15 ms. */
const settle = () => new Promise<void>((resolve) => void timers.setImmediate(resolve));

/** Real waits in a row, 5 ms each, before work that waits for nothing virtual counts as stuck: a real timer or file may end them. */
const REAL_WAITS = 4_000;

export function createVirtualTime(start: number): VirtualTime {
  let now = start;
  const waiting: { at: number; order: number; wake: () => void }[] = [];
  let order = 0;
  return {
    clock: { now: () => now, set: (ms) => void (now = ms), advance: (ms) => void (now += ms) },
    sleep: (ms) => new Promise<void>((wake) => void waiting.push({ at: now + Math.max(0, ms), order: order++, wake })),
    async run<T>(work: Promise<T>): Promise<T> {
      const end: { settled: boolean; value?: T; error?: { cause: unknown } } = { settled: false };
      work.then(
        (value) => Object.assign(end, { settled: true, value }),
        (cause: unknown) => Object.assign(end, { settled: true, error: { cause } }),
      );
      let idle = 0;
      for (;;) {
        await settle();
        if (end.settled) {
          if (end.error) throw end.error.cause;
          return end.value as T;
        }
        waiting.sort((a, b) => a.at - b.at || a.order - b.order);
        const next = waiting.shift();
        if (!next) {
          if (++idle > REAL_WAITS) throw new Error("virtual time: the work waits for nothing that will come");
          await new Promise<void>((resolve) => void timers.setTimeout(resolve, 5));
          continue;
        }
        idle = 0;
        now = Math.max(now, next.at);
        next.wake();
      }
    },
  };
}
