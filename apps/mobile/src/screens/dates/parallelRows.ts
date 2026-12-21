import type { CourseSeries, Session, Timetable } from "@studium-autopilot/core";
import { sessionOn } from "./sessionRoute";

/**
 * The sessions a shared box of the week lists (`SessionSheet`, "3 Lehrveranstaltungen"): each series' session on `date` in the
 * box's slot (nearest `start`; a series can meet twice that day), and for a course that begins later, which the box names with
 * its start, its first session after it (`later`): in the box it couldn't be opened at all (review 17.11.).
 */
export function parallelRows(
  timetable: Pick<Timetable, "series" | "sessions">,
  seriesIds: readonly string[],
  date: string,
  start?: number,
): Array<{ series: CourseSeries; session: Session; later: boolean }> {
  return seriesIds.flatMap((id) => {
    const series = timetable.series.find((s) => s.id === id);
    const session =
      sessionOn(timetable.sessions, id, date, start) ??
      timetable.sessions
        .filter((s) => s.seriesId === id && s.date > date && s.status !== "cancelled")
        .sort((a, b) => (a.date < b.date ? -1 : 1))[0];
    return series && session ? [{ series, session, later: session.date !== date }] : [];
  });
}
