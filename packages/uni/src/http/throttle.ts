/**
 * Load limit per service: at most `parallel` requests in flight and starts at least `spacingMs` apart. Share one throttle per
 * service across every session of that service (crawl, feeds, login), or the limits add up.
 *
 * The limits hold for every request alike; lanes only decide who goes next. What the student waits for ("now") passes everything
 * that waits, and files nobody asked for yet don't start while it runs. The big ones among them ("bulk") also leave one place
 * free, so a tapped file never waits behind lecture videos; small ones ("file") give their place back soon enough to use all.
 * Within a lane it is first come, first served. A request the student starts to wait for is raised to "now" (`Urgency`).
 */
import type { Clock } from "@studium-autopilot/core";
import type { ThrottleLimits } from "../config";
import type { AbortSignalLike } from "./transport";

export type Sleep = (ms: number) => Promise<void>;

/** "now": the student waits for it. "page": what keeps the app current. "file", "bulk": small and big files loaded ahead. */
export type Lane = "now" | "page" | "file" | "bulk";
const LANES: readonly Lane[] = ["now", "page", "file", "bulk"];

/** Lets the student's tap raise a request that another part of the app made already. */
export interface Urgency {
  raised: boolean;
  /** The throttle's, while it holds the request. */
  onRaise: (() => void) | null;
}

export const notUrgent = (): Urgency => ({ raised: false, onRaise: null });

export function raise(urgency: Urgency): void {
  urgency.raised = true;
  urgency.onRaise?.();
}

export interface TurnOptions {
  urgency?: Urgency | undefined;
  /** Given up while it waits: it leaves the queue at once instead of holding its caller until its turn. */
  signal?: AbortSignalLike | null;
}

export interface Throttle {
  /** Waits for a slot and the next start time; call the returned function to give the slot back. Default lane "page". */
  acquire(lane?: Lane, options?: TurnOptions): Promise<() => void>;
}

interface Turn {
  lane: Lane;
  urgency: Urgency | undefined;
  start(release: () => void): void;
  fail(error: unknown): void;
}

const laneOf = (turn: Turn): Lane => (turn.urgency?.raised ? "now" : turn.lane);

export function createThrottle(limits: ThrottleLimits, deps: { clock: Clock; sleep: Sleep }): Throttle {
  const parallel = Math.max(1, Math.floor(limits.parallel));
  const spacing = Math.max(0, limits.spacingMs);
  const bulkMax = Math.max(1, parallel - 1);
  const waiting = new Set<Turn>();
  const running = new Set<Turn>();
  let nextStart = 0;
  let handingOut = false;

  const first = (turns: Set<Turn>, lane: Lane) => [...turns].find((turn) => laneOf(turn) === lane);

  /** The turn that may start once the spacing allows it. */
  const nextTurn = (): Turn | null => {
    if (running.size >= parallel) return null;
    const lane = LANES.find((one) => first(waiting, one));
    if (!lane) return null;
    if ((lane === "file" || lane === "bulk") && first(running, "now")) return null;
    if (lane === "bulk" && [...running].filter((turn) => laneOf(turn) === "bulk").length >= bulkMax) return null;
    return first(waiting, lane) ?? null;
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
      for (let turn = nextTurn(); turn; turn = nextTurn()) {
        const wait = Math.min(spacing, nextStart - deps.clock.now());
        if (wait > 0) {
          try {
            await deps.sleep(wait);
          } catch (error) {
            waiting.delete(turn);
            turn.fail(error);
            continue;
          }
          // Asked again: one of a faster lane may have come meanwhile, or this one was given up.
          turn = nextTurn();
          if (!turn) break;
        }
        const started = turn;
        waiting.delete(started);
        running.add(started);
        nextStart = deps.clock.now() + spacing;
        started.start(() => {
          if (running.delete(started)) void handOut();
        });
      }
    } finally {
      handingOut = false;
    }
  }

  return {
    acquire: (lane = "page", { urgency, signal } = {}) =>
      new Promise((resolve, reject) => {
        const leave = () => {
          if (!waiting.delete(turn)) return;
          turn.fail(new Error("aborted"));
          // It may have been the one that held back the others.
          void handOut();
        };
        const turn: Turn = {
          lane,
          urgency,
          start(release) {
            signal?.removeEventListener("abort", leave);
            resolve(release);
          },
          fail(error) {
            signal?.removeEventListener("abort", leave);
            reject(error as Error);
          },
        };
        waiting.add(turn);
        if (urgency) urgency.onRaise = () => void handOut();
        signal?.addEventListener("abort", leave);
        if (signal?.aborted) leave();
        else void handOut();
      }),
  };
}
