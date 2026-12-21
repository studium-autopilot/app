/**
 * The student's rows as devices exchange them (docs/sync.md): every row with the stamp of its last write, a deletion as a
 * tombstone row. Devices merge row by row: the value that counts from later wins, then the higher stamp, the device id breaking a
 * tie, so every device that has seen the same rows holds the same ones, whatever the order and however often it merged them. A
 * row in the field form (the profile, `fields.ts`) merges field by field instead.
 */
import { mergeFieldRows, mergesByField } from "./fields";

export interface SyncRow {
  kind: string;
  key: string;
  /** The value as JSON text, kept verbatim: kinds and fields of a newer app pass through an older one unchanged. */
  value: string;
  /** The writer's hybrid logical clock (`time/hybridClock.ts`) at the last write. */
  t: number;
  /** The device that wrote it. */
  device: string;
  deleted: boolean;
  /**
   * Who wrote the value, as the app names it (`assistant`: an AI assistant's Lernplan change); absent: the student. Kept verbatim,
   * so a writer only a newer app knows passes through an older one.
   */
  origin?: string;
  /**
   * When the value counts from; absent: `t`. The student's write counts from its stamp, an assistant's change from when it was
   * sent, and the app's housekeeping keeps the value's own (it moves a value without changing it).
   */
  effectiveAt?: number;
}

/** When a row's value counts from. */
export const effectiveAt = (row: SyncRow): number => row.effectiveAt ?? row.t;

/** Who wrote a row's value; `student` when the row doesn't say. */
export const originOf = (row: SyncRow): string => row.origin ?? "student";

/** The row in the one form every device writes and reads: `origin` and `effectiveAt` only where they aren't the defaults. */
export function canonicalRow(row: SyncRow): SyncRow {
  const { origin, effectiveAt: from, ...rest } = row;
  return {
    ...rest,
    ...(origin !== undefined && origin !== "student" ? { origin } : {}),
    ...(from !== undefined && from !== row.t ? { effectiveAt: from } : {}),
  };
}

/** One key per row across kinds. */
export const rowId = (row: Pick<SyncRow, "kind" | "key">): string => `${row.kind}\u0000${row.key}`;

/**
 * A total order of two versions of one row, positive when `a` wins: the value that counts from later (`effectiveAt`), then the
 * higher stamp. For the student's writes, deletions included, both are the stamp; an assistant's Lernplan change counts from when
 * it was sent, so it gives way to the student's edit made after that wherever the two meet, as it does on the device that
 * applied it (docs/learning.md › Changes from an AI assistant). One device never stamps two writes with one time, so the last
 * steps only order versions of a damaged or edited file, and they do it the same way on every device.
 */
export function compareRows(a: SyncRow, b: SyncRow): number {
  if (effectiveAt(a) !== effectiveAt(b)) return effectiveAt(a) - effectiveAt(b);
  if (a.t !== b.t) return a.t - b.t;
  if (a.device !== b.device) return a.device < b.device ? -1 : 1;
  if (a.deleted !== b.deleted) return a.deleted ? 1 : -1;
  if (a.value !== b.value) return a.value < b.value ? -1 : 1;
  return originOf(a) < originOf(b) ? -1 : originOf(a) > originOf(b) ? 1 : 0;
}

/** Two versions of one row as one: field by field where that matters (`mergesByField`), else the winner. */
const mergeVersions = (a: SyncRow, b: SyncRow): SyncRow => {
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
