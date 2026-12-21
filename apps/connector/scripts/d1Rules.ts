/**
 * How step 7's `d1-measure.mjs` judges D1's own numbers (docs/connector.md › Deploying › D1 measurements). Its write counts (`wrangler d1
 * insights`) beside Miniflare's for the e2e's requests are advisory and never stop a deploy (decision D226): on both deploys of
 * 22.11.2026 insights left statements out and counted others more often than the Worker ran them (8 link inserts where the e2e
 * made one), so a difference proves no write count. What does stop a deploy is the size (`size_after` there, and as `wrangler d1
 * info` reports it) and the space given back, read from D1's own answers. Node strips the types when the script imports this file.
 */

/** D1's pages: the live database was 69,632 bytes on 22.11.2026, 17 of them. */
const PAGE = 4096;

/**
 * How far a query's `size_after` and `wrangler d1 info`'s `database_size` may lie apart: four pages or 1 % of the larger,
 * whichever is more. They are read a few seconds apart, so a write between the two (the janitor's) may add a page; on 22.11.2026
 * they matched to the byte.
 */
export const sizeTolerance = (larger: number) => Math.max(4 * PAGE, Math.ceil(larger / 100));

/** `size_after` beside d1 info's size: within the tolerance, beyond it (the Worker's 400 MB check reads another number), or no size. */
export type SizeComparison = { kind: "within" | "beyond"; apart: number; allowed: number } | { kind: "no_size" };

export function compareSizes(sizeAfter: number, info: unknown): SizeComparison {
  if (typeof info !== "number" || !Number.isFinite(info) || info < 0) return { kind: "no_size" };
  const apart = Math.abs(sizeAfter - info);
  const allowed = sizeTolerance(Math.max(sizeAfter, info));
  return { kind: apart <= allowed ? "within" : "beyond", apart, allowed };
}

/** The comparison at the reclaim probe's filled state, or `lagging`: d1 info still reports about the size from before the insert. */
export type FilledComparison = SizeComparison | { kind: "lagging" };

/**
 * The sizes once more with the reclaim probe's rows in (about 1.1 MB more, where four pages are 1.5 %), before they are deleted.
 * At the live database's 69,632 bytes the four pages are 23.5 %, so a size_after a fifth off passes the first comparison; this
 * one catches it. Two beyond the tolerance while d1 info hasn't moved from its size before the insert (`before.info`; four
 * pages, a janitor's write between the reads), although size_after grew by more than that, is a d1 info that hasn't caught up
 * yet: `lagging`, asked again, never a pass. Its own growth tells that at any size; the tolerance can't from about 100 MB on,
 * where the probe's growth lies within the 1 %, and a stale answer's missing megabyte would tip a size_after ½ % high over it.
 */
export function compareFilled(
  before: { sizeAfter: number; info: number },
  sizeAfter: number,
  info: unknown,
): FilledComparison {
  const check = compareSizes(sizeAfter, info);
  const unmoved = typeof info === "number" && Math.abs(info - before.info) <= 4 * PAGE;
  return check.kind === "beyond" && unmoved && sizeAfter - before.sizeAfter > 4 * PAGE ? { kind: "lagging" } : check;
}

/** Rows a statement wrote in its runs, as Miniflare counted them for the e2e's requests (`e2e/writes.e2e.ts`). */
export interface Counted {
  runs: number;
  written: number;
}

/** One statement as `wrangler d1 insights --json` lists it. */
export interface Insight {
  query: string;
  totalRowsWritten: number;
  numberOfTimesRun: number;
}

export interface WriteRow {
  sql: string;
  miniflare_per_run: number;
  /** Null when insights doesn't list the statement. */
  d1_per_run: number | null;
  d1_runs: number;
}

const isInsight = (row: unknown): row is Insight => {
  const { query, totalRowsWritten, numberOfTimesRun } = (row ?? {}) as Record<string, unknown>;
  return typeof query === "string" && Number.isFinite(totalRowsWritten) && Number.isFinite(numberOfTimesRun);
};

/**
 * `wrangler d1 insights --json`'s answer as its rows, or what about its shape the comparison doesn't know: wrangler 4.157 always
 * answers a list of such rows, but another version or another analytics answer may not, and the comparison is advice only.
 */
export function readInsights(answer: unknown): { ok: true; rows: Insight[] } | { ok: false; problem: string } {
  if (!Array.isArray(answer))
    return { ok: false, problem: `not a list but ${answer === null ? "null" : typeof answer}` };
  const odd = answer.findIndex((row) => !isInsight(row));
  if (odd >= 0)
    return { ok: false, problem: `row ${odd + 1} of ${answer.length} has no query as text or no counts as numbers` };
  return { ok: true, rows: answer as Insight[] };
}

/** A statement with its whitespace folded: insights lists it so. */
export const fold = (sql: string) => sql.replace(/\s+/g, " ").trim();

/** The statements that write rows in the e2e: the ones insights is asked about. */
export const writing = (reference: Record<string, Counted>) =>
  Object.entries(reference).filter(([, count]) => count.written > 0);

/** Whether insights lists every statement that writes, so that waiting longer for its lag brings nothing more. */
export const allListed = (reference: Record<string, Counted>, insights: readonly Insight[]) => {
  const listed = new Set(insights.map((row) => fold(row.query)));
  return writing(reference).every(([sql]) => listed.has(fold(sql)));
};

/** Each statement that writes, Miniflare's rows per run beside D1's, and a line for each that differs or that insights lacks. */
export function compareWrites(
  reference: Record<string, Counted>,
  insights: readonly Insight[],
): { rows: WriteRow[]; advisory: string[] } {
  const seen = new Map(insights.map((row) => [fold(row.query), row]));
  const advisory: string[] = [];
  const rows = writing(reference).map(([sql, count]) => {
    const live = seen.get(fold(sql));
    const miniflare = count.written / count.runs;
    const d1 = live && live.numberOfTimesRun > 0 ? live.totalRowsWritten / live.numberOfTimesRun : null;
    if (d1 === null) advisory.push(`not in insights: ${sql.slice(0, 60)}…`);
    else if (d1 !== miniflare)
      advisory.push(
        `writes differ: ${sql.slice(0, 60)}… Miniflare ${miniflare}, D1 ${round(d1)} (${live?.totalRowsWritten} rows in ${live?.numberOfTimesRun} runs)`,
      );
    return { sql, miniflare_per_run: miniflare, d1_per_run: d1, d1_runs: live?.numberOfTimesRun ?? 0 };
  });
  return { rows, advisory };
}

const round = (value: number) => Math.round(value * 1000) / 1000;
