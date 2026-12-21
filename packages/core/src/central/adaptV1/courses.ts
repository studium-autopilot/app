/**
 * `veranstaltungen.json` v1 entries → course series and concrete sessions. The contract publishes series plus exceptions; the
 * app stores occurrences, so this expands each entry once: every date of the rhythm, cancelled ones (`cancelledBy: "break"` on
 * days without teaching, `"source"` for a listed cancellation), changes as `changed` with the `usual` slot, extra dates as
 * `extra`. Explicit dates (single dates, changes, extra dates) are never cancelled for falling outside the teaching days: the
 * university said they happen. Alma's enrollment windows (`belegfristen`) go onto the series as `enrollment`. A series Alma
 * cancelled as a whole (`abgesagt`) is `cancelled`, and each of its dates is, listed in `ausfall` or not. The cohort's unofficial
 * word (`inoffiziell`) goes beside a session's official fields as `unofficial`, never into them. Alma's remark on an entry
 * (`bemerkung`) goes onto each session made from it as `remark`, not onto the series, which other entries share.
 */
import type { CourseKind, CourseSeries, RegistrationWindow, Session, UnofficialHint } from "../../events/types";
import { shortHash } from "../../hash";
import { titleKey } from "../../text";
import type { IsoDate } from "../../time/isoDate";
import { seriesDates } from "../../study/semester/teachingDays";
import { isOnlineRoom } from "../../sources/online";
import { unofficialHint } from "../../sources/unofficial";
import {
  V1_WEEKDAYS,
  type V1Course,
  type V1CourseChange,
  type V1CourseKind,
  type V1UnofficialHint,
} from "../schemas/courses";
import type { Timetable } from "../../study/timetable/sessions";
import { compareText } from "../../sources/order";

/** `art` → the course kind; also what a date for parallel groups names (`fuer.art`, `adaptV1/events.ts`). */
export const COURSE_KIND: Readonly<Record<V1CourseKind, CourseKind>> = {
  Vorlesung: "lecture",
  Übung: "exercise",
  Tutorium: "tutorial",
  Seminar: "seminar",
  Kolloquium: "seminar",
  Praktikum: "other",
  Kurs: "other",
  Sonstige: "other",
};

const CT_MINUTES = 15;

export type IsTeachingDay = (date: IsoDate) => boolean;

/**
 * One series per course: entries with the same semester, module, kind, group and title (the slots of a lecture, the dates of a
 * block course) share it, so hiding a course hides all of its dates, and their enrollment windows are the series'.
 */
export function adaptCourses(entries: readonly V1Course[], isTeachingDay: IsTeachingDay): Timetable {
  const series = new Map<string, CourseSeries>();
  const sessions: Session[] = [];
  for (const entry of entries) {
    const one = seriesOf(entry);
    const known = series.get(one.id);
    series.set(one.id, known ? joined(known, one) : one);
    sessions.push(...sessionsOf(entry, one.id, isTeachingDay));
  }
  sessions.sort(
    (a, b) => compareText(a.date, b.date) || a.startMinute - b.startMinute || compareText(a.seriesId, b.seriesId),
  );
  return { series: [...series.values()], sessions };
}

export function seriesOf(entry: V1Course): CourseSeries {
  const key = [entry.semester, entry.code, entry.art, entry.gruppe ?? "", titleKey(entry.titel)].join("|");
  return {
    id: `central:${slug(entry.semester)}-${entry.code.toLowerCase()}-${slug(entry.art)}-${shortHash(key)}`,
    source: "central",
    moduleCode: entry.code,
    kind: COURSE_KIND[entry.art],
    // A course outside Alma has an official name of its own ("Data Science Lab"); otherwise Alma's title.
    title: entry.bezeichnung ?? entry.titel,
    ...(entry.gruppe ? { group: entry.gruppe } : {}),
    semester: entry.semester,
    ...(entry.belegfristen.length
      ? { enrollment: { windows: sortedWindows(entry.belegfristen), url: entry.quelle_url } }
      : {}),
    ...(entry.abgesagt ? { cancelled: true as const } : {}),
    ...(entry.sprache ? { language: entry.sprache } : {}),
  };
}

const windowKey = (w: RegistrationWindow) =>
  `${w.from}|${String(w.fromMinute).padStart(4, "0")}|${w.until}|${String(w.untilMinute).padStart(4, "0")}`;

/** By opening, each window once. */
function sortedWindows(windows: readonly RegistrationWindow[]): RegistrationWindow[] {
  const unique = new Map(windows.map((w) => [windowKey(w), w]));
  return [...unique.entries()].sort(([a], [b]) => compareText(a, b)).map(([, w]) => w);
}

/** Another entry of the same course: its enrollment windows join, and the course is cancelled only while every entry is. */
function joined(known: CourseSeries, other: CourseSeries): CourseSeries {
  const { cancelled, ...rest } = known;
  const base: CourseSeries = cancelled && other.cancelled ? known : rest;
  const withLang: CourseSeries = !base.language && other.language ? { ...base, language: other.language } : base;
  if (!other.enrollment) return withLang;
  const windows = sortedWindows([...(known.enrollment?.windows ?? []), ...other.enrollment.windows]);
  return { ...withLang, enrollment: { windows, url: known.enrollment?.url ?? other.enrollment.url } };
}

function sessionsOf(entry: V1Course, seriesId: string, isTeachingDay: IsTeachingDay): Session[] {
  const single = entry.rhythmus === "Einzeltermin";
  const regular = single
    ? [entry.zeitraum.from]
    : seriesDates(
        {
          from: entry.zeitraum.from,
          until: entry.zeitraum.until,
          weekday: V1_WEEKDAYS.indexOf(entry.tag) + 1,
          everyWeeks: entry.rhythmus === "14-täglich" ? 2 : 1,
        },
        () => true,
      );
  const cancelled = new Set(entry.ausfall);
  const changes = new Map<IsoDate, V1CourseChange>();
  for (const change of entry.aenderungen) if (!changes.has(change.datum)) changes.set(change.datum, change);

  const out: Session[] = [];
  const regularSet = new Set(regular);
  for (const date of regular) {
    const change = changes.get(date);
    // A break or day off comes first: the series doesn't run, whatever else is listed for that day.
    const breakDay = !single && !isTeachingDay(date) && !(change && !change.zusatz);
    if (breakDay) out.push(session(entry, seriesId, date, "cancelled", undefined, "break"));
    else if (entry.abgesagt || cancelled.has(date))
      out.push(session(entry, seriesId, date, "cancelled", undefined, "source"));
    else if (change && !change.zusatz) out.push(session(entry, seriesId, date, "changed", change));
    else out.push(session(entry, seriesId, date, "normal"));
  }
  for (const change of changes.values()) {
    if (change.zusatz) out.push(session(entry, seriesId, change.datum, "extra", change));
    else if (!regularSet.has(change.datum) && !cancelled.has(change.datum))
      out.push(session(entry, seriesId, change.datum, "changed", change));
  }
  return entry.inoffiziell.length ? out.map((one) => withUnofficial(one, entry.inoffiziell)) : out;
}

/**
 * The unofficial word on a session (`inoffiziell`): the hints for its day, a later `ab` over an earlier one and a hint for the
 * day over both, each field on its own ("ab 08:30" from one week on, and a room for one day of them, both hold that day).
 */
function withUnofficial(one: Session, hints: readonly V1UnofficialHint[]): Session {
  const applying = hints
    .filter((hint) => (hint.day !== undefined ? hint.day === one.date : hint.from <= one.date))
    .sort(
      (a, b) => Number(a.day !== undefined) - Number(b.day !== undefined) || compareText(a.from ?? "", b.from ?? ""),
    );
  if (!applying.length) return one;
  const said = applying.reduce<UnofficialHint>((all, { day: _day, from: _from, ...hint }) => ({ ...all, ...hint }), {});
  const hint = unofficialHint(said, one);
  return hint ? { ...one, unofficial: hint } : one;
}

function session(
  entry: V1Course,
  seriesId: string,
  date: IsoDate,
  status: Session["status"],
  change?: V1CourseChange,
  cancelledBy?: Session["cancelledBy"],
): Session {
  const shift = entry.ct ? CT_MINUTES : 0;
  const times = (start: number, end: number) => ({
    startMinute: start + shift,
    endMinute: Math.max(start + shift, end - shift),
  });
  const usualRoom = roomOn(entry, date);
  const room = change?.raum ?? usualRoom;
  return {
    seriesId,
    date,
    ...times(change?.von ?? entry.von, change?.bis ?? entry.bis),
    ...(room ? { room } : {}),
    online: isOnlineRoom(room),
    status,
    ...(status === "changed"
      ? { usual: { ...(usualRoom ? { room: usualRoom } : {}), ...times(entry.von, entry.bis) } }
      : {}),
    ...(cancelledBy ? { cancelledBy } : {}),
    ...(entry.bemerkung ? { remark: entry.bemerkung } : {}),
  };
}

/** Before a permanent move (`raum_seit`) the series met in `raum_vorher`. */
function roomOn(entry: V1Course, date: IsoDate): string | undefined {
  return entry.raum_seit && entry.raum_vorher && date < entry.raum_seit ? entry.raum_vorher : entry.raum;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
