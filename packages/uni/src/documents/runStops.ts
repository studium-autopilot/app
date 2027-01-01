/**
 * The stops a sync run's pieces meet at once (`sync.ts`): the first one ends the taking, a network out of reach is the one
 * reported, and a 429/5xx backoff is stored the moment it comes, before the piece that got it cleans up and before the others
 * finish, so a run killed meanwhile still holds the next one back.
 */
import type { Clock } from "@studium-autopilot/core";
import type { NoAnswer } from "../errors";
import type { CrawlEnd } from "./crawlOrder";
import type { RunStop } from "./download";
import { holdBack } from "./schedule";
import type { DocumentStore } from "./store";

export interface RunStops {
  store: DocumentStore;
  clock: Clock;
  /** The first stop a piece met (no login, a 429/5xx, no network), the moment it met it: nothing more is taken after it. */
  stopped: RunStop | null;
  /**
   * Every 429/5xx answer the run's pieces got: the longest backoff of them is stored (`holdBack`), also when another piece stopped
   * first (went offline, timed out) or threw, since pieces at once can each meet a different end.
   */
  unavailable: Unavailable[];
  /**
   * The first piece that found ILIAS out of reach (offline, eduVPN): reported over every other stop, whichever came first, since
   * the app closes ILIAS for the run on it.
   */
  unreachable: Extract<RunStop, { reason: NoAnswer }> | null;
  /** The run's place among the 429/5xx runs in a row, from its first stored backoff: every later write counts it there, once. */
  registered: number | null;
  /**
   * The latest write of the backoff: the run's writes follow each other (the first registers the run, `registered`), never wait
   * for a file's placement, and the piece that met a 429/5xx reports its stop once it is stored.
   */
  holding: Promise<Held | null> | null;
}

type Unavailable = Extract<RunStop, { reason: "unavailable" }>;

/** The backoff stored: until when, and the answer it follows. */
export interface Held {
  until: number;
  answer: Unavailable;
}

/**
 * A stop a piece met, the moment it met it: nothing more starts, and a 429/5xx's backoff is written at once. Ends once that is
 * stored; a write that failed is told where `holding` is awaited.
 */
export async function noteStop(run: RunStops, stop: RunStop | CrawlEnd): Promise<void> {
  if (stop.reason === "budget") return;
  run.stopped ??= stop;
  if (stop.reason === "offline" || stop.reason === "vpn-required") run.unreachable ??= stop;
  if (stop.reason !== "unavailable") return;
  // A download's stop comes again: when its transfer ends, when the download does (`DownloadHalt`) and when the piece returns it.
  if (!run.unavailable.includes(stop)) {
    run.unavailable.push(stop);
    void holdRunBack(run);
  }
  await run.holding?.catch(() => undefined);
}

/** The run's backoff, stored when a piece meets a 429/5xx and again when the run ends, counted as one run; null without any. */
export function holdRunBack(run: RunStops): Promise<Held | null> {
  const write = (run.holding ?? Promise.resolve(null)).catch(() => null).then(() => storeBackoff(run));
  // Awaited by the piece that met it (`sync.ts` › doWork) or the run's end; until then a failed write is no unhandled rejection.
  write.catch(() => undefined);
  run.holding = write;
  return write;
}

async function storeBackoff(run: RunStops): Promise<Held | null> {
  const [first, ...rest] = run.unavailable;
  if (!first) return null;
  const held = await holdBack(run.store, run.clock.now(), [first, ...rest], run.registered);
  run.registered = held.runs;
  return { until: held.until, answer: held.longest };
}
