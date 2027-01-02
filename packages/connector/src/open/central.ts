/**
 * The central data (`ecoba-daten` v1) for the public tools: the timetable of every series, the central dates and their groups, read with the
 * app's own fetcher and readers. Kept 15 minutes per isolate; a file that didn't change since is not fetched again (its checksum
 * is passed as applied). When a fetch fails, the last data read is served with its time; only without any is it unavailable.
 * The Worker passes a GET that reaches only the central data's host; dev mode and tests pass the demo's files instead.
 * Calls while a fetch runs share it, but only for `runningMs`: workerd cancels a request's work when its client goes, so a shared
 * fetch can stay unsettled for good, and past that time it counts as cut off and the next call fetches again (as `mensa.ts`).
 */
import {
  fetchCentralData,
  groupDepartmentsOf,
  isCentralDepartmentDate,
  publishedCalendar,
  readCentralFile,
  teachingDays,
  type AppliedChecksums,
  type CentralFetchDeps,
  type Clock,
  type StudyEvent,
  type Timetable,
} from "@studium-autopilot/core";

export const CENTRAL_MAX_AGE_MS = 15 * 60_000;
const RETRY_MS = 60_000;
/** Past the manifest's and the files' time limits one after another (10 s each in the Worker, `outbound.ts`). */
export const CENTRAL_RUNNING_MS = 60_000;

export interface CentralView {
  timetable: Timetable;
  events: readonly StudyEvent[];
  fetchedAt: number;
}

export type CentralLoad = { kind: "ok"; data: CentralView } | { kind: "unavailable" };

export interface CentralSource {
  load(): Promise<CentralLoad>;
}

const FILES = ["veranstaltungen.json", "termine.json", "quellen.json"] as const;
type FileName = (typeof FILES)[number];

/**
 * The files the public tools read, as parsed JSON; null when the timetable or the dates don't pass their reader. The dates are
 * Wirtschaftswissenschaft's and the whole university's, as the tools' texts say, by the groups of `quellen.json`; without that
 * file by the groups the app knows (`isCentralDepartmentDate`).
 */
function readFiles(json: Partial<Record<FileName, unknown>>, fetchedAt: number): CentralView | null {
  const isTeachingDay = teachingDays(publishedCalendar());
  const timetable = readCentralFile("veranstaltungen.json", json["veranstaltungen.json"], isTeachingDay);
  const events = readCentralFile("termine.json", json["termine.json"], isTeachingDay);
  if (!timetable.ok || !events.ok) return null;
  const groups = readCentralFile("quellen.json", json["quellen.json"], isTeachingDay);
  const departments = groups.ok ? groupDepartmentsOf(groups.data) : undefined;
  return {
    timetable: timetable.data,
    events: events.data.filter((event) => isCentralDepartmentDate(event, departments)),
    fetchedAt,
  };
}

/** Fixed files (the demo's in dev mode and tests), read once. */
export function centralFromFiles(
  files: { "veranstaltungen.json": unknown; "termine.json": unknown; "quellen.json"?: unknown },
  clock: Clock,
): CentralSource {
  let view: CentralView | null | undefined;
  return {
    async load() {
      if (view === undefined) view = readFiles(files, clock.now());
      return view ? { kind: "ok", data: view } : { kind: "unavailable" };
    },
  };
}

/** GitHub Pages through `fetchCentralData`, kept `CENTRAL_MAX_AGE_MS`. */
export function centralFromFetch(
  deps: CentralFetchDeps,
  maxAgeMs = CENTRAL_MAX_AGE_MS,
  runningMs = CENTRAL_RUNNING_MS,
): CentralSource {
  let kept: CentralView | null = null;
  let checked = -Infinity;
  const json: Partial<Record<FileName, unknown>> = {};
  const applied: AppliedChecksums = {};
  let running: { startedAt: number; load: Promise<CentralLoad> } | null = null;

  async function refresh(): Promise<CentralLoad> {
    const now = deps.clock.now();
    const result = await fetchCentralData(deps, applied);
    // A failed fetch is tried again after a minute, the last data served meanwhile.
    checked = now - maxAgeMs + RETRY_MS;
    if (result.kind === "ok") {
      const read: Partial<AppliedChecksums> = {};
      for (const [name, outcome] of Object.entries(result.files)) {
        if (outcome.status !== "updated") continue;
        const file = FILES.find((one) => one === name);
        if (file) {
          json[file] = outcome.json;
          read[file] = outcome.sha256;
        } else applied[name as keyof AppliedChecksums] = outcome.sha256;
      }
      const view = readFiles(json, now);
      // A file counts as applied only once it read, so a rejected one is fetched again.
      if (view) {
        kept = view;
        checked = now;
        Object.assign(applied, read);
      }
    }
    return kept ? { kind: "ok", data: kept } : { kind: "unavailable" };
  }

  return {
    load() {
      const now = deps.clock.now();
      if (now - checked < maxAgeMs) return Promise.resolve(kept ? { kind: "ok", data: kept } : { kind: "unavailable" });
      if (running && now - running.startedAt < runningMs) return running.load;
      const entry = {
        startedAt: now,
        load: refresh().finally(() => {
          if (running === entry) running = null;
        }),
      };
      running = entry;
      return entry.load;
    },
  };
}
