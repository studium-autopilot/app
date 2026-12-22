/**
 * Reference data: what the central data, the ILIAS calendar feed and the Alma timetable feed say. Replaceable as a whole per
 * source; the student's state hangs on the same ids in separate rows (`userRepo.ts`), so replacing never loses it.
 */
import {
  CENTRAL_DEPARTMENT,
  CENTRAL_READER_VERSION,
  DEPARTMENT_GROUPS,
  type AppliedChecksums,
  type CentralData,
  type CentralFileName,
  type ChapterList,
  type CourseSeries,
  type ExamPeriod,
  type ModuleLiterature,
  type Session,
  type SourceGroup,
  type StudyEvent,
  type Timetable,
} from "@studium-autopilot/core";
import { parseJson, type Db } from "./db";
import { loadDeviceValue, saveDeviceValue } from "./deviceRepo";

/**
 * `offers` are the talks of `angebote.json`: central events, kept in their own layer so each file replaces only its rows. Like
 * central dates, they reach the study view only for the groups the student follows.
 */
export type EventLayer = "central" | "offers" | "ilias";
export type TimetableLayer = "central" | "alma";

export interface ReferenceState {
  checksums: AppliedChecksums;
  /** The exam periods of `semester.json`. */
  examPeriods: readonly ExamPeriod[];
  /** The chapter lists of `kapitel.json`. */
  chapterLists: readonly ChapterList[];
  /** The groups of `quellen.json` a student can follow. */
  sourceGroups: readonly SourceGroup[];
  /** The literature lists of `literatur.json`. */
  literature: readonly ModuleLiterature[];
  events: Readonly<Record<EventLayer, readonly StudyEvent[]>>;
  timetables: Readonly<Record<TimetableLayer, Timetable>>;
}

export const EMPTY_TIMETABLE: Timetable = { series: [], sessions: [] };

/** First `CENTRAL_READER_VERSION` whose cached `quellen.json` `SourceGroup` entries carry `department`. */
const SOURCE_GROUP_DEPARTMENT_READER = 21;

/**
 * Cached `quellen.json` from a pre-21 reader omits `department` on every group. Without normalizing legacy WiWi groups at read
 * time, an offline upgrade would classify them as university-wide (`null`) until the first online refresh. Reader-21+ caches
 * are never touched, because `department: undefined` there means explicit `fachbereich: "alle"`.
 */
function normalizeLegacySourceGroups(groups: SourceGroup[], readerVersion: number): SourceGroup[] {
  if (readerVersion >= SOURCE_GROUP_DEPARTMENT_READER || groups.length === 0) return groups;
  return groups.map((group) =>
    group.department === undefined && DEPARTMENT_GROUPS.has(group.id)
      ? { ...group, department: CENTRAL_DEPARTMENT }
      : group,
  );
}

export async function loadReference(db: Db): Promise<ReferenceState> {
  const centralReader = await loadDeviceValue(db, "centralReader", 0);
  const sourceGroupsReader = await loadDeviceValue(db, "sourceGroupsReader", 0);
  const quellenReader = Math.max(centralReader, sourceGroupsReader);
  const fileRows = await db.all<{ name: CentralFileName; sha256: string; data: string | null }>(
    "SELECT name, sha256, data FROM central_file",
  );
  const checksums: AppliedChecksums = {};
  const data = new Map<CentralFileName, string | null>();
  for (const row of fileRows) {
    checksums[row.name] = row.sha256;
    data.set(row.name, row.data);
  }
  // Builds before the reader version (`forgetOtherReader`) stored the whole file, an object; it counts as empty until the next
  // refresh reads the file again, or the app's start would fail on it.
  const stored = <T>(name: CentralFileName): T[] => {
    const value = parseJson<unknown>(data.get(name) ?? null, []);
    return Array.isArray(value) ? (value as T[]) : [];
  };
  const eventRows = await db.all<{ source: EventLayer; data: string }>(
    "SELECT source, data FROM ref_event ORDER BY id",
  );
  const events: Record<EventLayer, StudyEvent[]> = { central: [], offers: [], ilias: [] };
  for (const row of eventRows) {
    const event = parseJson<StudyEvent | null>(row.data, null);
    if (event) events[row.source]?.push(event);
  }
  return {
    checksums,
    examPeriods: stored<ExamPeriod>("semester.json"),
    chapterLists: stored<ChapterList>("kapitel.json"),
    sourceGroups: normalizeLegacySourceGroups(stored<SourceGroup>("quellen.json"), quellenReader),
    literature: stored<ModuleLiterature>("literatur.json"),
    events,
    timetables: { central: await loadTimetable(db, "central"), alma: await loadTimetable(db, "alma") },
  };
}

async function loadTimetable(db: Db, layer: TimetableLayer): Promise<Timetable> {
  const series = (await db.all<{ data: string }>("SELECT data FROM ref_series WHERE layer = ? ORDER BY id", [layer]))
    .map((r) => parseJson<CourseSeries | null>(r.data, null))
    .filter((s): s is CourseSeries => s !== null);
  const sessions = (
    await db.all<{ data: string }>(
      "SELECT data FROM ref_session WHERE layer = ? ORDER BY date, start_minute, series_id",
      [layer],
    )
  )
    .map((r) => parseJson<Session | null>(r.data, null))
    .filter((s): s is Session => s !== null);
  return { series, sessions };
}

/** Remembers the checksum of the version this device applied (its data stays empty until `putCentralData`). */
export async function putCentralFile(db: Db, name: CentralFileName, sha256: string, at: number): Promise<void> {
  await db.run("INSERT OR REPLACE INTO central_file (name, sha256, applied_at, data) VALUES (?, ?, ?, NULL)", [
    name,
    sha256,
    at,
  ]);
}

/**
 * Forgets every applied checksum, so the next fetch takes every file again, and drops files the app no longer reads. Stored
 * data stays until the new version replaces it.
 */
export async function forgetCentralChecksums(db: Db, read: readonly CentralFileName[]): Promise<void> {
  await db.run(`DELETE FROM central_file WHERE name NOT IN (${read.map(() => "?").join(", ")})`, [...read]);
  await db.run("UPDATE central_file SET sha256 = ''");
}

/**
 * The data of a file without a table of its own, next to its checksum. For `quellen.json`, records `sourceGroupsReader` in the
 * same transaction so a crash before `centralReader` updates never misclassifies freshly written groups as pre-21.
 */
export async function putCentralData<K extends "semester.json" | "kapitel.json" | "literatur.json" | "quellen.json">(
  db: Db,
  name: K,
  data: CentralData[K],
  readerVersion: number = CENTRAL_READER_VERSION,
): Promise<void> {
  await db.run("UPDATE central_file SET data = ? WHERE name = ?", [JSON.stringify(data), name]);
  if (name === "quellen.json") await saveDeviceValue(db, "sourceGroupsReader", readerVersion);
}

/** Replaces every event of the layer. */
export async function replaceEvents(db: Db, layer: EventLayer, events: readonly StudyEvent[]): Promise<void> {
  await db.run("DELETE FROM ref_event WHERE source = ?", [layer]);
  await upsertEvents(db, layer, events);
}

/** Adds or updates events without removing any: an incomplete ILIAS feed must not read as "these deadlines are gone". */
export async function upsertEvents(db: Db, layer: EventLayer, events: readonly StudyEvent[]): Promise<void> {
  for (const event of events) {
    await db.run("INSERT OR REPLACE INTO ref_event (id, source, data) VALUES (?, ?, ?)", [
      event.id,
      layer,
      JSON.stringify(event),
    ]);
  }
}

export async function replaceTimetable(db: Db, layer: TimetableLayer, timetable: Timetable): Promise<void> {
  await db.run("DELETE FROM ref_series WHERE layer = ?", [layer]);
  await db.run("DELETE FROM ref_session WHERE layer = ?", [layer]);
  for (const series of timetable.series) {
    await db.run("INSERT OR REPLACE INTO ref_series (id, layer, data) VALUES (?, ?, ?)", [
      series.id,
      layer,
      JSON.stringify(series),
    ]);
  }
  for (const session of timetable.sessions) {
    await db.run(
      "INSERT OR REPLACE INTO ref_session (layer, series_id, date, start_minute, data) VALUES (?, ?, ?, ?, ?)",
      [layer, session.seriesId, session.date, session.startMinute, JSON.stringify(session)],
    );
  }
}
