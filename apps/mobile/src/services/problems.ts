/**
 * Package results → the one `RefreshProblem` the screens word. Several steps may fail in one refresh; the most urgent problem
 * wins (a rejected password before a closed university network before being offline before a changed page). A tap download gets
 * its own `DownloadOutcome`. With a closed university network the screens also name the services it closed (`ClosedServices`):
 * each step asks one service, ILIAS or Alma, through that service's session, so the step that answered `vpn-required` names it.
 */
import type { CentralFetchResult } from "@studium-autopilot/core";
import {
  isUniError,
  noAnswerOf,
  type DownloadDocumentResult,
  type FeedRead,
  type LoginAttempt,
  type SyncReport,
  type SyncStop,
} from "@studium-autopilot/uni";
import type { ClosedServices, RefreshProblem } from "../state/connections";
import type { DownloadOutcome } from "../state/documents";

const PRIORITY: readonly RefreshProblem[] = [
  "login-rejected",
  "login-interactive",
  "login-paused",
  "storage-full",
  "folder-gone",
  // The website answered, so the device is online: the specific cause and what to do, before a plain "offline" of another step.
  "vpn-required",
  "offline",
  "rate-limited",
  "server",
  "ilias-changed",
  "alma-changed",
];

export const isRefreshProblem = (value: string): value is RefreshProblem =>
  (PRIORITY as readonly string[]).includes(value);

export function mostUrgent(problems: readonly (RefreshProblem | null)[]): RefreshProblem | null {
  let best: RefreshProblem | null = null;
  for (const problem of problems) {
    if (problem !== null && (best === null || PRIORITY.indexOf(problem) < PRIORITY.indexOf(best))) best = problem;
  }
  return best;
}

export type Service = "ilias" | "alma";

/** The services that answered `vpn-required`, as the hint names them; null for none. */
export function closedServices(closed: Readonly<Record<Service, boolean>>): ClosedServices | null {
  if (closed.ilias && closed.alma) return "both";
  return closed.ilias ? "ilias" : closed.alma ? "alma" : null;
}

/** `closed` with `service` added: a tap download that found ILIAS closed after a refresh that found Alma closed names both. */
export function withClosed(closed: ClosedServices | null, service: Service): ClosedServices {
  return closed === null || closed === service ? service : "both";
}

const changed = (service: Service): RefreshProblem => (service === "ilias" ? "ilias-changed" : "alma-changed");
const byStatus = (status: number | null): RefreshProblem =>
  status === 429 || status === 403 ? "rate-limited" : "server";

export function problemOfError(error: unknown, service: Service): RefreshProblem {
  if (!isUniError(error)) return "server";
  if (error.kind === "aborted") return "offline";
  return noAnswerOf(error) ?? changed(service);
}

export function problemOfAttempt(attempt: LoginAttempt): RefreshProblem {
  if (attempt.kind === "refused") {
    if (attempt.reason === "rejected") return "login-rejected";
    if (attempt.reason === "interactive") return "login-interactive";
    return "login-paused";
  }
  const outcome = attempt.outcome;
  switch (outcome.kind) {
    case "ok":
      return "server";
    case "rejected":
    case "missing-credentials":
      return "login-rejected";
    case "interactive":
      return "login-interactive";
    case "unclear":
      return "login-paused";
    case "unavailable":
      if (outcome.error === "vpn-required") return "vpn-required";
      return outcome.error === "network" || outcome.error === "timeout" ? "offline" : byStatus(outcome.status);
  }
}

export function problemOfRead(read: Exclude<FeedRead, { kind: "ok" }>, service: Service): RefreshProblem {
  if (read.kind === "login-failed") return problemOfAttempt(read.attempt);
  if (read.kind === "unavailable") return byStatus(read.status);
  return changed(service);
}

export function problemOfCentral(result: CentralFetchResult): RefreshProblem | null {
  if (result.kind !== "failed") return null;
  if (result.error.kind === "offline") return "offline";
  // A broken export is the author's problem, shown as stale central data, not as a refresh problem.
  return result.error.kind === "http" && result.error.status >= 500 ? "server" : null;
}

function problemOfStop(stop: SyncStop): RefreshProblem | null {
  switch (stop.reason) {
    case "budget":
    case "aborted":
      return null;
    case "backoff":
      return "rate-limited";
    case "unavailable":
      return byStatus(stop.status);
    case "login":
      return stop.attempt ? problemOfAttempt(stop.attempt) : "ilias-changed";
    case "offline":
    case "vpn-required":
      return stop.reason;
  }
}

export function problemOfSync(report: SyncReport): RefreshProblem | null {
  const fromStop = report.stop ? problemOfStop(report.stop) : null;
  const unknownPages = (report.problems.listings.unknown ?? 0) > 0 ? "ilias-changed" : null;
  const storage = (report.problems.downloads["file-system"] ?? 0) > 0 ? "storage-full" : null;
  return mostUrgent([fromStop, unknownPages, storage]);
}

/** How a tap download ended (`DownloadOutcome`); a run-wide stop becomes its refresh problem. */
export function outcomeOfDownload(result: DownloadDocumentResult): DownloadOutcome {
  switch (result.kind) {
    case "ok":
      return "done";
    case "busy":
      return "busy";
    case "gone":
    case "unknown-document":
      return "gone";
    case "stopped":
      return problemOfStop(result.stop) ?? "failed";
    case "failed":
      switch (result.problem) {
        case "not-found":
          return "gone";
        case "no-access":
        case "too-large":
          return result.problem;
        case "not-a-file":
        case "not-downloadable":
        case "blocked-host":
          return "not-a-file";
        case "file-system":
          return "storage-full";
        case "network":
          return "offline";
        case "incomplete":
        case "unknown":
          return "failed";
      }
  }
}
