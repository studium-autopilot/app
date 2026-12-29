/**
 * The student's rows as devices exchange them: every row with the stamp of its last write, a deletion as a
 * tombstone row. Devices merge row by row: the value that counts from later wins, then the higher stamp, the device id breaking a
 * tie, so every device that has seen the same rows holds the same ones, whatever the order and however often it merged them. The
 * profile (`fields.ts`) and the kinds whose parts a student changes apart (`records.ts`) merge field by field instead.
 */
import { mergeFieldRows, mergesByField } from "./fields";
import { isRecordKind, mergeRecords } from "./records";
import { compareRows, effectiveAt, originOf, rowId, type SyncRow } from "./rowOrder";

export { canonicalRow, compareRows, effectiveAt, originOf, rowId, type SyncRow } from "./rowOrder";

/** Two versions of one row as one: field by field where that matters, else the winner. */
const mergeVersions = (a: SyncRow, b: SyncRow): SyncRow => {
  if (sameRow(a, b)) return a;
  if (isRecordKind(a.kind)) return mergeRecords(a, b);
  if (mergesByField(a, b)) return mergeFieldRows(a, b);
  return compareRows(a, b) >= 0 ? a : b;
};

const sameRow = (a: SyncRow, b: SyncRow): boolean =>
  a === b ||
  (a.value === b.value &&
    a.t === b.t &&
    a.device === b.device &&
    a.deleted === b.deleted &&
    originOf(a) === originOf(b) &&
    effectiveAt(a) === effectiveAt(b));

/** Every row of the sets, each as its merged version: commutative, associative and idempotent. */
export function mergeRows(...sets: readonly (readonly SyncRow[])[]): Map<string, SyncRow> {
  const merged = new Map<string, SyncRow>();
  for (const rows of sets) {
    for (const row of rows) {
      const id = rowId(row);
      const held = merged.get(id);
      merged.set(id, held ? mergeVersions(held, row) : row);
    }
  }
  return merged;
}

/** The incoming rows merged with what a device holds (`local`, by `rowId`) where that changes it: what it writes into its store. */
export function rowsToApply(local: ReadonlyMap<string, SyncRow>, incoming: readonly SyncRow[]): SyncRow[] {
  const winners: SyncRow[] = [];
  for (const [id, row] of mergeRows(incoming)) {
    const held = local.get(id);
    const merged = held ? mergeVersions(held, row) : row;
    if (!held || !sameRow(merged, held)) winners.push(merged);
  }
  return winners;
}

/** The latest stamp among the rows, 0 for none: what the device's clock takes in after a merge. */
export const latestStamp = (rows: Iterable<SyncRow>): number => {
  let latest = 0;
  for (const row of rows) latest = Math.max(latest, row.t);
  return latest;
};
