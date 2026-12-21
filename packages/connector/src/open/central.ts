/**
 * The central data (`ecoba-daten` v1) for the public tools: the timetable of every series and the central dates, read with the
 * app's own fetcher and readers. Kept 15 minutes per isolate; a file that didn't change since is not fetched again (its checksum
 * is passed as applied). When a fetch fails, the last data read is served with its time; only without any is it unavailable.
 * The Worker passes a GET that reaches only the central data's host; dev mode and tests pass the demo's files instead.
 * Calls while a fetch runs share it, but only for `runningMs`: workerd cancels a request's work when its client goes, so a shared
 * fetch can stay unsettled for good, and past that time it counts as cut off and the next call fetches again (as `mensa.ts`).
 */
import {
  fetchCentralData,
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
/** Past the manifest's and both files' time limits one after another (10 s each in the Worker, `outbound.ts`). */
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

/** The two files the public tools read, as parsed JSON; null when one doesn't pass its reader. */
function readFiles(veranstaltungen: unknown, termine: unknown, fetchedAt: number): CentralView | null {
  const isTeachingDay = teachingDays(publishedCalendar());
  const timetable = readCentralFile("veranstaltungen.json", veranstaltungen, isTeachingDay);
  const events = readCentralFile("termine.json", termine, isTeachingDay);
  return timetable.ok && events.ok ? { timetable: timetable.data, events: events.data, fetchedAt } : null;
}

/** Fixed files (the demo's in dev mode and tests), read once. */
export function centralFromFiles(
  files: { "veranstaltungen.json": unknown; "termine.json": unknown },
  clock: Clock,
): CentralSource {
  let view: CentralView | null | undefined;
  return {
    async load() {
      if (view === undefined) view = readFiles(files["veranstaltungen.json"], files["termine.json"], clock.now());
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
  const json: Partial<Record<"veranstaltungen.json" | "termine.json", unknown>> = {};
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
        if (name === "veranstaltungen.json" || name === "termine.json") {
          json[name] = outcome.json;
          read[name] = outcome.sha256;
        } else applied[name as keyof AppliedChecksums] = outcome.sha256;
      }
      const view = readFiles(json["veranstaltungen.json"], json["termine.json"], now);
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
