/**
 * One refresh. Its parts run side by side, and each shows what it brought as soon as it is stored: the central data, the Alma
 * timetable feed and the ILIAS calendar feed (its sessions are matched against both timetables, so it is read once those are
 * there), the documents, and Alma's page "Belegungen" (once a day, not in the background task). Each service has its own throttle,
 * and logins take turns (`uniAccess.ts`). Only then the ILIAS calendar is read again, when the sync taught it new modules (not in
 * the background task). The demo runs them in turn: its second sync publishes what its feeds then compare.
 *
 * Each part keeps the old state when it fails and reports a `RefreshProblem`; the most urgent one is shown. The run notes the
 * services that answered `vpn-required` (outside the university network without eduVPN), so the hint names them
 * (`ClosedServices`), and asks none of them again. The run ends with its `RefreshOutcome`: whether anything came from ILIAS or
 * Alma. The caller (`createAppStore`) keeps it single-flight. A background run gets one budget for everything; later rounds of the
 * background task continue the documents (`services/backgroundRounds.ts`), and the next refresh goes on from where the last one
 * stopped. Each timetable a step replaces is compared with the stored one; at the end the changes not told yet ring with what
 * changed in ILIAS (`services/changes.ts`), after the mandatory dates the refresh moved (`services/dateChanges.ts`).
 */
import { berlinToday, CENTRAL_READER_VERSION, type StudyData, type Timetable } from "@studium-autopilot/core";
import { createRunQueue, type RunQueue, type SyncProgress, type SyncReport } from "@studium-autopilot/uni";

import { loadReference } from "../data/referenceRepo";
import type { FeedLog, RefreshKind, RefreshOutcome, RefreshProblem, RefreshRun } from "../state/connections";
import { backgroundBudget, backgroundStop, leftFor, logRun, RUNS_KEPT, type BackgroundRound } from "./backgroundRounds";
import { applyCentral, centralStatus, forgetOtherReader, liveCentralSource } from "./central";
import { noteTimetableChanges, tellChanges } from "./changes";
import { demoCentralSourceOf } from "./demoCentral";
import { publishDemoVersion } from "./demo";
import { refreshDocumentsView, runSync } from "./documents";
import { NO_ENROLLMENTS } from "./enrollments";

import { notifyNewDocuments, replanNotifications, tellDateChanges } from "./notifications";
import { moveOldTicks } from "./planActions";
import { countUnread } from "./mail";
import { mostUrgent, problemOfCentral, problemOfSync } from "./problems";
import { chainedCounts, reading, showProgress, step } from "./refreshStatus";
import { accessOf, setDevice, setDevices, type Runtime } from "./runtime";
import type { UniAccess } from "./uniAccess";

export interface RefreshRequest {
  /** "central": only the central data, at the first start, so the interests step has the groups before the first full refresh. */
  scope: "all" | "documents" | "central";
  /** "user" may retry a paused login; "background" gets one budget for everything and notifies new documents. */
  kind: RefreshKind;
  /** Started while the student uses the app (`ConnectionsSnapshot.refresh.silent`). */
  silent?: true;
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

async function centralStep(rt: Runtime, storing: RunQueue): Promise<RefreshProblem | null> {
  const { clock } = rt.deps;
  const forgot = await storing(async () => {
    const other = await forgetOtherReader(rt.db, rt.device.centralReader);
    if (other) rt.reference = await loadReference(rt.db);
    return other;
  });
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
  await storing(() => storeCentral(rt, result, forgot, before));
  return problemOfCentral(result);
}

async function storeCentral(
  rt: Runtime,
  result: Parameters<typeof applyCentral>[1],
  forgot: boolean,
  before: Timetable,
): Promise<void> {
  const { clock } = rt.deps;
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
    rt.changed();
  }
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
  type FeedSteps,
  type RunContext,
} from "./refreshFeeds";

const unknownItemsOf = (report: SyncReport) =>
  Object.values(report.unknownTypes).reduce((sum, count) => sum + count, 0);

interface DocumentStepResult {
  problem: RefreshProblem | null;
  report: SyncReport | null;
  downloads: number;
  unknownItems: number;
}

const NOTHING = Promise.resolve(null);
const NO_DOCUMENTS: DocumentStepResult = { problem: null, report: null, downloads: 0, unknownItems: 0 };
const NO_FEEDS: FeedSteps = { problems: [], log: {}, modules: null, closed: OPEN, reached: 0, enrollments: null };

async function documentStep(
  rt: Runtime,
  access: UniAccess | null,
  budgetMs: number,
  signal: AbortSignal | null,
): Promise<DocumentStepResult> {
  // While the files move between the device and iCloud Drive, a sync would take moved files for deleted ones.
  if (!access || rt.device.documentStorage.moving) return NO_DOCUMENTS;
  step(rt, "documents");
  let shownAt = rt.deps.clock.now();
  let files = 0;
  // The demo's second sync (`publishDemoVersion`) counts on from the first.
  const counts = chainedCounts();
  const onProgress = (p: SyncProgress) => {
    showProgress(rt, counts.of(p));
    // The university took the password just now: the mail server may be asked with it, too, while the documents still load.
    if (access.passwordTaken()) void countUnread(rt, true);
    // The first new file shows at once, a long first sync's as they arrive, never only at the end.
    const first = files === 0 && p.downloaded > 0;
    files = p.downloaded;
    if (first || rt.deps.clock.now() - shownAt >= VIEW_INTERVAL_MS) {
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
async function demoTimetableAgain(rt: Runtime, { access, storing }: RunContext): Promise<RefreshProblem | null> {
  if (!rt.device.demo || !comparesAlma(rt) || !access) return null;
  const timetable = await almaStep(
    rt,
    { access, credentials: rt.credentials },
    storing,
    feedHorizon(berlinToday(rt.deps.clock)),
  );
  return timetable.kind === "problem" ? timetable.problem : null;
}

/**
 * `startedAt`: the time the caller counts the refresh from; the log's line carries the same, or `ownRefreshDueAt` wouldn't know the
 * run. `timetable`: the student's merged timetable as the screens show it, for telling the changes that concern it.
 */
export async function runRefresh(
  rt: Runtime,
  request: RefreshRequest,
  startedAt: number,
  study: () => StudyData,
  timetable: () => Timetable,
): Promise<RefreshOutcome> {
  const { clock } = rt.deps;
  const background = request.kind === "background";
  const context: RunContext = {
    access: accessOf(rt, request.kind === "user" ? "user" : "background"),
    background,
    storing: createRunQueue(),
  };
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
  const syncDocumentsPart = (): Promise<DocumentStepResult> => {
    const budget = background
      ? Math.max(MIN_DOCUMENT_BUDGET_MS, deadline - clock.now())
      : rt.deps.noBackgroundRefresh
        ? Number.POSITIVE_INFINITY
        : FOREGROUND_DOCUMENT_BUDGET_MS;
    // In the background a download that runs past the budget, or past the end iOS sets, is aborted instead of cut off.
    const stop = background ? backgroundStop(budget, request.expired) : null;
    return guarded(
      "documents",
      () => documentStep(rt, context.access, budget, stop?.signal ?? null),
      NO_DOCUMENTS,
    ).finally(() => stop?.release());
  };
  // Steps that read something new from ILIAS or Alma: none, with a problem, is the outcome "failed".
  let reached = 0;
  let outcome: RefreshOutcome;
  try {
    const central =
      request.scope === "documents" ? null : guarded("central", () => centralStep(rt, context.storing), null);
    if (central) step(rt, "central");
    // The demo's parts run in turn, see above.
    if (rt.device.demo) await central;
    const feeding =
      request.scope === "all" ? guarded("feeds", () => feedSteps(rt, context, central ?? NOTHING), NO_FEEDS) : null;
    // Its own part, so a slow Alma login holds up nothing: the documents don't wait for it, nor does what the feeds brought.
    const enrolling = feeding?.then((fed) =>
      fed.enrollments ? guarded("feeds", fed.enrollments, NO_ENROLLMENTS) : null,
    );
    if (rt.device.demo) await feeding;
    // The first start's fetch ends with the central data: the documents come with the full refresh after setup.
    const syncing = request.scope === "central" ? null : syncDocumentsPart();
    problems.push((await central) ?? null);
    const fed = await feeding;
    if (fed) {
      problems.push(...fed.problems);
      feeds = fed.log;
      knownModules = fed.modules;
      closed = fed.closed;
      reached += fed.reached;
    }
    reading(rt, false);
    const documents = await syncing;
    if (documents) {
      downloads = documents.downloads;
      unknownItems = documents.unknownItems;
      left = leftFor(documents.report, request.expired);
      if (documents.report && documents.report.listed + documents.report.downloaded > 0) reached++;
      problems.push(documents.problem);
      closed = closing(closed, "ilias", documents.problem);
      const enrolled = await enrolling;
      if (enrolled) {
        problems.push(enrolled.problem);
        feeds = { ...feeds, ...enrolled.log };
        reached += enrolled.reached;
        closed = closing(closed, "alma", enrolled.problem);
      }
      // Alma closed or out of reach in this run: asking again would only wait out the same limit.
      const demoAgain = closed.alma ? null : await guarded("feeds", () => demoTimetableAgain(rt, context), null);
      problems.push(demoAgain);
      closed = closing(closed, "alma", demoAgain);
      // In the background the documents had the rest of the budget; the next refresh reads the calendar with what they taught.
      if (!background && !closed.ilias && knownModules !== null) {
        const known = knownModules;
        const again = await guarded("feeds", () => calendarAgain(rt, context, known), { problem: null });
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
    const { feedsReadAt } = rt.uni.refresh;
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
      reading: false,
      step: null,
      progress: null,
      downloaded: downloads,
      outcome,
      lastSuccessAt: rt.device.lastSuccessAt,
      problem,
      closed: shut,
    };
    await replanNotifications(rt, study).catch(() => undefined);
    await tellDateChanges(rt, study).catch((error: unknown) => rt.deps.onError?.(error, "notifications"));
    await tellChanges(rt, timetable, startedAt).catch((error: unknown) => rt.deps.onError?.(error, "notifications"));
    rt.changed();
  }
  return outcome;
}
