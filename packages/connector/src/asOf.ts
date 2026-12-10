/**
 * How fresh a personal result is (`as_of`), on every one of them. `checked` is the app's last heartbeat: without it a quiet day
 * looks like a stuck sync. The warning appears only when it matters: no heartbeat for a day, or a refresh problem in the app.
 */
import { formatClock, toBerlin, type AgentProblem } from "@studium-autopilot/core";
import { dayLabel, instant } from "./format";
import type { SnapshotRecord } from "./store";
import { WARNINGS } from "./text";

export const STALE_AFTER_MS = 24 * 60 * 60_000;

export interface AsOf {
  uploaded: string;
  checked: string;
  app_refreshed?: string;
  problem?: AgentProblem;
  warning?: string;
}

const spoken = (ms: number) => {
  const { date, minute } = toBerlin(ms);
  return `${dayLabel(date)} ${formatClock(minute)}`;
};

export function asOf(record: SnapshotRecord, now: number): AsOf {
  const { lastRefreshAt, problem } = record.snapshot.status;
  const warnings = [
    ...(problem !== null ? [WARNINGS.problem(problem, lastRefreshAt === null ? null : spoken(lastRefreshAt))] : []),
    ...(now - record.checkedAt > STALE_AFTER_MS ? [WARNINGS.stale(spoken(record.checkedAt))] : []),
  ];
  return {
    uploaded: instant(record.uploadedAt),
    checked: instant(record.checkedAt),
    ...(lastRefreshAt !== null ? { app_refreshed: instant(lastRefreshAt) } : {}),
    ...(problem !== null ? { problem } : {}),
    ...(warnings.length ? { warning: warnings.join(" ") } : {}),
  };
}

