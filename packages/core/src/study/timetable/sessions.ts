/**
 * The timetable as concrete sessions. A session row is the truth for its day: the data side already expanded series over
 * teaching days, so nothing here drops a session for falling into a break, and a session moved to another weekday simply has
 * its own date. Only `status: "cancelled"` cancels.
 */
import type { CourseSeries, Session } from "../../events/types";
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";

export interface Timetable {
  series: readonly CourseSeries[];
  sessions: readonly Session[];
  /** Series the student doesn't attend ("Besuche ich nicht"). */
  hiddenSeries?: ReadonlySet<string>;
}

export interface TimetableEntry {
  session: Session;
  series: CourseSeries;
}

function byStart(a: TimetableEntry, b: TimetableEntry): number {
  if (a.session.date !== b.session.date) return a.session.date < b.session.date ? -1 : 1;
  if (a.session.startMinute !== b.session.startMinute) return a.session.startMinute - b.session.startMinute;
  if (a.session.endMinute !== b.session.endMinute) return a.session.endMinute - b.session.endMinute;
  return a.series.title < b.series.title ? -1 : a.series.title > b.series.title ? 1 : 0;
}

/** Sessions from `from` to `to` (inclusive) of series the student attends, cancelled ones included, in time order. */
export function entriesBetween(timetable: Timetable, from: IsoDate, to: IsoDate): TimetableEntry[] {
  const series = new Map(timetable.series.map((s) => [s.id, s]));
  const entries: TimetableEntry[] = [];
  for (const session of timetable.sessions) {
    if (session.date < from || session.date > to || timetable.hiddenSeries?.has(session.seriesId)) continue;
    const owner = series.get(session.seriesId);
    if (owner) entries.push({ session, series: owner });
  }
  return entries.sort(byStart);
}

/** Module colours 1–6, stable for a whole semester: the n-th module code of the semester (sorted) takes colour n, then repeats. */
export function moduleColours(timetable: Timetable, semester: string, palette = 6): ReadonlyMap<ModuleCode, number> {
  const codes = [
    ...new Set(
      timetable.series
        .filter((s) => s.semester === semester && s.moduleCode !== undefined && !timetable.hiddenSeries?.has(s.id))
        .map((s) => s.moduleCode as ModuleCode),
    ),
  ].sort();
  return new Map(codes.map((code, index) => [code, (index % palette) + 1]));
}
