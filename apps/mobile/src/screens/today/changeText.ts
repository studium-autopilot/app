/**
 * Änderungen in words: Heute's line ("3 Änderungen", "B180 Vorlesung fällt morgen aus · 2 in ILIAS") and a row of the
 * timetable's changes on the page Änderungen. A course's same change on several days is one (`changeGroups`).
 */
import { roomName, type IsoDate, type SessionChangeGroup } from "@studium-autopilot/core";
import { timetableChangeLine } from "../../services/notificationText";
import { count, COURSE_KIND_LABEL, joinParts, plural, shortDate, timeRange, type Tone } from "../../ui/text";

/** Heute's line: how many changes, then the one change of the timetable in words (or how many) and how many in ILIAS. */
export function changesLine(
  groups: readonly SessionChangeGroup[],
  ilias: number,
  today: IsoDate,
): { title: string; meta: string } {
  const [only] = groups;
  const timetable =
    only && groups.length === 1
      ? timetableChangeLine(only, today)
      : groups.length
        ? `${groups.length} im Stundenplan`
        : null;
  return {
    title: count(groups.length + ilias, "Änderung", "Änderungen"),
    meta: joinParts(timetable, ilias ? `${ilias} in ILIAS` : null),
  };
}

/** What changed, as the row's coloured word. */
export function changeState(group: SessionChangeGroup): { label: string; tone: Tone } {
  const { first } = group;
  switch (first.kind) {
    case "cancelled":
      return { label: "fällt aus", tone: "warn" };
    case "reinstated":
      return { label: "findet statt", tone: "good" };
    case "added":
      return { label: plural(group.dates.length, "neuer Termin", "neue Termine"), tone: "info" };
    case "moved":
      return {
        label: first.room && first.time ? "Raum und Zeit geändert" : first.room ? "Raum geändert" : "Zeit geändert",
        tone: "warn",
      };
  }
}

/**
 * The row's meta line: the kind, the days when there are several, the time and room as they are now, and what they were
 * ("Vorlesung · 4 Termine bis Di 08.12. · 10:00–12:00 · Kupferbau, Hörsaal 21 statt Neue Aula, Hörsaal 9"), each room in the
 * timetable's one form (`roomName`).
 */
export function changeMeta(group: SessionChangeGroup, today: IsoDate): string {
  const { first, dates } = group;
  const { before, after } = first;
  const last = dates[dates.length - 1];
  const days =
    dates.length > 1 && last ? `${count(dates.length, "Termin", "Termine")} bis ${shortDate(last, today)}` : null;
  const times = timeRange(after.startMinute, after.endMinute);
  const was = before ? timeRange(before.startMinute, before.endMinute) : null;
  const time = first.kind === "moved" && first.time && was ? `${times} statt ${was}` : times;
  const now = after.room ? roomName(after.room) : null;
  const room =
    first.kind === "moved" && first.room && before?.room ? `${now ?? ""} statt ${roomName(before.room)}` : now;
  return joinParts(COURSE_KIND_LABEL[first.courseKind], days, time, room);
}
