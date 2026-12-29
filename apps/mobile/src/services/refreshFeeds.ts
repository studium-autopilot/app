/** Calendar/timetable feed steps and closed-service tracking for refresh runs. */
import {
  berlinToday,
  nextSemester,
  semesterBounds,
  semesterOfDate,
  type IsoDate,
  type ModuleCode,
  type Timetable,
} from "@studium-autopilot/core";
import { ALMA_TIMETABLE_READER, objectModules, type RunQueue } from "@studium-autopilot/uni";
import { saveDeviceValues, type DeviceValues } from "../data/deviceRepo";
import { loadReference, replaceEvents, replaceTimetable, upsertEvents } from "../data/referenceRepo";
import type { ClosedServices, FeedLog, RefreshProblem } from "../state/connections";

import { openChangesWith } from "./changes";

import { enrollmentStep, type EnrollmentStep } from "./enrollments";
import {
  refreshAlmaTimetable,
  refreshIliasCalendar,
  type AlmaTimetableRead,
  type FeedDeps,
  type FeedResult,
} from "./feeds";

import { closedServices, type Service } from "./problems";
import type { IliasFound } from "./refreshDocuments";
import { feedRead, reach, step } from "./refreshStatus";
import type { Runtime } from "./runtime";
import type { UniAccess } from "./uniAccess";

/** What the steps of one refresh share. */
export interface RunContext {
  /** One access for the whole run: one ILIAS login serves the calendar and the documents. Null without a login. */
  access: UniAccess | null;
  background: boolean;
  /**
   * Storing what a step read, one step at a time: central data, Alma and the calendar are asked at once and each replaces its part
   * of `rt.reference`, so two that stored at the same moment would lose one's part on the screens.
   */
  storing: RunQueue;
  ilias: IliasFound;
}

export interface FeedSteps {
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
export type Closed = Readonly<Record<Service, "vpn-required" | "offline" | null>>;
export const OPEN: Closed = { ilias: null, alma: null };
/** `closed` with `service` when a step of it answered `vpn-required` or `offline` (each step asks one service). */
export const closing = (closed: Closed, service: Service, problem: RefreshProblem | null): Closed =>
  (problem === "vpn-required" || problem === "offline") && closed[service] === null
    ? { ...closed, [service]: problem }
    : closed;
/** The services the hint names: those whose network was closed, not those that had no connection. */
export const vpnClosed = (closed: Closed): ClosedServices | null =>
  closedServices({ ilias: closed.ilias === "vpn-required", alma: closed.alma === "vpn-required" });
/**
 * Where a refresh of the documents alone starts: it asks ILIAS only, so Alma stays as closed as the last refresh found it, as
 * after a tap download (`withClosed`): started open, it would name ILIAS alone on every page, Anmeldungen and Prüfungen too.
 */
export const almaAsBefore = ({ problem, closed }: Runtime["uni"]["refresh"]): Closed => ({
  ilias: null,
  alma: problem === "vpn-required" && (closed === "alma" || closed === "both") ? "vpn-required" : null,
});

/** Each ILIAS object's module: the memberships page names groups the crawl may not have reached; the crawl's own map wins. */
export async function iliasModules(rt: Runtime): Promise<Map<string, ModuleCode>> {
  const groups = rt.docs.iliasGroups.flatMap(({ refId, moduleCode }) =>
    moduleCode ? [[refId, moduleCode] as const] : [],
  );
  return new Map([...groups, ...(await objectModules(rt.docs.store))]);
}

type Timetables = readonly Timetable[] | Promise<readonly Timetable[]>;

/** `timetables` (Alma's and the central one) as a promise while the Alma step runs beside it, whose label stays till then. */
async function calendarStep(
  rt: Runtime,
  { access, storing, ilias }: RunContext & { access: UniAccess },
  until: IsoDate,
  timetables: Timetables,
  modules: ReadonlyMap<string, ModuleCode>,
): Promise<{ problem: RefreshProblem | null; log?: FeedLog["ilias"] }> {
  let done = false;
  void Promise.resolve(timetables).then(
    () => done || step(rt, "calendar"),
    () => undefined,
  );
  try {
    const calendar = await refreshIliasCalendar(
      { access, credentials: rt.credentials, ilias },
      until,
      rt.catalog,
      modules,
      timetables,
    );
    if (calendar.kind !== "ok") return { problem: calendar.kind === "problem" ? calendar.problem : null };
    const { events, complete } = calendar.value;
    reach(rt);
    await storing(async () => {
      await rt.db.transaction((tx) =>
        complete ? replaceEvents(tx, "ilias", events) : upsertEvents(tx, "ilias", events),
      );
      rt.reference = await loadReference(rt.db);
    });
    const { log } = calendar.value;
    await feedRead(rt, { ilias: log });
    return { problem: null, log };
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
export async function calendarAgain(
  rt: Runtime,
  run: RunContext,
  known: number,
): Promise<{ problem: RefreshProblem | null; log?: FeedLog["ilias"] }> {
  const { access } = run;
  const modules = await iliasModules(rt);
  if (!access || modules.size <= known) return { problem: null };
  const until = feedHorizon(berlinToday(rt.deps.clock));
  const timetables = [rt.reference.timetables.alma, rt.reference.timetables.central];
  return calendarStep(rt, { ...run, access }, until, timetables, modules);
}

/**
 * Whether an Alma read is compared with the stored timetable. The demo's exceptions move with the week, so the demo compares once:
 * at the first read after it published its second revision, in whichever refresh that is. A refresh killed after
 * the publication leaves it to the next one, so the cancelled and the moved lecture never come without their changes.
 */
/** Calendars expand until the end of the next semester. */
export function feedHorizon(today: IsoDate): IsoDate {
  return semesterBounds(nextSemester(semesterOfDate(today))).end;
}

export const comparesAlma = (rt: Runtime): boolean =>
  !rt.device.demo || (rt.device.demoPublished && !rt.device.demoTimetableCompared);

/**
 * The Alma timetable feed: the new read replaces the stored one, in memory at once too (a later step failing must not leave the
 * old one to be compared again), and what changed joins the open changes (`comparesAlma`). A new reader's first read is a
 * baseline. The timetable and what it changed are stored in one transaction: killed between them, the next read would compare the
 * new timetable with itself and lose the changes.
 */
export async function almaStep(
  rt: Runtime,
  deps: FeedDeps,
  storing: RunQueue,
  until: IsoDate,
): Promise<FeedResult<AlmaTimetableRead>> {
  step(rt, "timetable");
  const before = rt.reference.timetables.alma;
  const timetable = await refreshAlmaTimetable(deps, until, rt.catalog, before);
  if (timetable.kind !== "ok") return timetable;
  await storing(() => storeAlma(rt, before, timetable.value.timetable));
  await feedRead(rt, { alma: timetable.value.log });
  return timetable;
}

async function storeAlma(rt: Runtime, before: Timetable, after: Timetable): Promise<void> {
  const baseline = rt.device.almaReader !== ALMA_TIMETABLE_READER;
  const compares = !baseline && comparesAlma(rt);
  const open = compares ? await openChangesWith(rt, before, after) : null;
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
}

/** `central`: the central data's step, whose timetable the calendar's sessions are matched against too. */
export async function feedSteps(rt: Runtime, run: RunContext, central: Promise<unknown>): Promise<FeedSteps> {
  const { access, background, storing } = run;
  if (!access) return { problems: [], log: {}, modules: null, closed: OPEN, reached: 0, enrollments: null };
  const deps = { access, credentials: rt.credentials };
  const today = berlinToday(rt.deps.clock);
  const until = feedHorizon(today);
  const problems: RefreshProblem[] = [];
  const log: FeedLog = {};

  // Both feeds at once, each through its own service's session and throttle: a closed network costs one wait, not one per
  // service. The calendar is read, and its link's renewal logs in, only after the Alma step (one login at a time).
  const modules = await iliasModules(rt);
  const almaRead = almaStep(rt, deps, storing, until).then((read) => {
    if (read.kind === "ok") reach(rt);
    return read;
  });
  const timetables = Promise.all([almaRead, central]).then(() => [
    rt.reference.timetables.alma,
    rt.reference.timetables.central,
  ]);
  const [timetable, calendar] = await both(almaRead, calendarStep(rt, { ...run, access }, until, timetables, modules));
  if (timetable.kind === "ok") log.alma = timetable.value.log;
  else if (timetable.kind === "problem") problems.push(timetable.problem);
  if (calendar.log) log.ilias = calendar.log;
  if (calendar.problem) problems.push(calendar.problem);
  const reached = (timetable.kind === "ok" ? 1 : 0) + (calendar.log ? 1 : 0);

  const closed = closing(
    closing(OPEN, "ilias", calendar.problem),
    "alma",
    timetable.kind === "problem" ? timetable.problem : null,
  );

  const due = !background && !closed.alma && rt.device.enrollments?.on !== today;
  return {
    problems,
    log,
    modules: modules.size,
    closed,
    reached,
    enrollments: due ? () => enrollmentStep(rt, access, today) : null,
  };
}
