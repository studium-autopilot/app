/**
 * `termine.json` v1: deadlines, exams and university events. Keys stay as the contract names them; `adaptV1/events.ts` turns an
 * entry into a `StudyEvent`.
 */
import * as v from "valibot";
import { daysBetween } from "../../time/isoDate";
import { parseClock } from "../../time/berlin";
import {
  checkedDate,
  contractDate,
  entryId,
  flag,
  groupRef,
  moduleCode,
  optionalLine,
  requiredLine,
  semesterName,
  sourceLink,
  topic,
} from "../fields";
import { parseListFile, type ListParse } from "../listFile";
import { V1_WEEKDAYS } from "./courses";

export const V1_EVENT_CATEGORIES = [
  "Semester",
  "Vorlesungsfrei",
  "Prüfung",
  "Frist",
  "Einführung",
  "Lehre",
  "Fachschaft",
  "Veranstaltung",
] as const;
export type V1EventCategory = (typeof V1_EVENT_CATEGORIES)[number];

/** Known `bereich` values; an unknown one is ignored (the entry stays, for everyone). */
const AREAS = ["schluesselqualifikation"] as const;

/** The kinds of parallel groups a date can be for (`fuer.art`), as `veranstaltungen.json` names them. */
const GROUP_KINDS = ["Übung", "Tutorium"] as const;

/**
 * `fuer`: the module's parallel groups of one kind that meet on one weekday (`{ art, tag }`). Other keys or values leave it unset:
 * the entry stays, for everyone, as the contract says.
 */
const forGroups = v.pipe(
  v.optional(v.unknown()),
  v.transform((value) => {
    if (typeof value !== "object" || value === null || Object.keys(value).sort().join() !== "art,tag") return undefined;
    const { art, tag } = value as { art: unknown; tag: unknown };
    const kind = GROUP_KINDS.find((known) => known === art);
    const day = V1_WEEKDAYS.find((known) => known === tag);
    return kind && day ? { art: kind, tag: day } : undefined;
  }),
);

const TIME_SPAN = /^(\d{2}:\d{2})(?:\s*[–-]\s*(\d{2}:\d{2}))?$/;

/** `uhrzeit`: "HH:MM" or "HH:MM–HH:MM" (en dash or hyphen) → minutes; the end must be after the start. */
const timeSpan = v.pipe(
  v.string("type"),
  v.rawTransform(({ dataset, addIssue, NEVER }) => {
    const match = TIME_SPAN.exec(dataset.value.trim());
    const start = match?.[1] ? parseClock(match[1]) : null;
    const end = match?.[2] ? parseClock(match[2]) : undefined;
    if (start === null || start >= 1440 || end === null || (end !== undefined && end <= start)) {
      addIssue({ message: "clock" });
      return NEVER;
    }
    return end === undefined ? { start } : { start, end };
  }),
);

export const v1EventSchema = v.pipe(
  v.object(
    {
      id: entryId,
      titel: requiredLine(120),
      datum: contractDate,
      bis: v.optional(contractDate),
      uhrzeit: v.optional(timeSpan),
      ort: optionalLine(120),
      kategorie: v.picklist(V1_EVENT_CATEGORIES, "category"),
      status: v.picklist(["offiziell", "geschätzt"], "status"),
      // From the cohort's chat, confirmed by no official source; such a date is also "geschätzt", for apps that don't know this.
      inoffiziell: flag,
      code: v.optional(moduleCode),
      bereich: v.pipe(
        v.optional(v.unknown()),
        v.transform((value) => AREAS.find((area) => area === value)),
      ),
      gruppe: groupRef,
      thema: topic,
      fuer: forGroups,
      // Only on the export's enrollment dates: the semester of the Alma page the window belongs to.
      semester: v.optional(semesterName),
      quelle_url: v.optional(sourceLink),
      quelle_text: optionalLine(200),
      info: optionalLine(200),
      geprueft: v.optional(checkedDate),
    },
    "not-object",
  ),
  v.check((entry) => entry.bis === undefined || entry.bis >= entry.datum, "end-before-start"),
  v.check((entry) => entry.bis === undefined || daysBetween(entry.datum, entry.bis) <= 400, "range-too-long"),
  v.transform((entry) => (entry.bis === entry.datum ? { ...entry, bis: undefined } : entry)),
);

export type V1Event = v.InferOutput<typeof v1EventSchema>;

export function parseEventsFile(json: unknown): ListParse<V1Event> {
  return parseListFile(json, { key: "termine", maxEntries: 2000, entry: v1EventSchema });
}
