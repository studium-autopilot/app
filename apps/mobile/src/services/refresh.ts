/**
 * One refresh, in this order: central data → the Alma timetable feed and the ILIAS calendar feed, asked at once (its sessions are
 * matched against the fresh timetable, so it is read once that is there) → documents, and beside them Alma's page "Belegungen"
 * (once a day, not in the background task; each service has its own throttle, and their logins take turns, `uniAccess.ts`) → the
 * ILIAS calendar again when the sync taught it new modules (not in the background task). Each
 * step keeps the old state when it fails and reports a `RefreshProblem`; the most urgent one is shown. A service that answered
 * `vpn-required` (outside the university network without eduVPN) or `offline` is left out for the rest of the run, its next step
 * would only wait out the same limit, and the run notes the closed ones, so the hint names them (`ClosedServices`). The run
 * ends with its `RefreshOutcome`: whether anything came from ILIAS or Alma. The caller (`createAppStore`) keeps it single-flight. A
 * background run gets one budget for everything and spends what is left on the documents; later rounds of the background task
 * continue them (`services/backgroundRounds.ts`), and the next refresh goes on from where the last one stopped. Each timetable a step replaces is compared with the stored one; at the end the changes not told yet ring with what
 * changed in ILIAS (`services/changes.ts`), after the mandatory dates the refresh moved (`services/dateChanges.ts`).
 */
import { berlinToday, CENTRAL_READER_VERSION, type StudyData, type Timetable } from "@studium-autopilot/core";
import { type SyncProgress, type SyncReport, type Trigger } from "@studium-autopilot/uni";

import { loadReference } from "../data/referenceRepo";
import type { FeedLog, RefreshKind, RefreshOutcome, RefreshProblem, RefreshRun } from "../state/connections";
import { feedsReadNow } from "./feedsRead";
import { backgroundBudget, backgroundStop, leftFor, logRun, type BackgroundRound } from "./backgroundRounds";
import { applyCentral, centralStatus, forgetOtherReader, liveCentralSource } from "./central";
import { noteTimetableChanges, tellChanges } from "./changes";
import { demoCentralSourceOf } from "./demoCentral";
import { publishDemoVersion } from "./demo";
import { refreshDocumentsView, runSync } from "./documents";
import { NO_ENROLLMENTS, type EnrollmentStep } from "./enrollments";

import { notifyNewDocuments, replanNotifications, tellDateChanges } from "./notifications";
import { moveOldTicks } from "./planActions";
import { mostUrgent, problemOfCentral, problemOfSync } from "./problems";
import { chainedCounts, showProgress, step } from "./refreshStatus";
import { accessOf, setDevice, setDevices, type Runtime } from "./runtime";

export interface RefreshRequest {
  /** "central": only the central data, at the first start, so the interests step has the groups before the first full refresh. */
  scope: "all" | "documents" | "central";
  /** "user" may retry a paused login; "background" gets one budget for everything and notifies new documents. */
  kind: RefreshKind;
  /** Fires when iOS ends the background task early. */
  expired?: AbortSignal;
  /** A later round of the background task: the documents alone (`scope` "documents"), logged into the task's line. */
  round?: BackgroundRound;
}

/**
 * A foreground refresh may take its time on the documents; the screen shows the progress. Where no background refresh continues
 * what it leaves (`AppStoreDeps.noBackgroundRefresh`), it has no budget: the first sync of many modules must finish.
 */
const FOREGROUND_DOCUMENT_BUDGET_MS = 5 * 60_000;
const MIN_DOCUMENT_BUDGET_MS = 3_000;
const VIEW_INTERVAL_MS = 3_000;
/** Finished refreshes kept for Einstellungen, newest first. */
const RUNS_KEPT = 20;

async function centralStep(rt: Runtime): Promise<RefreshProblem | null> {
  const { clock } = rt.deps;
  const forgot = await forgetOtherReader(rt.db, rt.device.centralReader);
  if (forgot) rt.reference = await loadReference(rt.db);
  // Taken after a new reader forgot the old data: a reader's first read is a baseline, not a list of changes.
  const before = rt.reference.timetables.central;
  // The web harness's central scenario only once the demo student synced: paused at the start, the demo would have no data.
  const source = rt.device.demo
    ? demoCentralSourceOf(
        rt.deps.demoVariant,
        clock,
        rt.device.demoPublished ? rt.deps.demoScenarios?.central : undefined,
      )
    : liveCentralSource({ get: rt.deps.centralGet, sha256: rt.deps.sha256, utf8: rt.deps.utf8, clock });
  const result = await source(rt.reference.checksums);
  const applied = await applyCentral(rt.db, result, clock.now());
  if (applied.updated.includes("quellen.json")) {
    rt.device = { ...rt.device, sourceGroupsReader: CENTRAL_READER_VERSION };
  }
  // Remember the new reader version only once `quellen.json` was read by it, so a failed offline upgrade keeps legacy normalization.
  if (
    forgot &&
    result.kind === "ok" &&
    !applied.failed.includes("quellen.json") &&
    result.files["quellen.json"].status !== "absent"
  ) {
    await setDevice(rt, "centralReader", CENTRAL_READER_VERSION);
  }
  await setDevice(rt, "central", centralStatus(result, applied, rt.device.central, clock.now()));
  if (applied.updated.length > 0) {
    rt.reference = await loadReference(rt.db);
    await noteTimetableChanges(rt, before, rt.reference.timetables.central);
    await moveOldTicks(rt);
  }
  return problemOfCentral(result);
}

import {
  almaAsBefore,
  almaStep,
  calendarAgain,
  closing,
  comparesAlma,
  feedHorizon,
  feedSteps,
  OPEN,
  vpnClosed,
} from "./refreshFeeds";

const unknownItemsOf = (report: SyncReport) =>
  Object.values(report.unknownTypes).reduce((sum, count) => sum + count, 0);

interface DocumentStepResult {
  problem: RefreshProblem | null;
  report: SyncReport | null;
  downloads: number;
  unknownItems: number;
}

async function documentStep(
  rt: Runtime,
  trigger: Trigger,
  budgetMs: number,
  signal: AbortSignal | null,
): Promise<DocumentStepResult> {
  const access = accessOf(rt, trigger);
  // While the files move between the device and iCloud Drive, a sync would take moved files for deleted ones.
  if (!access || rt.device.documentStorage.moving)
    return { problem: null, report: null, downloads: 0, unknownItems: 0 };
  step(rt, "documents");
  let shownAt = rt.deps.clock.now();
  // The demo's second sync (`publishDemoVersion`) counts on from the first.
  const counts = chainedCounts();
  const onProgress = (p: SyncProgress) => {
    showProgress(rt, counts.of(p));
    // A long first sync shows its files as they arrive, not only at the end.
    if (rt.deps.clock.now() - shownAt >= VIEW_INTERVAL_MS) {
      shownAt = rt.deps.clock.now();
      void refreshDocumentsView(rt).then(
        () => rt.changed(),
        () => undefined,
      );
    }
  };
  const sync = async () => {
    const report = await runSync(rt, access.client, budgetMs, onProgress, signal);
    counts.ended(report);
    return report;
  };
  const report = await sync();
  const demoReport = await publishDemoVersion(rt, report, sync);
  await refreshDocumentsView(rt);
  return {
    problem: mostUrgent([problemOfSync(report), demoReport && problemOfSync(demoReport)]),
    report,
    downloads: report.downloaded + (demoReport?.downloaded ?? 0),
    unknownItems: unknownItemsOf(report) + (demoReport ? unknownItemsOf(demoReport) : 0),
  };
}

/**
 * The demo's second revision also cancels and moves a session in the shown week: while its comparison is due (the
 * documents step published it, or a killed refresh did and this one read no timetable), the timetable is read again, so the
 * refresh shows them as changes, as it shows "neue Fassung".
 */
async function demoTimetableAgain(rt: Runtime, trigger: Trigger): Promise<RefreshProblem | null> {
  const access = accessOf(rt, trigger);
  if (!rt.device.demo || !comparesAlma(rt) || !access) return null;
  const timetable = await almaStep(
    rt,
    { access, credentials: rt.credentials },
    feedHorizon(berlinToday(rt.deps.clock)),
  );
  return timetable.kind === "problem" ? timetable.problem : null;
}

/** `timetable`: the student's merged timetable as the screens show it, for telling the changes that concern it. */
export async function runRefresh(
  rt: Runtime,
  request: RefreshRequest,
  study: () => StudyData,
  timetable: () => Timetable,
): Promise<RefreshOutcome> {
  const { clock } = rt.deps;
  const startedAt = clock.now();
  const background = request.kind === "background";
  const trigger: Trigger = request.kind === "user" ? "user" : "background";
  const deadline = startedAt + backgroundBudget(request.round);
  const problems: (RefreshProblem | null)[] = [];
  let failure: RefreshRun["failure"] = null;
  let downloads = 0;
  let unknownItems = 0;
  let left: number | null = null;
  let feeds: FeedLog = {};
  let knownModules: number | null = null;
  let closed = request.scope === "documents" ? almaAsBefore(rt.uni.refresh) : OPEN;
  // A step that throws (a storage error, a bug) must not end the refresh with the spinner on; the old state stays. The run log
  // keeps the step and the error's name, never its message.
  const guarded = async <T>(where: string, work: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      rt.deps.onError?.(error, where);
      failure ??= { step: where, error: error instanceof Error ? error.name : typeof error };
      problems.push("server");
      return fallback;
    }
  };
  // Steps that read something new from ILIAS or Alma: none, with a problem, is the outcome "failed".
  let reached = 0;
  let enrolled: Promise<EnrollmentStep> | null = null;
  let outcome: RefreshOutcome;
  try {
    if (request.scope !== "documents") {
      step(rt, "central");
      problems.push(await guarded("central", () => centralStep(rt), null));
    }
    if (request.scope === "all") {
      const fed = await guarded("feeds", () => feedSteps(rt, trigger, background), {
        problems: [],
        log: {},
        modules: null,
        closed: OPEN,
        reached: 0,
        enrollments: null,
      });
      if (fed.enrollments) enrolled = guarded("feeds", fed.enrollments, NO_ENROLLMENTS);
      problems.push(...fed.problems);
      feeds = fed.log;
      knownModules = fed.modules;
      closed = fed.closed;
      reached += fed.reached;
    }
    // The first start's fetch ends here: the documents come with the full refresh after setup.
    if (request.scope !== "central") {
      const budget = background
        ? Math.max(MIN_DOCUMENT_BUDGET_MS, deadline - clock.now())
        : rt.deps.noBackgroundRefresh
          ? Number.POSITIVE_INFINITY
          : FOREGROUND_DOCUMENT_BUDGET_MS;
      // In the background a download that runs past the budget, or past the end iOS sets, is aborted instead of cut off.
      const stop = background && !closed.ilias ? backgroundStop(budget, request.expired) : null;
      const skipped: DocumentStepResult = { problem: null, report: null, downloads: 0, unknownItems: 0 };
      const documents = closed.ilias
        ? skipped
        : await guarded("documents", () => documentStep(rt, trigger, budget, stop?.signal ?? null), skipped).finally(
            () => stop?.release(),
          );
      downloads = documents.downloads;
      unknownItems = documents.unknownItems;
      left = leftFor(documents.report, request.expired);
      if (documents.report && documents.report.listed + documents.report.downloaded > 0) reached++;
      problems.push(documents.problem);
      closed = closing(closed, "ilias", documents.problem);
      if (enrolled) {
        // Shown only while the documents are done before Alma.
        step(rt, "enrollments");
        const read = await enrolled;
        enrolled = null;
        problems.push(read.problem);
        feeds = { ...feeds, ...read.log };
        reached += read.reached;
        closed = closing(closed, "alma", read.problem);
      }
      // Alma closed or out of reach in this run: asking again would only wait out the same limit.
      const demoAgain = closed.alma ? null : await guarded("feeds", () => demoTimetableAgain(rt, trigger), null);
      problems.push(demoAgain);
      closed = closing(closed, "alma", demoAgain);
      // In the background the documents had the rest of the budget; the next refresh reads the calendar with what they taught.
      if (!background && !closed.ilias && knownModules !== null) {
        const known = knownModules;
        const again = await guarded("feeds", () => calendarAgain(rt, trigger, known), { problem: null });
        problems.push(again.problem);
        closed = closing(closed, "ilias", again.problem);
        if (again.log) {
          feeds = { ...feeds, ilias: again.log };
          reached++;
        }
      }
      if (background && documents.report)
        await guarded("notifications", () => notifyNewDocuments(rt, documents.report as SyncReport), undefined);
    }
  } finally {
    const found = mostUrgent(problems);
    outcome = found === null ? "done" : reached > 0 ? "partial" : "failed";
    const closedNow = found === "vpn-required" ? vpnClosed(closed) : null;
    const run: RefreshRun = {
      kind: request.kind,
      startedAt,
      ms: clock.now() - startedAt,
      problem: found,
      expired: request.expired?.aborted === true,
      downloads,
      unknownItems,
      failure,
      ...(closedNow ? { closed: closedNow } : {}),
      ...(Object.keys(feeds).length ? { feeds } : {}),
      ...(left !== null ? { left } : {}),
    };
    const runs = logRun(rt.device.refreshRuns, run, request.round, RUNS_KEPT);
    // A round asks ILIAS's documents only: the state shown is its task's, so Alma's problem stays and only a task whose first
    // refresh had none counts as a success.
    const told = request.round ? (runs[0] ?? run) : run;
    const problem = told.problem;
    const shut = told.closed ?? null;
    // One write, kept in memory also when it fails (a full disk): the spinner ends and the reminders follow either way.
    const feedsReadAt = feedsReadNow(rt.uni.refresh.feedsReadAt, feeds, clock.now());
    const marks = {
      feedsReadAt,
      ...(problem === null ? { lastSuccessAt: clock.now() } : {}),
      lastProblem: problem,
      lastClosed: shut,
    };
    await setDevices(rt, { ...marks, refreshRuns: runs }).catch((error: unknown) =>
      rt.deps.onError?.(error, "refresh"),
    );
    rt.uni.refresh = {
      ...rt.uni.refresh,
      running: false,
      step: null,
      progress: null,
      downloaded: downloads,
      outcome,
      lastSuccessAt: rt.device.lastSuccessAt,
      feedsReadAt,
      problem,
      closed: shut,
    };
    await replanNotifications(rt, study()).catch(() => undefined);
    await tellDateChanges(rt, study()).catch((error: unknown) => rt.deps.onError?.(error, "notifications"));
    await tellChanges(rt, timetable(), startedAt).catch((error: unknown) => rt.deps.onError?.(error, "notifications"));
    rt.changed();
  }
  return outcome;
}
