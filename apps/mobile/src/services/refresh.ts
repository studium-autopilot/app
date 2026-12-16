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
import { berlinToday, CENTRAL_READER_VERSION, nextSemester, semesterBounds, semesterOfDate, type IsoDate, type ModuleCode, type StudyData, type Timetable } from "@studium-autopilot/core";
import { ALMA_TIMETABLE_READER, objectModules, type SyncProgress, type SyncReport, type Trigger } from "@studium-autopilot/uni";
import { saveDeviceValues, type DeviceValues } from "../data/deviceRepo";
import { loadReference, replaceEvents, replaceTimetable, upsertEvents } from "../data/referenceRepo";
import type { ClosedServices, FeedLog, RefreshKind, RefreshOutcome, RefreshProblem, RefreshRun } from "../state/connections";
import { backgroundBudget, backgroundStop, leftFor, logRun, type BackgroundRound } from "./backgroundRounds";
import { applyCentral, centralStatus, forgetOtherReader, liveCentralSource } from "./central";
import { noteTimetableChanges, openChangesWith, tellChanges } from "./changes";
import { demoCentralSourceOf } from "./demoCentral";
import { publishDemoVersion } from "./demo";
import { refreshDocumentsView, runSync } from "./documents";
import { enrollmentStep, NO_ENROLLMENTS, type EnrollmentStep } from "./enrollments";
import { refreshAlmaTimetable, refreshIliasCalendar, type AlmaTimetableRead, type FeedDeps, type FeedResult } from "./feeds";
import { notifyNewDocuments, replanNotifications, tellDateChanges } from "./notifications";
import { moveOldTicks } from "./planActions";
import { closedServices, mostUrgent, problemOfCentral, problemOfSync, type Service } from "./problems";
import { chainedCounts, reach, showProgress, step } from "./refreshStatus";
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

/** Calendars expand until the end of the next semester. */
function feedHorizon(today: IsoDate): IsoDate {
  return semesterBounds(nextSemester(semesterOfDate(today))).end;
}

async function centralStep(rt: Runtime): Promise<RefreshProblem | null> {
  const { clock } = rt.deps;
  if (await forgetOtherReader(rt.db, rt.device.centralReader)) {
    await setDevice(rt, "centralReader", CENTRAL_READER_VERSION);
    rt.reference = await loadReference(rt.db);
  }
  // Taken after a new reader forgot the old data: a reader's first read is a baseline, not a list of changes.
  const before = rt.reference.timetables.central;
  // The web harness's central scenario only once the demo student synced: paused at the start, the demo would have no data.
  const source = rt.device.demo
    ? demoCentralSourceOf(rt.deps.demoVariant, clock, rt.device.demoPublished ? rt.deps.demoScenarios?.central : undefined)
    : liveCentralSource({ get: rt.deps.centralGet, sha256: rt.deps.sha256, utf8: rt.deps.utf8, clock });
  const result = await source(rt.reference.checksums);
  const applied = await applyCentral(rt.db, result, clock.now());
  await setDevice(rt, "central", centralStatus(result, applied, rt.device.central, clock.now()));
  if (applied.updated.length > 0) {
    rt.reference = await loadReference(rt.db);
    await noteTimetableChanges(rt, before, rt.reference.timetables.central);
    await moveOldTicks(rt);
  }
  return problemOfCentral(result);
}

interface FeedSteps {
  problems: RefreshProblem[];
  log: FeedLog;
  /** How many ILIAS objects' modules the calendar read knew; null without a read. */
  modules: number | null;
  /** Why the refresh leaves each service's later steps out, if it does. */
  closed: Closed;
  /** Steps that read something new from ILIAS or Alma (a feed). */
  reached: number;
  /** Alma's page "Belegungen", when it is due: read while the documents sync. */
  enrollments: (() => Promise<EnrollmentStep>) | null;
}

/** Per service, the problem a step of it answered that its later steps would only answer again after the same wait; else null. */
type Closed = Readonly<Record<Service, "vpn-required" | "offline" | null>>;
const OPEN: Closed = { ilias: null, alma: null };
/** `closed` with `service` when a step of it answered `vpn-required` or `offline` (each step asks one service). */
const closing = (closed: Closed, service: Service, problem: RefreshProblem | null): Closed =>
  (problem === "vpn-required" || problem === "offline") && closed[service] === null ? { ...closed, [service]: problem } : closed;
/** The services the hint names: those whose network was closed, not those that had no connection. */
const vpnClosed = (closed: Closed): ClosedServices | null =>
  closedServices({ ilias: closed.ilias === "vpn-required", alma: closed.alma === "vpn-required" });
/**
 * Where a refresh of the documents alone starts: it asks ILIAS only, so Alma stays as closed as the last refresh found it, as
 * after a tap download (`withClosed`): started open, it would name ILIAS alone on every page, Anmeldungen and Prüfungen too.
 */
const almaAsBefore = ({ problem, closed }: Runtime["refresh"]): Closed => ({
  ilias: null,
  alma: problem === "vpn-required" && (closed === "alma" || closed === "both") ? "vpn-required" : null,
});

/** Each ILIAS object's module: the memberships page names groups the crawl may not have reached; the crawl's own map wins. */
async function iliasModules(rt: Runtime): Promise<Map<string, ModuleCode>> {
  const groups = rt.iliasGroups.flatMap(({ refId, moduleCode }) => (moduleCode ? [[refId, moduleCode] as const] : []));
  return new Map([...groups, ...(await objectModules(rt.documentStore))]);
}

type Timetables = readonly Timetable[] | Promise<readonly Timetable[]>;

/** `timetables` (Alma's and the central one) as a promise while the Alma step runs beside it, whose label stays till then. */
async function calendarStep(rt: Runtime, deps: FeedDeps, until: IsoDate, timetables: Timetables, modules: ReadonlyMap<string, ModuleCode>): Promise<{ problem: RefreshProblem | null; log?: FeedLog["ilias"] }> {
  let done = false;
  void Promise.resolve(timetables).then(() => done || step(rt, "calendar"), () => undefined);
  try {
    const calendar = await refreshIliasCalendar(deps, until, rt.catalog, modules, timetables);
    if (calendar.kind !== "ok") return { problem: calendar.kind === "problem" ? calendar.problem : null };
    const { events, complete } = calendar.value;
    reach(rt);
    await rt.db.transaction((tx) => (complete ? replaceEvents(tx, "ilias", events) : upsertEvents(tx, "ilias", events)));
    return { problem: null, log: calendar.value.log };
  } finally {
    done = true;
  }
}

/** Both results; the first that threw is rethrown once both have settled, so neither runs on into a refresh that went on. */
async function both<A, B>(a: Promise<A>, b: Promise<B>): Promise<[A, B]> {
  const [first, second] = await Promise.allSettled([a, b]);
  if (first.status === "rejected") throw first.reason;
  if (second.status === "rejected") throw second.reason;
  return [first.value, second.value];
}

/**
 * A sync can teach the app modules of ILIAS objects the calendar read before it didn't know (always on the first sync), which
 * leaves deadlines without their module and sessions unmatched to the timetable until the next refresh. Then the calendar is
 * read again: one GET of the feed, no login.
 */
async function calendarAgain(rt: Runtime, trigger: Trigger, known: number): Promise<{ problem: RefreshProblem | null; log?: FeedLog["ilias"] }> {
  const access = accessOf(rt, trigger);
  const modules = await iliasModules(rt);
  if (!access || modules.size <= known) return { problem: null };
  const until = feedHorizon(berlinToday(rt.deps.clock));
  const timetables = [rt.reference.timetables.alma, rt.reference.timetables.central];
  const calendar = await calendarStep(rt, { access, credentials: rt.credentials }, until, timetables, modules);
  if (calendar.log) rt.reference = await loadReference(rt.db);
  return calendar;
}

/**
 * Whether an Alma read is compared with the stored timetable. The demo's exceptions move with the week, so the demo compares once:
 * at the first read after it published its second revision (docs/demo.md), in whichever refresh that is. A refresh killed after
 * the publication leaves it to the next one, so the cancelled and the moved lecture never come without their changes.
 */
const comparesAlma = (rt: Runtime): boolean => !rt.device.demo || (rt.device.demoPublished && !rt.device.demoTimetableCompared);

/**
 * The Alma timetable feed: the new read replaces the stored one, in memory at once too (a later step failing must not leave the
 * old one to be compared again), and what changed joins the open changes (`comparesAlma`). A new reader's first read is a
 * baseline. The timetable and what it changed are stored in one transaction: killed between them, the next read would compare the
 * new timetable with itself and lose the changes.
 */
async function almaStep(rt: Runtime, deps: FeedDeps, until: IsoDate): Promise<FeedResult<AlmaTimetableRead>> {
  step(rt, "timetable");
  const before = rt.reference.timetables.alma;
  const timetable = await refreshAlmaTimetable(deps, until, rt.catalog, before);
  if (timetable.kind !== "ok") return timetable;
  const after = timetable.value.timetable;
  const baseline = rt.device.almaReader !== ALMA_TIMETABLE_READER;
  const compares = !baseline && comparesAlma(rt);
  const open = compares ? openChangesWith(rt, before, after) : null;
  const values: Partial<DeviceValues> = {
    ...(baseline ? { almaReader: ALMA_TIMETABLE_READER } : {}),
    ...(open ? { sessionChanges: open } : {}),
    ...(compares && rt.device.demo ? { demoTimetableCompared: true } : {}),
  };
  await rt.db.transaction(async (tx) => {
    await replaceTimetable(tx, "alma", after);
    await saveDeviceValues(tx, values);
  });
  rt.device = { ...rt.device, ...values };
  rt.reference = { ...rt.reference, timetables: { ...rt.reference.timetables, alma: after } };
  return timetable;
}

async function feedSteps(rt: Runtime, trigger: Trigger, background: boolean): Promise<FeedSteps> {
  const access = accessOf(rt, trigger);
  if (!access) return { problems: [], log: {}, modules: null, closed: OPEN, reached: 0, enrollments: null };
  const deps = { access, credentials: rt.credentials };
  const today = berlinToday(rt.deps.clock);
  const until = feedHorizon(today);
  const problems: RefreshProblem[] = [];
  const log: FeedLog = {};

  // Both feeds at once, each through its own service's session and throttle: a closed network costs one wait, not one per
  // service. The calendar is read, and its link's renewal logs in, only after the Alma step (one login at a time).
  const modules = await iliasModules(rt);
  const almaRead = almaStep(rt, deps, until).then((read) => {
    if (read.kind === "ok") reach(rt);
    return read;
  });
  const timetables = almaRead.then(() => [rt.reference.timetables.alma, rt.reference.timetables.central]);
  const [timetable, calendar] = await both(almaRead, calendarStep(rt, deps, until, timetables, modules));
  if (timetable.kind === "ok") log.alma = timetable.value.log;
  else if (timetable.kind === "problem") problems.push(timetable.problem);
  if (calendar.log) log.ilias = calendar.log;
  if (calendar.problem) problems.push(calendar.problem);
  const reached = (timetable.kind === "ok" ? 1 : 0) + (calendar.log ? 1 : 0);

  if (calendar.log || timetable.kind === "ok") rt.reference = await loadReference(rt.db);
  const closed = closing(closing(OPEN, "ilias", calendar.problem), "alma", timetable.kind === "problem" ? timetable.problem : null);

  const due = !background && !closed.alma && rt.device.enrollments?.on !== today;
  return { problems, log, modules: modules.size, closed, reached, enrollments: due ? () => enrollmentStep(rt, access, today) : null };
}

const unknownItemsOf = (report: SyncReport) => Object.values(report.unknownTypes).reduce((sum, count) => sum + count, 0);

interface DocumentStepResult {
  problem: RefreshProblem | null;
  report: SyncReport | null;
  downloads: number;
  unknownItems: number;
}

async function documentStep(rt: Runtime, trigger: Trigger, budgetMs: number, signal: AbortSignal | null): Promise<DocumentStepResult> {
  const access = accessOf(rt, trigger);
  // While the files move between the device and iCloud Drive, a sync would take moved files for deleted ones.
  if (!access || rt.device.documentStorage.moving) return { problem: null, report: null, downloads: 0, unknownItems: 0 };
  step(rt, "documents");
  let shownAt = rt.deps.clock.now();
  // The demo's second sync (`publishDemoVersion`) counts on from the first.
  const counts = chainedCounts();
  const onProgress = (p: SyncProgress) => {
    showProgress(rt, counts.of(p));
    // A long first sync shows its files as they arrive, not only at the end.
    if (rt.deps.clock.now() - shownAt >= VIEW_INTERVAL_MS) {
      shownAt = rt.deps.clock.now();
      void refreshDocumentsView(rt).then(() => rt.changed(), () => undefined);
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
 * The demo's second revision also cancels and moves a session in the shown week (docs/demo.md): while its comparison is due (the
 * documents step published it, or a killed refresh did and this one read no timetable), the timetable is read again, so the
 * refresh shows them as changes, as it shows "neue Fassung".
 */
async function demoTimetableAgain(rt: Runtime, trigger: Trigger): Promise<RefreshProblem | null> {
  const access = accessOf(rt, trigger);
  if (!rt.device.demo || !comparesAlma(rt) || !access) return null;
  const timetable = await almaStep(rt, { access, credentials: rt.credentials }, feedHorizon(berlinToday(rt.deps.clock)));
  return timetable.kind === "problem" ? timetable.problem : null;
}

/** `timetable`: the student's merged timetable as the screens show it, for telling the changes that concern it. */
export async function runRefresh(rt: Runtime, request: RefreshRequest, study: () => StudyData, timetable: () => Timetable): Promise<RefreshOutcome> {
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
  let closed = request.scope === "documents" ? almaAsBefore(rt.refresh) : OPEN;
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
      const fed = await guarded("feeds", () => feedSteps(rt, trigger, background), { problems: [], log: {}, modules: null, closed: OPEN, reached: 0, enrollments: null });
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
        : rt.deps.noBackgroundRefresh ? Number.POSITIVE_INFINITY : FOREGROUND_DOCUMENT_BUDGET_MS;
      // In the background a download that runs past the budget, or past the end iOS sets, is aborted instead of cut off.
      const stop = background && !closed.ilias ? backgroundStop(budget, request.expired) : null;
      const skipped: DocumentStepResult = { problem: null, report: null, downloads: 0, unknownItems: 0 };
      const documents = closed.ilias
        ? skipped
        : await guarded("documents", () => documentStep(rt, trigger, budget, stop?.signal ?? null), skipped).finally(() => stop?.release());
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
      if (background && documents.report) await guarded("notifications", () => notifyNewDocuments(rt, documents.report as SyncReport), undefined);
    }
  } finally {
    const found = mostUrgent(problems);
    outcome = found === null ? "done" : reached > 0 ? "partial" : "failed";
    const closedNow = found === "vpn-required" ? vpnClosed(closed) : null;
    const run: RefreshRun = {
      kind: request.kind, startedAt, ms: clock.now() - startedAt, problem: found, expired: request.expired?.aborted === true, downloads,
      unknownItems, failure,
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
    const marks = { ...(problem === null ? { lastSuccessAt: clock.now() } : {}), lastProblem: problem, lastClosed: shut };
    await setDevices(rt, { ...marks, refreshRuns: runs }).catch((error: unknown) => rt.deps.onError?.(error, "refresh"));
    rt.refresh = { ...rt.refresh, running: false, step: null, progress: null, downloaded: downloads, outcome, lastSuccessAt: rt.device.lastSuccessAt, problem, closed: shut };
    await replanNotifications(rt, study()).catch(() => undefined);
    await tellDateChanges(rt, study()).catch((error: unknown) => rt.deps.onError?.(error, "notifications"));
    await tellChanges(rt, timetable(), startedAt).catch((error: unknown) => rt.deps.onError?.(error, "notifications"));
    rt.changed();
  }
  return outcome;
}
