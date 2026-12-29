/**
 * The selected day's lectures on Termine (Philip, 23.12.: "A day also shows its lectures"), as rows by time. One that falls out for a
 * break or a free day is none: the day's head names it ("vorlesungsfrei"). While a course's group isn't known yet, its parallel
 * groups at one time are one row, which opens them all, as the week's shared box does; one that was moved or added keeps a row
 * of its own, which says so.
 */
import {
  entriesBetween,
  type CourseGroups,
  type CourseSeries,
  type IsoDate,
  type ProgrammeCatalog,
  type Session,
  type Timetable,
} from "@studium-autopilot/core";
import { joinParts, timeRange, unofficialLabel, type Tone } from "../../ui/text";
import { courseOfSeries } from "./groups";
import { sessionHead } from "./sessionHead";

export interface DayLecture {
  /** The first of `ids`. */
  series: CourseSeries;
  session: Session;
  /** Every series the row stands for: one, or a course's parallel groups at this time. */
  ids: readonly string[];
  /** The student's group of the course isn't known, so this may not be theirs. */
  unsure: boolean;
}

/** `missing`: the courses whose group isn't known (`missingGroups`); `free`: the day has no lectures by the calendar. */
export function dayLectures(
  timetable: Timetable,
  missing: readonly CourseGroups[],
  day: IsoDate,
  free = false,
): DayLecture[] {
  const rows = new Map<string, DayLecture>();
  for (const { series, session } of entriesBetween(timetable, day, day)) {
    if (session.status === "cancelled" && (free || session.cancelledBy === "break")) continue;
    const course = courseOfSeries(missing, series.id);
    const slot = `${session.startMinute}-${session.endMinute}-${session.status === "cancelled"}`;
    const alike = session.status === "normal" || session.status === "cancelled";
    const key = course && alike ? `${course.key}@${slot}` : `${series.id}@${slot}`;
    const row = rows.get(key);
    if (row) rows.set(key, { ...row, ids: [...row.ids, series.id] });
    else rows.set(key, { series, session, ids: [series.id], unsure: course !== undefined });
  }
  return [...rows.values()];
}

export interface LectureWords {
  title: string;
  states: { label: string; tone: Tone }[];
  /** "10:15–11:45", a moved one's "… statt …". */
  times: string;
  /** "Vorlesung". */
  kind: string;
  /** Group and room, for a line that has room for both. */
  place: string;
  /** "Gruppe 1", "3 Gruppen". */
  group: string | null;
  /** The room of this one session, as Alma writes it. */
  room: string | null;
  /** What the cohort's chat says of it, under the official words. */
  said: string | null;
  struck: boolean;
}

/** "S100 Mathe", "10:15–11:45", "Vorlesung", "Kupferbau, Hörsaal 21"; a change says what it was ("… statt Neue Aula, Hörsaal 9"). */
export function lectureWords({ series, session, ids, unsure }: DayLecture, catalog: ProgrammeCatalog): LectureWords {
  const head = sessionHead(catalog, series);
  const cancelled = session.status === "cancelled";
  const usual = session.status === "changed" ? session.usual : undefined;
  const times = timeRange(session.startMinute, session.endMinute);
  const usualTimes = usual && timeRange(usual.startMinute, usual.endMinute);
  const timeMoved = usualTimes !== undefined && usualTimes !== times;
  const roomMoved = usual !== undefined && session.room !== undefined && usual.room !== session.room;
  const place = session.room ?? (session.online ? "online" : null);
  const states: LectureWords["states"] = [];
  if (cancelled) states.push({ label: "fällt aus", tone: "warn" });
  else if (session.status === "extra") states.push({ label: "zusätzlicher Termin", tone: "warn" });
  else if (session.status === "changed")
    states.push({
      label:
        timeMoved && roomMoved
          ? "Raum und Zeit geändert"
          : timeMoved
            ? "Zeit geändert"
            : roomMoved
              ? "Raum geändert"
              : "geändert",
      tone: "warn",
    });
  if (unsure) states.push({ label: "je nach Gruppe", tone: "neutral" });
  return {
    title: head.title,
    states,
    times: timeMoved ? `${times} statt ${usualTimes}` : times,
    kind: head.kind,
    place: joinParts(
      ids.length > 1 ? `${ids.length} Gruppen` : head.facts[0],
      ids.length > 1 ? null : roomMoved && usual.room ? `${place} statt ${usual.room}` : place,
    ),
    group: ids.length > 1 ? `${ids.length} Gruppen` : (head.facts[0] ?? null),
    room: ids.length > 1 ? null : place,
    said: ids.length > 1 ? null : unofficialLabel(session.unofficial),
    struck: cancelled,
  };
}
