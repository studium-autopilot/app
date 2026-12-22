/**
 * One reader per central file: the JSON as published → what the app stores. Fetched files and the demo snapshot both go through
 * here, so they take the same path. A file whose frame its reader rejects keeps the device's last good state.
 */
import type { StudyEvent } from "../events/types";
import type { ExamPeriod } from "../study/semester/calendar";
import type { Timetable } from "../study/timetable/sessions";
import type { ChapterList } from "../studyPlan/types";
import { adaptChapterLists } from "./adaptV1/chapters";
import { adaptCourses, type IsTeachingDay } from "./adaptV1/courses";
import { adaptEvents } from "./adaptV1/events";
import { adaptLiterature } from "./adaptV1/literature";
import { adaptOffers } from "./adaptV1/offers";
import { adaptSourceGroups } from "./adaptV1/sources";
import type { FileRejection, ListParse } from "./listFile";
import { parseChaptersFile } from "./schemas/chapters";
import { parseCoursesFile } from "./schemas/courses";
import { parseEventsFile } from "./schemas/events";
import { parseLiteratureFile } from "./schemas/literature";
import type { CentralFileName } from "./schemas/manifest";
import { parseOffersFile } from "./schemas/offers";
import { parseExamPeriods } from "./schemas/semester";
import { parseSourcesFile } from "./schemas/sources";
import type { ModuleLiterature, SourceGroup } from "./types";

/**
 * Bump when `readCentralFile` gives different output for the same file (an adapter fix, a new field, other teaching days):
 * devices then forget the checksums they applied and fetch every file again, so stored data never lags behind the reader.
 * `snapshot.test.ts` records the digest of the snapshot's output next to this number and fails until both are updated.
 */
export const CENTRAL_READER_VERSION = 21;

/** What each file contributes. */
export interface CentralData {
  "termine.json": StudyEvent[];
  "semester.json": ExamPeriod[];
  "veranstaltungen.json": Timetable;
  "kapitel.json": ChapterList[];
  /** The talks of `angebote.json`, as voluntary events of their group. */
  "angebote.json": StudyEvent[];
  "literatur.json": ModuleLiterature[];
  "quellen.json": SourceGroup[];
}

export type CentralRead<T> = { ok: true; data: T } | { ok: false; reason: FileRejection };

type Readers = { [K in CentralFileName]: (json: unknown, isTeachingDay: IsTeachingDay) => CentralRead<CentralData[K]> };

const READERS: Readers = {
  "termine.json": (json) => list(parseEventsFile(json), adaptEvents),
  "semester.json": (json) => list(parseExamPeriods(json), (periods) => [...periods]),
  "veranstaltungen.json": (json, isTeachingDay) =>
    list(parseCoursesFile(json), (entries) => adaptCourses(entries, isTeachingDay)),
  "kapitel.json": (json) => list(parseChaptersFile(json), adaptChapterLists),
  "angebote.json": (json) => list(parseOffersFile(json), adaptOffers),
  "literatur.json": (json) => list(parseLiteratureFile(json), adaptLiterature),
  "quellen.json": (json) => list(parseSourcesFile(json), adaptSourceGroups),
};

/** `isTeachingDay` expands course series: a regular date without teaching (break, day off) is a cancelled session. */
export function readCentralFile<K extends CentralFileName>(
  name: K,
  json: unknown,
  isTeachingDay: IsTeachingDay,
): CentralRead<CentralData[K]> {
  return READERS[name](json, isTeachingDay);
}

function list<E, T>(parsed: ListParse<E>, adapt: (entries: readonly E[]) => T): CentralRead<T> {
  return parsed.ok ? { ok: true, data: adapt(parsed.list.entries) } : { ok: false, reason: parsed.reason };
}
