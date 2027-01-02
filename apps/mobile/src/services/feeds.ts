/**
 * The ILIAS calendar and the Alma timetable feeds. The links come from the logged-in services once and live
 * in the Keychain (they carry tokens); fetching them needs no password. A dead link (a 4xx, or an answer that isn't the feed) is
 * renewed through the login at most once a day per feed (`renewFeedLink`); server trouble, Alma's 403 brake included, never is.
 * Alma answers a dead link with a valid calendar without events, so an empty Alma feed that would replace a stored timetable
 * counts as dead until a renewal hands out the same link again. An incomplete ILIAS download adds deadlines but never removes any.
 * Each read also says what the feed held (`FeedLog`) for the refresh log.
 */
import {
  iliasDateEvents,
  iliasDeadlineEvents,
  timetableSessions,
  titleKey,
  type IsoDate,
  type ModuleCode,
  type ProgrammeCatalog,
  type StudyEvent,
  type Timetable,
} from "@studium-autopilot/core";
import {
  almaTimetable,
  fetchFeed,
  iliasCalendar,
  type FeedFetch,
  type FeedId,
  type RenewResult,
} from "@studium-autopilot/uni";
import type { Credentials } from "../native/credentials";
import type { FeedLog, RefreshProblem } from "../state/connections";
import { problemOfError, problemOfRead, type Service } from "./problems";
import type { IliasFound } from "./refreshDocuments";
import type { UniAccess } from "./uniAccess";

export type FeedResult<T> = { kind: "ok"; value: T } | { kind: "none" } | { kind: "problem"; problem: RefreshProblem };

export interface FeedDeps {
  access: Pick<UniAccess, "iliasSession" | "almaSession" | "renewFeed">;
  credentials: Pick<Credentials, "feedUrl" | "setFeedUrl">;
  /** What the documents beside the calendar found at ILIAS; without it a renewal just asks. */
  ilias?: Pick<IliasFound, "known" | "problem">;
}

/** What a reader makes of a feed's text: null for "not this feed"; `empty` for a calendar without timed events. */
type Reading<T> = { value: T; empty: boolean } | null;

type Attempt<T> =
  | { kind: "read"; value: T; empty: boolean }
  | { kind: "dead" }
  | { kind: "problem"; problem: RefreshProblem };

/**
 * Fetches a feed and reads it, renewing a dead or missing link once. With `emptyIsDead` an empty calendar is checked first.
 * `loginsAfter`: work whose logins must end before this feed's renewal logs in (both share one login state).
 */
async function readFeed<T>(
  deps: FeedDeps,
  feed: FeedId,
  read: (text: string) => Reading<T> | Promise<Reading<T>>,
  emptyIsDead = false,
  loginsAfter: Promise<unknown> = Promise.resolve(),
): Promise<FeedResult<T>> {
  const service: Service = feed === "ilias-calendar" ? "ilias" : "alma";
  const session = service === "ilias" ? deps.access.iliasSession : deps.access.almaSession;
  const changed: RefreshProblem = service === "ilias" ? "ilias-changed" : "alma-changed";
  const attempt = async (url: string): Promise<Attempt<T>> => {
    let fetched: FeedFetch;
    try {
      fetched = await fetchFeed(session, url);
    } catch (error) {
      return { kind: "problem", problem: problemOfError(error, service) };
    }
    if (fetched.kind === "unavailable") return { kind: "problem", problem: problemOfRead(fetched, service) };
    const reading = fetched.kind === "text" ? await read(fetched.text) : null;
    return reading ? { kind: "read", ...reading } : { kind: "dead" };
  };

  const stored = await deps.credentials.feedUrl(feed);
  // No link yet (the login was saved while a service was down) counts as dead: discover it, also at most once a day.
  const first: Attempt<T> = stored === null ? { kind: "dead" } : await attempt(stored);
  if (first.kind === "problem") return first;
  if (first.kind === "read" && !(first.empty && emptyIsDead)) return { kind: "ok", value: first.value };

  // The renewal's login reads pages that may time out like the feed itself (outside the university network without eduVPN).
  let renewed: RenewResult;
  try {
    await loginsAfter.catch(() => undefined);
    if (service === "ilias" && deps.ilias) {
      await deps.ilias.known;
      if (deps.ilias.problem) return { kind: "problem", problem: deps.ilias.problem };
    }
    renewed = await deps.access.renewFeed(feed, stored ?? "");
  } catch (error) {
    return { kind: "problem", problem: problemOfError(error, service) };
  }
  if (renewed.kind === "failed") return { kind: "problem", problem: problemOfRead(renewed.read, service) };
  // The same link again: the empty calendar is real (a semester without courses).
  if (renewed.kind === "unchanged" && first.kind === "read") return { kind: "ok", value: first.value };
  // Tried within the day: keep what is stored and try tomorrow.
  if (renewed.kind !== "renewed")
    return stored === null || first.kind === "read" ? { kind: "none" } : { kind: "problem", problem: changed };
  await deps.credentials.setFeedUrl(feed, renewed.url);
  const second = await attempt(renewed.url);
  if (second.kind === "read") return { kind: "ok", value: second.value };
  return second.kind === "problem" ? second : { kind: "problem", problem: changed };
}

export interface IliasDeadlinesRead {
  events: StudyEvent[];
  /** False for a cut-off download: add, never remove. */
  complete: boolean;
  log: NonNullable<FeedLog["ilias"]>;
}

export interface AlmaTimetableRead {
  timetable: Timetable;
  log: NonNullable<FeedLog["alma"]>;
}

/**
 * Everything in the ILIAS calendar: deadlines, group sign-up windows and the other dates (`iliasDateEvents`). `modules`: each
 * ILIAS object's module from the crawl (`objectModules`); a deadline the crawl hasn't seen falls back to a code in its title,
 * read with the student's `catalog`.
 * `timetables` (Alma and central): an ILIAS session one of them has only names it. Given as a promise (the Alma read still
 * running), the feed is fetched at once and read once they are there; a renewal's login waits for them too.
 */
export function refreshIliasCalendar(
  deps: FeedDeps,
  until: IsoDate,
  catalog: ProgrammeCatalog,
  modules: ReadonlyMap<string, ModuleCode>,
  timetables: readonly Timetable[] | Promise<readonly Timetable[]>,
): Promise<FeedResult<IliasDeadlinesRead>> {
  const moduleCodeOf = (ref: string) => modules.get(ref) ?? null;
  const ready = Promise.resolve(timetables);
  const read = async (text: string): Promise<Reading<IliasDeadlinesRead>> => {
    const result = iliasCalendar(text, { until });
    if (result.kind !== "calendar") return null;
    const { deadlines, unknownKind, windows, entries } = result.counts;
    const log = { deadlines, unknownKind, dates: windows + entries, warnings: result.warnings.length };
    const dates = iliasDateEvents(result.windows, result.entries, {
      moduleCodeOf,
      isTimetabled: timetableSessions(await ready),
    });
    const events = [...iliasDeadlineEvents(result.deadlines, { moduleCodeOf, catalog }), ...dates];
    return { value: { events, complete: result.complete, log }, empty: false };
  };
  return readFeed(deps, "ilias-calendar", read, false, ready);
}

/** `stored`: the Alma timetable the app has; an empty feed replaces a non-empty one only after the link was checked. */
export function refreshAlmaTimetable(
  deps: FeedDeps,
  until: IsoDate,
  catalog: ProgrammeCatalog,
  stored: Timetable,
): Promise<FeedResult<AlmaTimetableRead>> {
  const moduleCodeOf = moduleByTitle(catalog);
  return readFeed(
    deps,
    "alma-timetable",
    (text) => {
      const result = almaTimetable(text, { until, catalog, moduleCodeOf });
      if (result.kind !== "timetable") return null;
      const log = {
        sessions: result.timetable.sessions.length,
        allDaySkipped: result.allDaySkipped,
        warnings: result.warnings.length,
      };
      return { value: { timetable: result.timetable, log }, empty: result.timetable.sessions.length === 0 };
    },
    stored.sessions.length > 0,
  );
}

/**
 * For a title without a code of the student's catalog (checked before a foreign distinctive code, so a room number like "Raum H101"
 * never hides the module): the catalog module whose German or English title the course title contains as whole words, the longest
 * such title winning. Where the longest names more than one module (EcoBA's S311 and S312 share theirs), the course stays without
 * one: a guess would give one module's sessions to the other. A catalog that goes by titles alone has looked already, and more
 * strictly (`moduleNamedBy`).
 */
function moduleByTitle(catalog: ProgrammeCatalog): (title: string) => ModuleCode | null {
  if (catalog.coursesByTitle) return () => null;
  const keys = catalog.modules
    .flatMap((module) =>
      [module.title, module.titleEn].map((title) => {
        const key = titleKey(title);
        return { phrase: ` ${key} `, length: key.length, code: module.code };
      }),
    )
    .filter((entry) => entry.length >= 8)
    .sort((a, b) => b.length - a.length);
  return (title) => {
    const padded = ` ${titleKey(title)} `;
    const best = keys.find((entry) => padded.includes(entry.phrase));
    if (!best) return null;
    const tied = keys.filter((entry) => entry.length === best.length && padded.includes(entry.phrase));
    return tied.every((entry) => entry.code === best.code) ? best.code : null;
  };
}
