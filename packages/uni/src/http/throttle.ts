/**
 * Load limit per service: at most `parallel` requests in flight and starts at least `spacingMs` apart. Share one throttle per
 * service across every session of that service (crawl, feeds, login), or the limits add up.
 *
 * The limits hold for every request alike; lanes only decide who goes next. What the student waits for ("now") passes everything
 * that waits, and files nobody asked for yet don't start while it runs. The big ones among them ("bulk") also leave one place
 * free, so a tapped file never waits behind lecture videos; small ones ("file") give their place back soon enough to use all.
 * Within a lane it is first come, first served.
 */
import type { Clock } from "@studium-autopilot/core";
import type { ThrottleLimits } from "../config";

export type Sleep = (ms: number) => Promise<void>;

/** "now": the student waits for it. "page": what keeps the app current. "file", "bulk": small and big files loaded ahead. */
export type Lane = "now" | "page" | "file" | "bulk";
const LANES: readonly Lane[] = ["now", "page", "file", "bulk"];

export interface Throttle {
  /** Waits for a slot and the next start time; call the returned function to give the slot back. Default lane "page". */
  acquire(lane?: Lane): Promise<() => void>;
}

interface Waiting {
  start(release: () => void): void;
  fail(error: unknown): void;
}

export function createThrottle(limits: ThrottleLimits, deps: { clock: Clock; sleep: Sleep }): Throttle {
  const parallel = Math.max(1, Math.floor(limits.parallel));
  const spacing = Math.max(0, limits.spacingMs);
  const bulkMax = Math.max(1, parallel - 1);
  const waiting: Record<Lane, Waiting[]> = { now: [], page: [], file: [], bulk: [] };
  const running: Record<Lane, number> = { now: 0, page: 0, file: 0, bulk: 0 };
  let nextStart = 0;
  let handingOut = false;

  /** The lane whose first request may start once the spacing allows it. */
  const nextLane = (): Lane | null => {
    if (running.now + running.page + running.file + running.bulk >= parallel) return null;
    const lane = LANES.find((one) => waiting[one].length > 0);
    if ((lane === "file" || lane === "bulk") && running.now > 0) return null;
    if (lane === "bulk" && running.bulk >= bulkMax) return null;
    return lane ?? null;
  };

  const releaseOf = (lane: Lane) => {
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      running[lane]--;
      void handOut();
    };
  };

  /**
   * Starts what may start, one after the other. Each wait happens once and is at most one spacing long: a clock set back meanwhile
   * (the device's own, by the student or the network) must not hold every request for as long as it went back.
   */
  async function handOut(): Promise<void> {
    if (handingOut) return;
    handingOut = true;
    // After whoever gave a slot back went on, so what it asks for next is seen too.
    await Promise.resolve();
    try {
      for (let lane = nextLane(); lane; lane = nextLane()) {
        const wait = Math.min(spacing, nextStart - deps.clock.now());
        if (wait > 0) {
          try {
            await deps.sleep(wait);
          } catch (error) {
            waiting[lane].shift()?.fail(error);
            continue;
          }
          // Asked again: one of a faster lane may have come meanwhile.
          lane = nextLane();
        }
        const next = lane && waiting[lane].shift();
        if (!lane || !next) continue;
        running[lane]++;
        nextStart = deps.clock.now() + spacing;
        next.start(releaseOf(lane));
      }
    } finally {
      handingOut = false;
    }
  }

  return {
    acquire: (lane = "page") =>
      new Promise((start, fail) => {
        waiting[lane].push({ start, fail });
        void handOut();
      }),
  };
}
