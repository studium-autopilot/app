/**
 * The stops a sync run's pieces meet at once (`sync.ts`): the first one ends the taking, a network out of reach is the one
 * reported, and the longest 429/5xx backoff is stored the moment it comes, before the piece that got it cleans up and before the
 * others finish, so a run killed meanwhile still holds the next one back.
 */
import type { Clock } from "@studium-autopilot/core";
import type { RunQueue } from "../alma/session";
import type { NoAnswer } from "../errors";
import type { CrawlEnd } from "./crawlOrder";
import type { RunStop } from "./download";
import { holdBack, unavailableDelay } from "./schedule";
import type { DocumentStore } from "./store";

export interface RunStops {
  store: DocumentStore;
  clock: Clock;
  /** The run's queue for changes to the store: the backoff's write waits its turn there, so it never overwrites a move's state. */
  local: RunQueue;
  /** The first stop a piece met (no login, a 429/5xx, no network), the moment it met it: nothing more is taken after it. */
  stopped: RunStop | null;
  /**
   * The 429/5xx answer any piece got whose backoff is the longest (by `unavailableDelay`, a missing Retry-After by its fallback):
   * it sets the backoff even when another piece stopped first (went offline, timed out) or threw, since pieces at once can each
   * meet a different end.
   */
  unavailable: Extract<RunStop, { reason: "unavailable" }> | null;
  /**
   * The first piece that found ILIAS out of reach (offline, eduVPN): reported over every other stop, whichever came first, since
   * the app closes ILIAS for the run on it.
   */
  unreachable: Extract<RunStop, { reason: NoAnswer }> | null;
  /** 429/5xx runs in a row before this one, for the fallback without a Retry-After. */
  unavailableRuns: number;
  /** The latest write of the backoff (`noteStop`): the piece that met it reports its stop once it is stored. */
  holding: Promise<number> | null;
}

/** A stop a piece met, the moment it met it: nothing more starts, and a longer backoff than the one stored is written at once. */
export function noteStop(run: RunStops, stop: RunStop | CrawlEnd): void {
  if (stop.reason === "budget") return;
  run.stopped ??= stop;
  if (stop.reason === "offline" || stop.reason === "vpn-required") run.unreachable ??= stop;
  if (stop.reason !== "unavailable") return;
  const delay = (answer: { retryAfterSeconds: number | null }) => unavailableDelay(answer.retryAfterSeconds, run.unavailableRuns + 1);
  if (run.unavailable && delay(stop) <= delay(run.unavailable)) return;
  run.unavailable = stop;
  const write = run.local(() => holdRunBack(run, stop));
  // Awaited by the piece that met it (`sync.ts` › doWork); until then a failed write is no unhandled rejection.
  write.catch(() => undefined);
  run.holding = write;
}

/** The run's backoff, stored when a piece meets it and again when the run ends, counted as one run. */
export function holdRunBack(run: RunStops, unavailable: { retryAfterSeconds: number | null }): Promise<number> {
  return holdBack(run.store, run.clock.now(), unavailable.retryAfterSeconds, run.unavailableRuns + 1);
}
