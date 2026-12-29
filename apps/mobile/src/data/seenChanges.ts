/**
 * The timetable's changes the student has seen, on any of their devices: one synced row (`setting`, `seenChanges`) with a field per
 * change, `true` while it counts as seen, merged field by field (core `fields.ts`), so what two devices without a connection saw
 * stays seen on both. A key starts with its day (`services/changes.ts`); days that passed go at the next write.
 */
import { FIELD_STAMPS, writeFields, type IsoDate, type SyncRow } from "@studium-autopilot/core";
import { parseJson, type Db } from "./db";
import type { Stamp } from "./stamp";
import type { SyncedTx } from "./syncedTx";
import { isRecord, putSyncedRows, syncRow } from "./userRows";

const [KIND, KEY] = ["setting", "seenChanges"] as const;

export const seenChangesOf = (value: unknown): ReadonlySet<string> =>
  new Set(isRecord(value) ? Object.keys(value).filter((key) => value[key] === true) : []);

/** Without the days before `today`: nobody asks for them, so one a merge brings back from another device does nothing. */
function fromToday(row: SyncRow, today: IsoDate): SyncRow {
  const value = parseJson<unknown>(row.value, null);
  if (!isRecord(value)) return row;
  const recent = (one: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(one).filter(([key]) => key === FIELD_STAMPS || key.slice(0, 10) >= today));
  const stamps = value[FIELD_STAMPS];
  return {
    ...row,
    value: JSON.stringify({ ...recent(value), ...(isRecord(stamps) ? { [FIELD_STAMPS]: recent(stamps) } : {}) }),
  };
}

const heldRow = (db: Db) => syncRow(db, KIND, KEY);

/** Marks `keys` as seen, or no longer; resolves what is seen then. */
export async function putSeenChanges(
  tx: SyncedTx,
  keys: readonly string[],
  seen: boolean,
  today: IsoDate,
  at: Stamp,
): Promise<ReadonlySet<string>> {
  const held = await heldRow(tx);
  const fields = Object.fromEntries(keys.map((key) => [key, seen ? true : undefined]));
  const stamp = { t: at.at, device: at.by };
  const row = writeFields(held && fromToday(held, today), KIND, KEY, fields, stamp, true);
  await putSyncedRows(tx, [row]);
  return seenChangesOf(parseJson<unknown>(row.value, null));
}
