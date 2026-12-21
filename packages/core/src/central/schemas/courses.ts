/**
 * `veranstaltungen.json` v1: the central timetable, one entry per series of a course (a row of Alma's date list). Keys stay as
 * the contract names them; `adaptV1/courses.ts` expands an entry into concrete sessions.
 */
import * as v from "valibot";
import type { RegistrationWindow, UnofficialHint } from "../../events/types";
import { parseClock } from "../../time/berlin";
import { addDays, weekday, type IsoDate } from "../../time/isoDate";
import {
  clock,
  contractDate,
  dateRange,
  entryId,
  flag,
  isContractDate,
  moduleCode,
  optionalLine,
  requiredLine,
  semesterName,
  sourceLink,
} from "../fields";
import { parseListFile, type ListParse } from "../listFile";

export const V1_COURSE_KINDS = [
  "Vorlesung",
  "Übung",
  "Tutorium",
  "Seminar",
  "Kolloquium",
  "Praktikum",
  "Kurs",
  "Sonstige",
] as const;
export type V1CourseKind = (typeof V1_COURSE_KINDS)[number];

export const V1_WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;

/** Kinds that may carry an own name (`bezeichnung`); the other four steer groups and the grid and keep their kind. */
const NAMED_KINDS: readonly V1CourseKind[] = ["Kolloquium", "Praktikum", "Kurs", "Sonstige"];
const TEACHING_KINDS = ["vorlesung", "übung", "tutorium", "seminar"];

const change = v.pipe(
  v.object(
    {
      datum: contractDate,
      raum: optionalLine(120),
      von: v.optional(clock),
      bis: v.optional(clock),
      zusatz: flag,
    },
    "not-object",
  ),
  v.check((c) => (c.von === undefined) === (c.bis === undefined), "time-incomplete"),
  v.check((c) => c.von === undefined || c.bis === undefined || c.bis > c.von, "end-before-start"),
  v.check((c) => c.raum !== undefined || c.von !== undefined || c.zusatz, "empty-change"),
);

/** "2026-10-18T23:59": a day and a minute of Berlin wall time. */
const pointInTime = v.pipe(
  v.string("type"),
  v.regex(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/, "date-time"),
  v.check((value) => isContractDate(value.slice(0, 10)), "date"),
  v.transform((value) => ({ date: value.slice(0, 10), minute: parseClock(value.slice(11)) ?? 0 })),
);

const enrollmentWindow = v.pipe(
  v.object({ beginn: pointInTime, ende: pointInTime }, "not-object"),
  v.check(
    ({ beginn, ende }) => ende.date > beginn.date || (ende.date === beginn.date && ende.minute > beginn.minute),
    "end-before-start",
  ),
  v.transform(({ beginn, ende }): RegistrationWindow => ({
    from: beginn.date,
    fromMinute: beginn.minute,
    until: ende.date,
    untilMinute: ende.minute,
  })),
);

const MAX_ENROLLMENT_WINDOWS = 10;

/** `belegfristen`: each window on its own, so a broken one is left out and never takes the series or the others with it. */
const enrollmentWindows = v.pipe(
  v.fallback(v.optional(v.array(v.unknown()), []), []),
  v.transform((items) =>
    items.slice(0, MAX_ENROLLMENT_WINDOWS).flatMap((item) => {
      const window = v.safeParse(enrollmentWindow, item);
      return window.success ? [window.output] : [];
    }),
  ),
);

/**
 * One unofficial word from the cohort's chat (`inoffiziell`): one day (`datum`) or from a day on (`ab`), and what it says: the
 * session is cancelled, or in another room, or at another time. Never part of the official `ausfall`, room or times.
 */
const unofficialHint = v.pipe(
  v.object(
    {
      datum: v.optional(contractDate),
      ab: v.optional(contractDate),
      ausfall: flag,
      raum: optionalLine(120),
      beginn: v.optional(clock),
      ende: v.optional(clock),
    },
    "not-object",
  ),
  v.check((h) => (h.datum === undefined) !== (h.ab === undefined), "day"),
  v.check((h) => h.beginn === undefined || h.ende === undefined || h.ende > h.beginn, "end-before-start"),
  v.check((h) => h.ausfall || h.raum !== undefined || h.beginn !== undefined || h.ende !== undefined, "empty-hint"),
  v.transform(({ datum, ab, ausfall, raum, beginn, ende }): V1UnofficialHint => {
    const said: UnofficialHint = {
      ...(ausfall ? { cancelled: true as const } : {}),
      ...(raum !== undefined ? { room: raum } : {}),
      ...(beginn !== undefined ? { startMinute: beginn } : {}),
      ...(ende !== undefined ? { endMinute: ende } : {}),
    };
    // The check above leaves exactly one of the two.
    return datum !== undefined ? { day: datum, ...said } : { from: ab as IsoDate, ...said };
  }),
);

/** A hint for one day (`day`) or from a day on (`from`), with what it says. */
export type V1UnofficialHint = ({ day: IsoDate; from?: never } | { from: IsoDate; day?: never }) & UnofficialHint;

const MAX_UNOFFICIAL_HINTS = 50;

/** Each hint on its own, as `belegfristen`: a broken one is left out and never takes the series or the others with it. */
const unofficialHints = v.pipe(
  v.fallback(v.optional(v.array(v.unknown()), []), []),
  v.transform((items) =>
    items.slice(0, MAX_UNOFFICIAL_HINTS).flatMap((item) => {
      const hint = v.safeParse(unofficialHint, item);
      return hint.success ? [hint.output] : [];
    }),
  ),
);

export const v1CourseSchema = v.pipe(
  v.object(
    {
      id: entryId,
      code: moduleCode,
      art: v.pipe(
        v.optional(v.unknown(), ""),
        v.transform((value): V1CourseKind => V1_COURSE_KINDS.find((kind) => kind === value) ?? "Sonstige"),
      ),
      titel: requiredLine(120),
      // An unusable name is ignored, never a reason to drop the series.
      bezeichnung: v.fallback(optionalLine(30), undefined),
      gruppe: optionalLine(20),
      tag: v.picklist(V1_WEEKDAYS, "weekday"),
      von: clock,
      bis: clock,
      ct: flag,
      rhythmus: v.picklist(["wöchentlich", "14-täglich", "Einzeltermin"], "rhythm"),
      zeitraum: dateRange(400),
      raum: optionalLine(120),
      raum_seit: v.optional(contractDate),
      raum_vorher: optionalLine(120),
      // Alma's remark on this row ("Übung", "Nachholtermin", "online"), for each of its dates; an unusable one is ignored.
      bemerkung: v.fallback(optionalLine(200), undefined),
      // Alma's teaching language for the course ("deutsch", "englisch"); an unusable one is ignored, never the series.
      sprache: v.fallback(optionalLine(40), undefined),
      ausfall: v.optional(v.pipe(v.array(contractDate, "type"), v.maxLength(100, "too-many"))),
      // Alma cancelled the whole series or its parallel group; only `true` counts.
      abgesagt: flag,
      aenderungen: v.optional(v.pipe(v.array(change, "type"), v.maxLength(100, "too-many"))),
      belegfristen: enrollmentWindows,
      inoffiziell: unofficialHints,
      semester: semesterName,
      quelle_url: sourceLink,
    },
    "not-object",
  ),
  v.check((e) => e.bis > e.von, "end-before-start"),
  v.check((e) => e.rhythmus !== "Einzeltermin" || e.zeitraum.from === e.zeitraum.until, "single-date-range"),
  v.check((e) => V1_WEEKDAYS[weekday(e.zeitraum.from) - 1] === e.tag, "weekday-mismatch"),
  v.check(
    (e) =>
      (e.aenderungen ?? []).every(
        (c) => c.datum >= addDays(e.zeitraum.from, -31) && c.datum <= addDays(e.zeitraum.until, 31),
      ),
    "change-outside",
  ),
  v.transform((e) => ({
    ...e,
    bezeichnung:
      NAMED_KINDS.includes(e.art) && e.bezeichnung && !TEACHING_KINDS.includes(e.bezeichnung.toLowerCase())
        ? e.bezeichnung
        : undefined,
    // Order doesn't matter to anyone; dates outside the series can't cancel a session of it.
    ausfall: [...new Set(e.ausfall ?? [])].filter((d) => d >= e.zeitraum.from && d <= e.zeitraum.until).sort(),
    aenderungen: e.aenderungen ?? [],
  })),
);

export type V1Course = v.InferOutput<typeof v1CourseSchema>;
export type V1CourseChange = V1Course["aenderungen"][number];

export function parseCoursesFile(json: unknown): ListParse<V1Course> {
  return parseListFile(json, { key: "veranstaltungen", maxEntries: 3000, entry: v1CourseSchema });
}
