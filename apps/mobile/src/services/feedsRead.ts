/**
 * When each feed was last read, kept apart from the last successful refresh: that one also counts the first start's central fetch
 * and Unterlagen's own refresh, which read no feed, so Heute said "keine" for deadlines never loaded and called an old timetable
 * fresh (review of #142).
 */
import type { FeedLog, FeedsReadAt, RefreshRun } from "../state/connections";
import { RUNS_KEPT } from "./backgroundRounds";

export const NEVER_READ: FeedsReadAt = { ilias: null, alma: null };

/** After a refresh that read what `feeds` logs. */
export function feedsReadNow(before: FeedsReadAt, feeds: FeedLog, now: number): FeedsReadAt {
  return { ilias: feeds.ilias ? now : before.ilias, alma: feeds.alma ? now : before.alma };
}

/**
 * For an install from before it was kept: the newest logged run (`runs`, newest first) that read each. A full log without any may
 * have dropped it (a week at home without eduVPN), so the last success stands in; a shorter one shows there was none.
 */
export function feedsReadBefore(runs: readonly RefreshRun[], lastSuccessAt: number | null): FeedsReadAt {
  const last = (feed: "ilias" | "alma") => runs.find((run) => run.feeds?.[feed])?.startedAt ?? null;
  const read = { ilias: last("ilias"), alma: last("alma") };
  const dropped = read.ilias === null && read.alma === null && runs.length >= RUNS_KEPT;
  return dropped ? { ilias: lastSuccessAt, alma: lastSuccessAt } : read;
}
