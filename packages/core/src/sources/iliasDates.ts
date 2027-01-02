/**
 * The ILIAS calendar's other entries (`packages/uni`, `ics/iliasCalendar.ts`) → `StudyEvent`s, so nothing in the feed is lost:
 * - A group's sign-up window. ILIAS lists a group's dates only for its members, so the student is in already: the window is
 *   `registered` and never rings. Anmeldungen leaves it out unless it merged with Alma's window of the course.
 * - A session that matches a timetable session of its module only names it: module teaching, which lives in the week grid and
 *   the session sheet ("Vorlesung 9" and the ILIAS link), never twice in the calendar.
 * - Everything else (course and group start and end, a session no timetable has, such as an exam date) is a quiet date of the
 *   category and topic `ilias`, which the student can hide.
 * Titles lose a course password (`withoutPassword`). Keys hold the object, a hash of the title and the date, never a number.
 */
import type { StudyEvent } from "../events/types";
import { shortHash } from "../hash";
import type { ModuleCode } from "../moduleCode";
import type { Timetable } from "../study/timetable/sessions";
import { titleKey } from "../text";
import { formatClock } from "../time/berlin";
import type { IsoDate } from "../time/isoDate";
import { compareText } from "./order";
import { withoutPassword } from "./password";
import { sameSlot, type Slot } from "./sameSlot";

/** "(Beginn der Anmeldung)" and "(Ende der Anmeldung)" of one group, paired by its ref; either may be missing. */
export interface IliasGroupWindow {
  ref: string;
  /** The group's title without the suffix; may hold a course password. */
  title: string;
  from?: IsoDate;
  fromMinute?: number;
  until?: IsoDate;
  untilMinute?: number;
  url: string;
  /** ILIAS's description of the object, in full and without a course password. */
  description?: string;
}

/** Any other entry of the feed, as written. */
export interface IliasCalendarEntry {
  /** The ILIAS object it links to (`sess`, `crs`, `grp` …); null without an ILIAS link. */
  type: string | null;
  ref: string | null;
  /** May hold a course password. */
  title: string;
  date: IsoDate;
  /** Null for an all-day entry. */
  startMinute: number | null;
  /** Last day (inclusive). */
  endDate: IsoDate;
  endMinute: number | null;
  location: string;
  /** ILIAS's description of the object, in full and without a course password. */
  description?: string;
  url: string | null;
  cancelled: boolean;
}

export interface IliasDateOptions {
  /** The module of an ILIAS object, from the student's ILIAS courses. */
  moduleCodeOf?: (ref: string) => ModuleCode | null;
  /** Whether the timetable has a session of the module that day in this slot (`timetableSessions`). */
  isTimetabled?: (moduleCode: ModuleCode, date: IsoDate, slot: Slot) => boolean;
}

const BASE = { optional: false, estimated: false, resit: false, interimTest: false } as const;

export function iliasDateEvents(
  windows: readonly IliasGroupWindow[],
  entries: readonly IliasCalendarEntry[],
  options: IliasDateOptions = {},
): StudyEvent[] {
  const moduleOf = (ref: string | null) => (ref === null ? null : (options.moduleCodeOf?.(ref) ?? null));
  const events = new Map<string, StudyEvent>();

  for (const window of windows) {
    const start = window.from ?? window.until;
    if (start === undefined) continue;
    const moduleCode = moduleOf(window.ref);
    const title = withoutPassword(window.title);
    const startMinute = window.from !== undefined ? window.fromMinute : window.untilMinute;
    const end =
      window.from !== undefined && window.until !== undefined && window.until > window.from ? window.until : undefined;
    events.set(`ilias:grp/${window.ref}/registration`, {
      ...BASE,
      id: `ilias:grp/${window.ref}/registration`,
      source: "ilias",
      title,
      category: "ilias",
      topic: "ilias",
      start,
      ...(startMinute !== undefined ? { startMinute } : {}),
      ...(end ? { end, ...(window.untilMinute !== undefined ? { endMinute: window.untilMinute } : {}) } : {}),
      ...(moduleCode ? { moduleCode } : {}),
      registration: {
        kind: "course",
        ...(window.from !== undefined ? { from: window.from } : {}),
        ...(window.fromMinute !== undefined ? { fromMinute: window.fromMinute } : {}),
        ...(window.until !== undefined ? { until: window.until } : {}),
        ...(window.untilMinute !== undefined ? { untilMinute: window.untilMinute } : {}),
        registered: true,
      },
      ...(window.description ? { info: window.description } : {}),
      sourceUrl: window.url,
      cancelled: false,
    });
  }

  for (const entry of entries) {
    const title = withoutPassword(entry.title);
    if (!title) continue;
    const moduleCode = moduleOf(entry.ref);
    const timed = entry.startMinute !== null;
    const slot = { startMinute: entry.startMinute ?? 0, endMinute: entry.endMinute ?? 0 };
    const teaching =
      entry.type === "sess" &&
      timed &&
      moduleCode !== null &&
      options.isTimetabled?.(moduleCode, entry.date, slot) === true;
    const time = entry.startMinute !== null ? `T${formatClock(entry.startMinute).replace(":", "")}` : "";
    const id = `ilias:${entry.type ?? "event"}/${entry.ref ?? "-"}/${shortHash(titleKey(title))}/${entry.date}${time}`;
    if (events.has(id)) continue;
    events.set(id, {
      ...BASE,
      id,
      source: "ilias",
      title,
      category: teaching ? "teaching" : "ilias",
      ...(teaching ? {} : { topic: "ilias" as const }),
      start: entry.date,
      ...(entry.startMinute !== null ? { startMinute: entry.startMinute } : {}),
      ...(entry.endDate > entry.date ? { end: entry.endDate } : {}),
      ...(entry.endMinute !== null ? { endMinute: entry.endMinute } : {}),
      ...(entry.location ? { place: entry.location } : {}),
      ...(entry.description ? { info: entry.description } : {}),
      ...(moduleCode ? { moduleCode } : {}),
      ...(entry.url ? { sourceUrl: entry.url } : {}),
      cancelled: entry.cancelled,
    });
  }
  return [...events.values()].sort(
    (a, b) => compareText(a.start, b.start) || (a.startMinute ?? -1) - (b.startMinute ?? -1) || compareText(a.id, b.id),
  );
}

/** `isTimetabled` over timetables (Alma and central, every group): a session of the module that day in the same slot. */
export function timetableSessions(
  timetables: readonly Timetable[],
): (moduleCode: ModuleCode, date: IsoDate, slot: Slot) => boolean {
  const slots = new Map<string, Slot[]>();
  for (const timetable of timetables) {
    const moduleOf = new Map(timetable.series.map((series) => [series.id, series.moduleCode]));
    for (const session of timetable.sessions) {
      const moduleCode = moduleOf.get(session.seriesId);
      if (moduleCode === undefined) continue;
      const key = `${moduleCode}|${session.date}`;
      slots.set(key, [...(slots.get(key) ?? []), session]);
    }
  }
  return (moduleCode, date, slot) => (slots.get(`${moduleCode}|${date}`) ?? []).some((other) => sameSlot(other, slot));
}
