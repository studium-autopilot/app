/**
 * Central data (docs/central-data.md → Storing): fetch only what changed since this device applied it, read each updated file
 * through core's reader, then replace it in its own transaction together with its checksum. A file that failed to download, or
 * whose frame the reader rejects, keeps its last state and isn't remembered, so the next run fetches it again. A file missing
 * from a valid manifest keeps its last state too.
 */
import {
  CENTRAL_FILE_NAMES,
  CENTRAL_READER_VERSION,
  fetchCentralData,
  publishedCalendar,
  readCentralFile,
  teachingDays,
  type AppliedChecksums,
  type CentralData,
  type CentralFetchDeps,
  type CentralFetchResult,
  type CentralFileName,
} from "@studium-autopilot/core";
import type { Db } from "../data/db";
import type { CentralStatus } from "../data/deviceRepo";
import {
  forgetCentralChecksums,
  putCentralData,
  putCentralFile,
  replaceEvents,
  replaceTimetable,
} from "../data/referenceRepo";

export type CentralSource = (applied: AppliedChecksums) => Promise<CentralFetchResult>;

export function liveCentralSource(deps: CentralFetchDeps): CentralSource {
  return (applied) => fetchCentralData(deps, applied);
}

export interface CentralApplied {
  updated: CentralFileName[];
  failed: CentralFileName[];
}

/** Where each file's data goes: its own reference table, or next to its checksum. */
const WRITERS: { [K in CentralFileName]: (tx: Db, data: CentralData[K]) => Promise<void> } = {
  "termine.json": (tx, events) => replaceEvents(tx, "central", events),
  "semester.json": (tx, periods) => putCentralData(tx, "semester.json", periods),
  "veranstaltungen.json": (tx, timetable) => replaceTimetable(tx, "central", timetable),
  "kapitel.json": (tx, lists) => putCentralData(tx, "kapitel.json", lists),
  "angebote.json": (tx, talks) => replaceEvents(tx, "offers", talks),
  "literatur.json": (tx, lists) => putCentralData(tx, "literatur.json", lists),
  "quellen.json": (tx, groups) => putCentralData(tx, "quellen.json", groups, CENTRAL_READER_VERSION),
};

export async function applyCentral(db: Db, result: CentralFetchResult, now: number): Promise<CentralApplied> {
  const applied: CentralApplied = { updated: [], failed: [] };
  if (result.kind !== "ok") return applied;
  const { files } = result;
  // Days without teaching come from the bundled semester calendar; exam periods don't affect them.
  const isTeachingDay = teachingDays(publishedCalendar());

  async function apply<K extends CentralFileName>(name: K): Promise<void> {
    const outcome = files[name];
    if (outcome.status === "failed") applied.failed.push(name);
    if (outcome.status !== "updated") return;
    const read = readCentralFile(name, outcome.json, isTeachingDay);
    if (!read.ok) {
      applied.failed.push(name);
      return;
    }
    await db.transaction(async (tx) => {
      await putCentralFile(tx, name, outcome.sha256, now);
      await WRITERS[name](tx, read.data);
    });
    applied.updated.push(name);
  }

  for (const name of CENTRAL_FILE_NAMES) await apply(name);
  return applied;
}

/**
 * Data stored by another version of the reader is read again: the device forgets its checksums, so the next fetch replaces
 * every file. True when it did; the caller reloads the reference state and remembers `CENTRAL_READER_VERSION` once fetched.
 */
export async function forgetOtherReader(db: Db, storedVersion: number): Promise<boolean> {
  if (storedVersion === CENTRAL_READER_VERSION) return false;
  await forgetCentralChecksums(db, CENTRAL_FILE_NAMES);
  return true;
}

export function centralStatus(
  result: CentralFetchResult,
  applied: CentralApplied,
  previous: CentralStatus,
  now: number,
): CentralStatus {
  if (result.kind === "paused") return { state: "paused", checkedAt: now, notice: result.manifest.notice ?? null };
  if (result.kind === "failed") return { ...previous, state: previous.checkedAt === null ? "failed" : "stale" };
  return { state: applied.failed.length ? "stale" : "current", checkedAt: now, notice: result.manifest.notice ?? null };
}
