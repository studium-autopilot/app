/**
 * The isolate's counts of the relay's day (design §3a, layer 1), and the brake as this isolate knows it. Requests, unauthenticated
 * requests, D1 rows read and written (D1's own `meta`) and R2 reads and lists are counted in memory and added to the day row
 * (`relay_day`) every 200 requests or 5 minutes, checked as a request arrives; the flush reads the new totals back, so the isolate
 * judges the relay's count, not only its own; a batch on its way to D1 counts for its day until D1 answers, so a slow flush never
 * leaves it out of the totals the isolate judges meanwhile. An answer counts only for the day it was sent for (one that comes
 * after midnight is yesterday's row) and never takes the totals back (an older row answered after a newer one). Bytes, PUTs and
 * creations are exact on their rows and come with the brake row, which
 * the isolate reads at most once a minute and never while the brake turns the relay off. An evicted isolate loses at most one
 * batch: the day row is below the truth by at most 199 requests or 5 minutes of counts per isolate evicted. It is above it only
 * when D1 committed a flush but answered with an error, or when a flush sent before midnight fails after it (the new day's row
 * then holds that batch): the batch is kept and sent again, so the relay brakes early, never late.
 */
import { brakeStep, type BudgetCounts, type BudgetName, type OpenCounts, type Step } from "./budgets";
import { nextUtcMidnight, utcDay, type RelayDeps } from "./deps";
import { metered, type Usage } from "./meter";
import { rowsOf } from "./storage";

export const FLUSH_EVERY = { requests: 200, ms: 5 * 60_000 } as const;
export const BRAKE_READ_MS = 60_000;

/** What an isolate counts between flushes, all added to the day row. */
export interface Batch {
  requests: number;
  unauthenticated: number;
  rowsRead: number;
  rowsWritten: number;
  r2Reads: number;
  r2Lists: number;
  /** Of those, what requests for `open` spaces used (`OPEN_SHARE`). */
  openRequests: number;
  openRowsRead: number;
  openRowsWritten: number;
  openR2Reads: number;
}

/** The day as D1 last told this isolate: the day row, the PUTs and bytes of the totals row. */
export interface DayTotals extends Batch {
  creations: number;
  puts: number;
  /** Of those, `open` spaces'. */
  openPuts: number;
  bytes: number;
}

export interface BrakeRow {
  step: Step;
  until: number;
  reasons: string;
}

export interface Ledger {
  /** The step in force and the day's counts with this isolate's; reads the brake row first when a minute has passed. */
  current(): Promise<{ step: Step; until: number; totals: DayTotals }>;
  add(counts: Partial<Batch>): void;
  /** D1 work outside a request (a flush, a read), counted. */
  readonly db: RelayDeps["db"];
  /** After a request: flushes when due and raises the brake when the counts call for it. Never rejects. */
  settle(): Promise<void>;
  /** Adds the batch to the day row now; null when D1 refused (the batch is kept). */
  flush(): Promise<DayTotals | null>;
  /** Sets the brake to `step` until `until` unless it already holds that or more; true when this raised it. */
  raise(step: Step, reasons: string, until: number): Promise<boolean>;
}

const zero = (): Batch => ({
  requests: 0,
  unauthenticated: 0,
  rowsRead: 0,
  rowsWritten: 0,
  r2Reads: 0,
  r2Lists: 0,
  openRequests: 0,
  openRowsRead: 0,
  openRowsWritten: 0,
  openR2Reads: 0,
});
const KEYS = Object.keys(zero()) as (keyof Batch)[];

/** The day row's columns, each `KEYS` one's in its order. */
const COLUMNS = KEYS.map((key) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`));
const FLUSH = `INSERT INTO relay_day (day, ${COLUMNS.join(", ")}) VALUES (?1, ${COLUMNS.map((_, at) => `?${at + 2}`).join(", ")})
  ON CONFLICT (day) DO UPDATE SET ${COLUMNS.map((column) => `${column} = ${column} + excluded.${column}`).join(", ")}
  RETURNING ${COLUMNS.join(", ")}, creations`;
const READ = `SELECT b.step, b.until, b.reasons, t.bytes, CASE WHEN t.put_day = ?1 THEN t.puts ELSE 0 END AS puts,
    CASE WHEN t.put_day = ?1 THEN t.open_puts ELSE 0 END AS open_puts,
    ${COLUMNS.map((column) => `d.${column}`).join(", ")}, d.creations
  FROM relay_totals t JOIN relay_brake b ON b.id = 1 LEFT JOIN relay_day d ON d.day = ?1 WHERE t.id = 1`;
const RAISE =
  "UPDATE relay_brake SET step = ?2, until = ?3, reasons = ?4 WHERE id = 1 AND (until <= ?1 OR step < ?2) RETURNING step";

/** The day row by its columns; null where the day has no row yet. */
type DayRow = Record<string, unknown> & { creations: number | null };

function batchOf(row: DayRow): Batch & { creations: number } {
  const counts = zero();
  KEYS.forEach((key, at) => (counts[key] = Number(row[COLUMNS[at] as string] ?? 0)));
  return { ...counts, creations: row.creations ?? 0 };
}

/** The relay's counts against its budgets: Class A is the day's PUTs and lists, Class B its reads. */
export const budgetCounts = (totals: DayTotals): BudgetCounts => ({
  requests: totals.requests,
  rowsWritten: totals.rowsWritten,
  rowsRead: totals.rowsRead,
  classA: totals.puts + totals.r2Lists,
  classB: totals.r2Reads,
  bytes: totals.bytes,
  creations: totals.creations,
});

/** What the `open` spaces used of the day, against their share. */
export const openCounts = (totals: DayTotals): OpenCounts => ({
  requests: totals.openRequests,
  rowsRead: totals.openRowsRead,
  rowsWritten: totals.openRowsWritten,
  classA: totals.openPuts,
  classB: totals.openR2Reads,
});

/** The names a step's reasons are stored and mailed under. */
export const reasonNames = (reasons: readonly BudgetName[]): string => reasons.join(",");

export function createLedger(deps: RelayDeps): Ledger {
  const meter = metered(deps.db);
  let day = utcDay(deps);
  let batch = zero();
  let known: DayTotals = { ...zero(), creations: 0, puts: 0, openPuts: 0, bytes: 0 };
  let brake: BrakeRow = { step: 0, until: 0, reasons: "" };
  let readAt = Number.NEGATIVE_INFINITY;
  /** How often this isolate raised the brake: a brake read that a raise overtook keeps the raise. */
  let raises = 0;
  let flushedAt = deps.clock.now();
  let flushing: Promise<DayTotals | null> | null = null;
  /**
   * What flushes sent and D1 hasn't answered yet, by the day they count for: still counted that day, or the isolate would
   * undercount by a batch meanwhile; a batch of a day that has ended counts for none.
   */
  const sent = new Map<string, Batch>();
  // What the isolate's own D1 work used, taken into the batch before each use of it.
  let taken: Usage = { ...meter.usage };
  const takeOwnUsage = () => {
    batch.rowsRead += meter.usage.rowsRead - taken.rowsRead;
    batch.rowsWritten += meter.usage.rowsWritten - taken.rowsWritten;
    taken = { ...meter.usage };
  };

  const totals = (): DayTotals => {
    takeOwnUsage();
    const sum = { ...known };
    const flying = sent.get(day);
    for (const key of KEYS) sum[key] += batch[key] + (flying?.[key] ?? 0);
    return sum;
  };
  /**
   * The day row as D1 answered it, taken into `known` only when it is today's (an answer that comes after midnight is the day
   * before's) and never back: the row only grows within a day, so an answer smaller than one already taken was read before it
   * (two flushes answered out of order, a brake read beside a flush).
   */
  const takeDay = (on: string, row: DayRow) => {
    if (on !== day) return;
    const fresh = batchOf(row);
    for (const key of [...KEYS, "creations"] as const) known[key] = Math.max(known[key], fresh[key]);
  };
  const inForce = (now: number): Step => (brake.until > now ? brake.step : 0);

  /** A new UTC day: the batch of the last one goes to that day's row (awaited, so the request's end can't cut it), and the new
   * day starts at what D1 says. */
  const rollOver = async () => {
    const today = utcDay(deps);
    if (today === day) return;
    takeOwnUsage();
    const last = { day, batch };
    day = today;
    batch = zero();
    known = { ...zero(), creations: 0, puts: 0, openPuts: 0, bytes: known.bytes };
    readAt = Number.NEGATIVE_INFINITY;
    await write(last.day, last.batch).catch(() => deps.log({ relay_flush: "failed" }));
  };

  async function write(on: string, counts: Batch): Promise<DayRow | null> {
    const [row] = await rowsOf<DayRow>(meter.db.prepare(FLUSH).bind(on, ...KEYS.map((key) => counts[key])));
    return row ?? null;
  }

  async function read(): Promise<void> {
    readAt = deps.clock.now();
    const on = day;
    const raisesBefore = raises;
    try {
      const [row] = await rowsOf<
        DayRow & { step: number; until: number; reasons: string; bytes: number; puts: number; open_puts: number }
      >(meter.db.prepare(READ).bind(on));
      if (!row) return;
      const stored: BrakeRow = {
        step: Math.min(3, Math.max(0, row.step)) as Step,
        until: row.until,
        reasons: row.reasons,
      };
      // A read this isolate raised the brake during may answer the row from before the raise: it never takes the raise back.
      const now = deps.clock.now();
      const storedStep = stored.until > now ? stored.step : 0;
      if (
        raises === raisesBefore ||
        storedStep > inForce(now) ||
        (storedStep === inForce(now) && stored.until >= brake.until)
      )
        brake = stored;
      known.bytes = row.bytes;
      if (on === day) {
        known.puts = Math.max(known.puts, row.puts);
        known.openPuts = Math.max(known.openPuts, row.open_puts);
      }
      takeDay(on, row);
    } catch {
      deps.log({ relay_brake_read: "failed" });
    }
  }

  async function flush(): Promise<DayTotals | null> {
    await rollOver();
    takeOwnUsage();
    const sending = batch;
    const on = day;
    batch = zero();
    const flying = sent.get(on) ?? zero();
    sent.set(on, flying);
    for (const key of KEYS) flying[key] += sending[key];
    flushedAt = deps.clock.now();
    try {
      let row: DayRow | null;
      try {
        row = await write(on, sending);
        // Taken before the batch leaves `sent`: a promise's `finally` would leave it counted nowhere for a few microtasks.
        if (row !== null) takeDay(on, row);
      } finally {
        for (const key of KEYS) flying[key] -= sending[key];
        // Only this day's own record goes, never one a later flush of that day started after it was dropped.
        if (sent.get(on) === flying && KEYS.every((key) => flying[key] === 0)) sent.delete(on);
      }
      if (row === null) throw new Error("no row");
      return totals();
    } catch {
      // Unknown whether D1 committed it: sent again, so the count errs high, the safe direction.
      for (const key of KEYS) batch[key] += sending[key];
      deps.log({ relay_flush: "failed" });
      return null;
    }
  }

  async function raise(step: Step, reasons: string, until: number): Promise<boolean> {
    const now = deps.clock.now();
    if (inForce(now) >= step) return false;
    brake = { step, until, reasons };
    raises++;
    try {
      const raised = (await rowsOf(meter.db.prepare(RAISE).bind(now, step, until, reasons))).length === 1;
      if (raised)
        deps.alert?.(["", "relay_new_paused", "relay_writes_paused", "relay_off"][step] ?? "relay_off", { step });
      return raised;
    } catch {
      deps.log({ relay_brake_raise: "failed" });
      return false;
    }
  }

  return {
    db: meter.db,
    async current() {
      await rollOver();
      const now = deps.clock.now();
      // Off is held without asking D1 until it ends; otherwise the brake row is read at most once a minute.
      if (inForce(now) < 3 && now - readAt >= BRAKE_READ_MS) await read();
      const sum = totals();
      return {
        step: Math.max(inForce(now), brakeStep(budgetCounts(sum), openCounts(sum)).step) as Step,
        until: Math.max(brake.until, nextUtcMidnight(deps)),
        totals: sum,
      };
    },
    add(counts) {
      for (const key of KEYS) batch[key] += counts[key] ?? 0;
    },
    async settle() {
      try {
        const now = deps.clock.now();
        if (inForce(now) === 3) return;
        const sum = totals();
        const { step, reasons } = brakeStep(budgetCounts(sum), openCounts(sum));
        if (step > inForce(now)) await raise(step, reasonNames(reasons), nextUtcMidnight(deps));
        if (flushing === null && (batch.requests >= FLUSH_EVERY.requests || now - flushedAt >= FLUSH_EVERY.ms)) {
          flushing = flush();
          await flushing;
          flushing = null;
        }
      } catch {
        deps.log({ relay_settle: "failed" });
      }
    },
    flush,
    raise,
  };
}
