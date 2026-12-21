/**
 * The weekly sweep (design §3, S2/S3): R2 objects no row owns, left by a Worker that died between R2 and D1. A pass lists the
 * whole bucket, a few list calls a run (each counts in R2's Class A budget), and keeps its cursor in the totals row between runs;
 * a new pass starts at most every 7 days. An object is deleted only when no file row holds its version, which a live claim always
 * does, and R2 took it more than an hour ago, so a body whose confirm is still on its way survives. It also takes a version a
 * confirm replaced whose deletion didn't run, and an object of a space deleted while an upload was on its way.
 */
import { DAYS, TIMES } from "./limits";
import type { RelayDeps } from "./deps";
import { rowsOf } from "./storage";

const DAY_MS = 86_400_000;
/** R2 lists at most 1,000 keys a call. */
export const SWEEP_PAGE = 1_000;

export interface SweepReport {
  pages: number;
  deleted: number;
  /** The pass ended in this run. */
  finished: boolean;
}

/**
 * One D1 read for a page: the keys among `keys` (`<space>/<path>/<version>`) whose version a file row holds, confirmed or claimed.
 * A key of another shape, or a version no row holds (one a confirm replaced, a claim a takeover dropped), is no one's.
 */
async function owned(deps: RelayDeps, keys: readonly string[]): Promise<Set<string>> {
  const parts = keys.flatMap((key) => {
    const [space, path, version, ...rest] = key.split("/");
    return space && path && version && rest.length === 0 && /^\d{1,15}$/.test(version)
      ? [{ key, space, path, version: Number(version) }]
      : [];
  });
  if (parts.length === 0) return new Set();
  const rows = await rowsOf<{ key: string }>(
    deps.db
      .prepare(
        `SELECT json_extract(j.value, '$.key') AS key FROM json_each(?1) j WHERE EXISTS (SELECT 1 FROM relay_file f
           WHERE f.space = json_extract(j.value, '$.space') AND f.path = json_extract(j.value, '$.path')
             AND (f.version = json_extract(j.value, '$.version') OR f.pending_seq = json_extract(j.value, '$.version')))`,
      )
      .bind(JSON.stringify(parts)),
  );
  return new Set(rows.map((row) => row.key));
}

export async function runSweep(deps: RelayDeps, maxPages: number, pageSize = SWEEP_PAGE): Promise<SweepReport> {
  const [state] = await rowsOf<{ sweep_cursor: string | null; sweep_started: number | null }>(
    deps.db.prepare("SELECT sweep_cursor, sweep_started FROM relay_totals WHERE id = 1"),
  );
  const now = deps.clock.now();
  let cursor = state?.sweep_cursor ?? null;
  let started = state?.sweep_started ?? null;
  if (cursor === null) {
    if (started !== null && now - started < DAYS.sweep * DAY_MS) return { pages: 0, deleted: 0, finished: false };
    started = now;
  }
  const report: SweepReport = { pages: 0, deleted: 0, finished: false };
  while (report.pages < maxPages) {
    const page = await deps.bucket.list({ cursor, limit: pageSize });
    report.pages++;
    const old = page.objects.filter((object) => now - object.uploaded > TIMES.sweepGraceMs).map((object) => object.key);
    const keep = await owned(deps, old);
    const orphans = old.filter((key) => !keep.has(key));
    if (orphans.length > 0) await deps.bucket.delete(orphans);
    report.deleted += orphans.length;
    cursor = page.cursor;
    if (cursor === null) {
      report.finished = true;
      break;
    }
  }
  await deps.db
    .prepare("UPDATE relay_totals SET sweep_cursor = ?1, sweep_started = ?2 WHERE id = 1")
    .bind(cursor, started)
    .run();
  return report;
}
