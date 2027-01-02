/**
 * The janitor (design §3), run by the Worker's crons within a budget it is given: D1 statements (an invocation's queries are
 * limited, 1,000 on the free plan) and rows written (the relay's day budget, which the connector must never pay for). It stops
 * before a step that could pass either and goes on at its next run.
 * - Joins whose 10 minutes passed: their wrapped key, lookup and deadline are cleared, at most 100 a run (one statement).
 * - Claims abandoned for 10 minutes, found by the partial index of pending rows (never a scan of every file), each released as
 *   a failed upload is: a first claim's row and object go, an existing file keeps its row and the larger booking.
 * - Devices unseen for 90 days are removed (the last one takes its space), and spaces that had one device for 7 days are deleted
 *   (reason `expired`: the device keeps everything and offers "Neu einrichten"), as are spaces of class `open` alone for 24 hours
 *   or 14 days without a PUT (`OPEN`), found by the same select: a pool anyone can draw from gives its places back soon.
 * Every run does all four within one budget: it removes at most seven spaces that were alone, 175 in a day's 25 runs, and fewer
 * when claims, unseen devices or spaces with many files take their part of it. A full day of creations (50 attested, 100 `open`),
 * all left alone with a day's uploads each, goes within a day (the Worker's `relayCleanup.test.ts`); the privacy policy's "in der
 * Regel" two days rest on that (docs/relay.md › Retention).
 */
import { addDays } from "@studium-autopilot/core";
import { today, type RelayDeps } from "./deps";
import { DAYS, OPEN, TIMES } from "./limits";
import { clearExpiredJoins, removeDevice } from "./members";
import { metered, type Usage } from "./meter";
import { removeSpace } from "./space";
import { releaseClaim } from "./settle";
import { rowsOf } from "./storage";

export interface Budget {
  statements: number;
  rowsWritten: number;
}

export interface JanitorReport {
  /** Expired joins cleared. */
  joins: number;
  released: number;
  devices: number;
  lone: number;
  /** Of those, spaces of class `open` deleted by their own rule (24 hours alone, 14 days without a PUT). */
  open: number;
  /** True when it stopped at its budget with work left. */
  stopped: boolean;
  usage: Usage;
}

/**
 * The most one step takes, with each statement's rows: a release (4) or a device's removal with its space's (7), and the select
 * after them. A lone space's deletion (its paths, then a batch of four) comes last and books only its own 5.
 */
const STEP = { statements: 8, rowsWritten: 12 };
const LONE_STATEMENTS = 5;
/**
 * Expired joins a run clears at most. A space has one open join, and 100 spaces opening a code within one hour is far beyond the
 * relay's scale; past it, the rest waits an hour. They go before the run's rows-written budget, and the relay clears them also
 * at the brake's step 3 (`relay.ts`): the privacy policy keeps a code's wrapped key up to about an hour after its 10 minutes, also on a day whose
 * rows ran out. Each writes its space row (1, pinned in relayRows.test.ts; 2 if
 * D1 counts the partial index's entry going out), so a run writes at most 200 rows for them, at the relay's scale a few.
 */
export const JOINS = { perRun: 100 };
/** Rows a deletion writes per file it removes, beyond `STEP`. */
const PER_FILE = 1;
/**
 * The fewest statements a step takes: a device's removal that leaves its space standing (one batch of 2). A select fetches one row
 * more than the budget left could take at that cost, so a row it fetched is either taken or stops the run: `stopped` is true
 * exactly when work is left.
 */
const CHEAPEST = 2;

/** Ends the live line of what was removed, as a removal by the student does; one that fails holds nothing up. */
async function hangUp(deps: RelayDeps, space: string, slot: string | null): Promise<void> {
  try {
    await deps.live?.removed(space, slot);
  } catch {
    deps.log({ relay: "live_failed" });
  }
}

export async function runJanitor(deps: RelayDeps, budget: Budget): Promise<JanitorReport> {
  const { db, usage } = metered(deps.db);
  const own: RelayDeps = { ...deps, db };
  const report: JanitorReport = { joins: 0, released: 0, devices: 0, lone: 0, open: 0, stopped: false, usage };
  const fits = (files = 0, statements = STEP.statements) =>
    usage.statements + statements <= budget.statements &&
    usage.rowsWritten + STEP.rowsWritten + files * PER_FILE <= budget.rowsWritten;
  const room = () => Math.max(0, Math.floor((budget.statements - usage.statements) / CHEAPEST));

  if (usage.statements < budget.statements) report.joins = await clearExpiredJoins(own, JOINS.perRun);

  // A step that doesn't fit is passed over, not waited for: a cheaper one behind it still runs, and `stopped` says work is left.
  const abandoned = await rowsOf<{ space: string; path: string; pending_seq: number }>(
    db
      .prepare(
        "SELECT space, path, pending_seq FROM relay_file WHERE pending_seq IS NOT NULL AND pending_until < ?1 LIMIT ?2",
      )
      .bind(deps.clock.now() - (TIMES.claimAbandonedMs - TIMES.claimMs), room() + 1),
  );
  for (const claim of abandoned) {
    if (!fits()) {
      report.stopped = true;
      continue;
    }
    await releaseClaim(own, claim.space, claim.path, claim.pending_seq);
    report.released++;
  }

  const day = today(deps);
  // Only a removal that takes its space deletes files: the last device's.
  const unseen = await rowsOf<{ space: string; slot: string; files: number }>(
    db
      .prepare(
        `SELECT d.space, d.slot, CASE WHEN s.devices <= 1 THEN s.files ELSE 0 END AS files FROM relay_device d JOIN relay_space s ON s.id = d.space
         WHERE d.seen_day < ?1 LIMIT ?2`,
      )
      .bind(addDays(day, -DAYS.unseen), room() + 1),
  );
  for (const device of unseen) {
    if (!fits(device.files)) {
      report.stopped = true;
      continue;
    }
    if (!(await removeDevice(own, device.space, device.slot))) continue;
    report.devices++;
    await hangUp(deps, device.space, device.slot);
  }
  const values = [addDays(day, -DAYS.lone), deps.clock.now() - OPEN.loneMs, addDays(day, -OPEN.idleDays)];
  // The same condition guards the deletion: a space a device joined or attested since the select stays. One without a device is
  // what a last device's removal left when the space's own deletion failed after it, or left here on purpose (`emptySpace`).
  const due =
    "devices = 0 OR devices < 2 AND lone_day < ?2 OR class = 'open' AND (devices < 2 AND lone_at < ?3 OR coalesce(put_day, created_day) < ?4)";
  const lone = await rowsOf<{ id: string; files: number; open: number }>(
    db
      .prepare(
        `SELECT id, files, devices > 0 AND NOT (devices < 2 AND lone_day < ?2) AS open FROM relay_space WHERE ${due} LIMIT ?1`,
      )
      .bind(room() + 1, ...values),
  );
  for (const space of lone) {
    if (!fits(space.files, LONE_STATEMENTS)) {
      report.stopped = true;
      continue;
    }
    if (!(await removeSpace(own, space.id, { sql: due, values }))) continue;
    report.lone++;
    await hangUp(deps, space.id, null);
    if (space.open) report.open++;
  }
  return report;
}
