/**
 * Load limit per service: at most `parallel` requests in flight and starts at least `spacingMs` apart. Share one throttle per
 * service across every session of that service (crawl, feeds, login), or the limits add up.
 */
import type { Clock } from "@studium-autopilot/core";
import type { ThrottleLimits } from "../config";

export type Sleep = (ms: number) => Promise<void>;

export interface Throttle {
  /** Waits for a slot (first come, first served) and the next start time; call the returned function to give the slot back. */
  acquire(): Promise<() => void>;
}

export function createThrottle(limits: ThrottleLimits, deps: { clock: Clock; sleep: Sleep }): Throttle {
  const parallel = Math.max(1, Math.floor(limits.parallel));
  const spacing = Math.max(0, limits.spacingMs);
  let free = parallel;
  let nextStart = 0;
  let chain: Promise<void> = Promise.resolve();
  const waiting: (() => void)[] = [];

  const takeSlot = (): Promise<void> => {
    if (free > 0) {
      free--;
      return Promise.resolve();
    }
    return new Promise((resume) => waiting.push(resume));
  };
  const giveSlot = (): void => {
    const next = waiting.shift();
    if (next) next();
    else free++;
  };

  return {
    async acquire() {
      await takeSlot();
      const start = chain.then(async () => {
        const wait = nextStart - deps.clock.now();
        if (wait > 0) await deps.sleep(wait);
        nextStart = deps.clock.now() + spacing;
      });
      chain = start.catch(() => undefined);
      try {
        await start;
      } catch (error) {
        giveSlot();
        throw error;
      }
      let held = true;
      return () => {
        if (!held) return;
        held = false;
        giveSlot();
      };
    },
  };
}
