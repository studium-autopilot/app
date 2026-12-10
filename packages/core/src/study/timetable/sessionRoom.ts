/**
 * The room of a course's session folder in ILIAS, from the timetable the app already has (Alma): ILIAS names a session by its
 * day and time ("2026-10-12, 10:15 - 11:45: Sitzung 1"), but not where it takes place.
 */
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import type { Timetable } from "./sessions";

/** An ILIAS session as its folder names it; without a time the whole day counts. */
export interface IliasSession {
  date: IsoDate;
  startMinute: number | null;
  endMinute: number | null;
}

/**
 * The room of the module's timetable events on the session's day whose time overlaps the session's: cancelled ones left out,
 * a moved one where it now takes place (the timetable holds its new day, time and room). Only when every such event names the
 * same room; none, several rooms, or one without a room (online, not yet set) give null, never a guess.
 */
export function sessionRoom(timetable: Timetable, moduleCode: ModuleCode, session: IliasSession): string | null {
  const series = new Set(timetable.series.filter((s) => s.moduleCode === moduleCode).map((s) => s.id));
  const start = session.startMinute;
  const end = session.endMinute ?? (start === null ? null : start + 1);
  const matches = timetable.sessions.filter(
    (event) =>
      series.has(event.seriesId) &&
      event.date === session.date &&
      event.status !== "cancelled" &&
      (start === null || end === null || (event.startMinute < end && start < event.endMinute)),
  );
  const rooms = new Set(matches.map((event) => (event.online ? "" : (event.room?.trim() ?? ""))));
  const [room] = rooms;
  return rooms.size === 1 && room ? room : null;
}
