/**
 * The student's Alma timetable (ICS export) → course series and concrete sessions. One series per course: all events with the
 * same title in one semester (a lecture's two weekly slots, a block course's dates), except a part Alma describes on its own.
 * The kind comes from CATEGORIES, where Alma writes the course type ("Vorlesung"); its titles rarely name one. Each occurrence
 * becomes a session; an instance Alma moved (RECURRENCE-ID, or EXDATE plus a single event that day) is `changed` with its
 * `usual` slot, an EXDATE without replacement is `cancelled`, and a single date beside a weekly rule is `extra`. Times are
 * Alma's as given; the merge with the central timetable corrects nominal c.t. hours. A series keeps the link to its course page
 * in Alma, rebuilt from its ids, and Alma's description of the course as a note when it says more than the course type.
 */
import type {
  CourseKind,
  CourseSeries,
  IsoDate,
  ModuleCode,
  ProgrammeCatalog,
  Session,
  Timetable,
} from "@studium-autopilot/core";
import {
  catalogModuleInText,
  cleanLine,
  compareText,
  courseKindOf,
  isOnlineRoom,
  moduleCodeInText,
  semesterOfDate,
  shortHash,
  titleKey,
} from "@studium-autopilot/core";
import { ALMA_HOST, ALMA_PATHS } from "../config";
import { isAllowedUrl, parseUrl, queryParam } from "../http/url";
import { expandCalendar, type Occurrence } from "./expand";
import { parseIcs, type IcsWarning } from "./parse";

/**
 * Raise it with any change that makes this reader return other sessions for the same feed (times, rooms, status, ids): the app's
 * next read is then a baseline, not a list of changes that never happened (`docs/calendars.md` → Changes between reads).
 */
export const ALMA_TIMETABLE_READER = 1;

export interface AlmaTimetableOptions {
  /** Last day to expand open weekly rules to (the end of the next semester is plenty). */
  until: IsoDate;
  /**
   * The student's catalog, where the caller has it: a course is its module by the first code the catalog has
   * (`catalogModuleInText`), then by `moduleCodeOf` (the catalog's titles), then by the first distinctive code
   * (`moduleCodeInText`), so a room number in a WiWi code's form ("Raum H101") never hides the catalog's own title match.
   */
  catalog?: ProgrammeCatalog;
  /** The module of a title without a code, e.g. from the catalogue's titles. */
  moduleCodeOf?: (title: string) => ModuleCode | null;
}

export type AlmaTimetableResult =
  | { kind: "timetable"; timetable: Timetable; allDaySkipped: number; warnings: IcsWarning[] }
  | { kind: "not-calendar" };

const GROUP = /\b(?:gruppe|gr\.|group)\s*(?:nr\.?\s*)?(\d{1,3}[a-z]?)\b/i;

/** Alma's course type (Vorlesung, Übung, Tutorium, Seminar …) when it names a kind, else the title's (`courseKindOf`). */
function kindOf(category: string, title: string): CourseKind {
  const kind = courseKindOf(category);
  return kind === "other" ? courseKindOf(title) : kind;
}

const ID = /^\d{1,12}$/;

/** The course page the feed links (Alma's course details), rebuilt from its ids so nothing else rides along; else null. */
export function almaCourseLink(url: string): string | null {
  const parsed = parseUrl(url);
  if (!parsed || !isAllowedUrl(url, [ALMA_HOST]) || parsed.path !== ALMA_PATHS.courseDetails) return null;
  if (queryParam(url, "_flowId") !== "detailView-flow") return null;
  const unitId = queryParam(url, "unitId") ?? "";
  const periodId = queryParam(url, "periodId");
  if (!ID.test(unitId) || (periodId !== null && !ID.test(periodId))) return null;
  return `https://${ALMA_HOST}${ALMA_PATHS.courseDetails}?_flowId=detailView-flow&unitId=${unitId}${periodId ? `&periodId=${periodId}` : ""}`;
}

interface Slot {
  startMinute: number;
  endMinute: number;
  room?: string;
}

export function almaTimetable(text: string, options: AlmaTimetableOptions): AlmaTimetableResult {
  const calendar = parseIcs(text);
  if (calendar.kind !== "calendar") return calendar;
  const expansion = expandCalendar(calendar, { until: options.until });
  // Overrides may retitle an instance ("… (verlegt)"); the series follows the master's title and kind.
  const masters = new Map(calendar.events.filter((e) => !e.recurrenceId).map((e) => [e.uid, e]));
  const series = new Map<string, CourseSeries>();
  const bySeries = new Map<string, { occurrence: Occurrence; session: Session }[]>();
  let allDaySkipped = 0;

  const seriesFor = (uid: string, fallback: string, date: IsoDate): CourseSeries | null => {
    const master = masters.get(uid);
    const title = cleanLine(master?.summary ?? "") || cleanLine(fallback);
    if (!title) return null;
    const semester = semesterOfDate(date);
    // Alma's DESCRIPTION often only repeats the course type ("Vorlesung"); a note says more. A part of a course that Alma
    // describes on its own (B110's "Übungsteil zur Vorlesung" beside its lecture, same title and type) is a series of its own.
    const described = cleanLine(master?.description ?? "");
    const note =
      titleKey(described) !== titleKey(master?.category ?? "") && titleKey(described) !== titleKey(title)
        ? described
        : "";
    const id = `alma:${shortHash(`${semester}|${titleKey(title)}${note ? `|${titleKey(note)}` : ""}`)}`;
    let one = series.get(id);
    if (!one) {
      const moduleCode =
        (options.catalog ? catalogModuleInText(options.catalog, title)?.code : null) ??
        options.moduleCodeOf?.(title) ??
        moduleCodeInText(title) ??
        undefined;
      const group = GROUP.exec(title)?.[1];
      const kind = kindOf(master?.category ?? "", title);
      const sourceUrl = almaCourseLink(master?.url ?? "");
      one = {
        id,
        source: "alma",
        ...(moduleCode ? { moduleCode } : {}),
        kind,
        title,
        ...(group ? { group } : {}),
        semester,
        ...(sourceUrl ? { sourceUrl } : {}),
        ...(note ? { note } : {}),
      };
      series.set(id, one);
    }
    return one;
  };

  for (const occurrence of expansion.occurrences) {
    if (occurrence.startMinute === null || occurrence.endMinute === null) {
      allDaySkipped++;
      continue;
    }
    const one = seriesFor(occurrence.uid, occurrence.event.summary, occurrence.date);
    if (!one) continue;
    const room = cleanLine(occurrence.event.location) || undefined;
    const endMinute =
      occurrence.endDate > occurrence.date ? 1440 : Math.max(occurrence.startMinute, occurrence.endMinute);
    const session: Session = {
      seriesId: one.id,
      date: occurrence.date,
      startMinute: occurrence.startMinute,
      endMinute,
      ...(room ? { room } : {}),
      online: isOnlineRoom(room),
      status: occurrence.cancelled ? "cancelled" : "normal",
      ...(occurrence.cancelled ? { cancelledBy: "source" as const } : {}),
      ...(occurrence.uid ? { appointment: shortHash(occurrence.uid) } : {}),
    };
    const list = bySeries.get(one.id) ?? [];
    if (!list.some((item) => item.session.date === session.date && item.session.startMinute === session.startMinute))
      list.push({ occurrence, session });
    bySeries.set(one.id, list);
  }

  const sessions: Session[] = [];
  const excludedBySeries = new Map<string, { date: IsoDate; startMinute: number; uid: string }[]>();
  for (const excluded of expansion.excluded) {
    if (excluded.startMinute === null) continue;
    const one = seriesFor(excluded.uid, "", excluded.date);
    if (one)
      excludedBySeries.set(one.id, [
        ...(excludedBySeries.get(one.id) ?? []),
        { date: excluded.date, startMinute: excluded.startMinute, uid: excluded.uid },
      ]);
  }
  for (const [id, list] of bySeries) {
    const usual = usualSlot(
      list.filter((item) => item.occurrence.origin === "rule" || item.occurrence.origin === "single"),
    );
    const hasRule = list.some((item) => item.occurrence.origin === "rule");
    const excluded = excludedBySeries.get(id) ?? [];
    const excludedDays = new Set(excluded.map((e) => e.date));
    const liveDays = new Set(
      list.filter((item) => item.session.status !== "cancelled").map((item) => item.session.date),
    );
    for (const { occurrence, session } of list) {
      if (session.status === "cancelled") sessions.push(session);
      else if (occurrence.origin === "override" || (excludedDays.has(session.date) && occurrence.origin !== "rule"))
        sessions.push(changed(session, usual));
      else if (hasRule && occurrence.origin !== "rule" && !isUsual(session, usual))
        sessions.push({ ...session, status: "extra" });
      else sessions.push(session);
    }
    for (const gone of excluded) {
      if (liveDays.has(gone.date) || !usual) continue;
      sessions.push({
        seriesId: id,
        date: gone.date,
        startMinute: gone.startMinute,
        endMinute: gone.startMinute + (usual.endMinute - usual.startMinute),
        ...(usual.room ? { room: usual.room } : {}),
        online: isOnlineRoom(usual.room),
        status: "cancelled",
        cancelledBy: "source",
        ...(gone.uid ? { appointment: shortHash(gone.uid) } : {}),
      });
    }
  }
  sessions.sort(
    (a, b) => compareText(a.date, b.date) || a.startMinute - b.startMinute || compareText(a.seriesId, b.seriesId),
  );
  return {
    kind: "timetable",
    timetable: { series: [...series.values()], sessions },
    allDaySkipped,
    warnings: expansion.warnings,
  };
}

/** The slot most regular sessions have: time and room. */
function usualSlot(items: readonly { session: Session }[]): Slot | null {
  const counts = new Map<string, { slot: Slot; n: number }>();
  for (const { session } of items) {
    if (session.status === "cancelled") continue;
    const key = `${session.startMinute}|${session.endMinute}|${session.room ?? ""}`;
    const entry = counts.get(key) ?? {
      slot: {
        startMinute: session.startMinute,
        endMinute: session.endMinute,
        ...(session.room ? { room: session.room } : {}),
      },
      n: 0,
    };
    entry.n++;
    counts.set(key, entry);
  }
  let best: { slot: Slot; n: number } | null = null;
  for (const entry of counts.values()) if (!best || entry.n > best.n) best = entry;
  return best?.slot ?? null;
}

function isUsual(session: Session, usual: Slot | null): boolean {
  return usual !== null && session.startMinute === usual.startMinute && session.endMinute === usual.endMinute;
}

function changed(session: Session, usual: Slot | null): Session {
  if (!usual) return session;
  const same = isUsual(session, usual) && session.room === usual.room;
  return same ? session : { ...session, status: "changed", usual };
}
