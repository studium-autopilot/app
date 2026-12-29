/**
 * A synced row and the total order of its versions (`compareRows`), apart from the merges built on it (`rows.ts`, `fields.ts`,
 * `records.ts`).
 */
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
 * applied it. One device never stamps two writes with one time, so the last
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
