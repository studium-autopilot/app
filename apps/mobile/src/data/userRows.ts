/**
 * The student's own rows, all in one table: `user_row (kind, key, value, deleted, updated_at, updated_by, origin)`. Values are JSON,
 * a deletion is a tombstone, and every write carries a stamp (`stamp.ts`) and who made it (`RowOrigin`). That is the shape sync needs: one table to exchange,
 * merged row by row by the higher stamp, and rows written by a newer app (unknown kinds or fields) stay as they are.
 */
import {
  canonicalRow,
  compareRows,
  deleteRecord,
  editRecord,
  isRecordKind,
  type RecordWrite,
  type SyncRow,
} from "@studium-autopilot/core";
import { parseJson, type Db, type SqlParams } from "./db";
import type { Stamp } from "./stamp";
import type { SyncedTx } from "./syncedTx";

/**
 * Kinds that go to the student's other devices only through our relay, end to end encrypted, never through iCloud: a page may hold
 * health data (body weight, sleep), which Apple forbids there (App Review 5.1.3 ii).
 */
export const RELAY_KINDS = ["board", "boardEntry"] as const satisfies readonly RowKind[];

const RELAY_ONLY: ReadonlySet<string> = new Set(RELAY_KINDS);
export const isRelayOnly = (row: Pick<SyncRow, "kind">): boolean => RELAY_ONLY.has(row.kind);

export type RowKind =
  | "profile"
  | "module"
  | "keySkillCourse"
  | "eventState"
  | "ownEvent"
  | "hiddenSeries"
  | "followedGroup"
  | "hiddenTopic"
  | "groupChoice"
  | "todo"
  | "tick"
  | "setting"
  | "chapterList"
  | "deck"
  | "board"
  | "boardEntry"
  | "note";

/**
 * Who wrote a row's value: the student (in the app, Rückgängig included: an undo is their own act) or their AI assistant (a
 * Lernplan change, `services/assistantChanges.ts`). The app's housekeeping (ticks moved or carried to another list) moves a value
 * without changing it, so it keeps the value's writer and time (`Written`).
 */
export type RowOrigin = "student" | "assistant";

/**
 * Who wrote a row's value and the time it counts from (`effective_at`): the student's write counts from its stamp, an assistant's
 * change from when it was sent, housekeeping keeps the value's own (it moves the value, it doesn't change it).
 */
export interface Written {
  origin: RowOrigin;
  at: number;
}

/**
 * A write of a row: who wrote the value and when it counts from, and how it weighs against the version held (`putRow`). The
 * student's act (`edit`) ends with its value; housekeeping and an assistant's change (`weighed`) are stored only where they win,
 * as a merge would weigh them.
 */
export interface Write extends Written {
  edit: boolean;
  /** Changes parts of a thing without saying that it is there (core `RecordWrite.parts`). */
  parts?: boolean;
}

/** The student's own write, counting from its stamp. */
export const byStudent = (stamp: Stamp): Write => ({ origin: "student", at: stamp.at, edit: true });

/** Housekeeping or an assistant's change, as `written` says. */
export const weighed = (written: Written): Write => ({ ...written, edit: false });

/** The same for a thing whose parts merge apart (core `records.ts`). */
const recordWrite = (stamp: Stamp, write: Write): RecordWrite => ({
  t: stamp.at,
  device: stamp.by,
  from: write.at,
  origin: write.origin,
  weighed: !write.edit,
  ...(write.parts ? { parts: true } : {}),
});

export interface RowEntry {
  key: string;
  value: unknown;
  updatedAt: number;
  origin: RowOrigin;
  /** When the value counts from (`Written.at`). */
  effectiveAt: number;
}

const ORIGINS: readonly RowOrigin[] = ["student", "assistant"];

/** A value this app doesn't know (a newer app's) counts as the student's: their edit is the one never overwritten. */
const originOf = (value: unknown): RowOrigin => ORIGINS.find((origin) => origin === value) ?? "student";

/**
 * `write`: the student's at the stamp, unless the caller says otherwise. A row that would stay as it is (the same value, writer
 * and time it counts from: housekeeping that moves nothing) keeps its stamp: no new version for the other devices to take, and
 * no sync (`services/rowWrite.ts`). The student's own write always counts from its new stamp, so it is always written: it
 * stands over a change another device or an assistant made before it, also where the value is the same.
 *
 * Never a version that loses to the one held (core `compareRows`): the other devices would keep that one, and this device would
 * show what none of them does. The student's edit counts from just after a held version that counts from later (another device's
 * clock runs ahead), so it wins on every device; this device's clock stays where it is, since the stamp
 * is unchanged. Housekeeping and an assistant's change that would lose leave the row as it is. Returns whether it wrote.
 *
 * A thing whose parts merge apart (core `isRecordKind`) stamps only the parts that changed, so what another device changed
 * meanwhile stays, and nothing is written when none did.
 */
export async function putRow(
  db: SyncedTx,
  kind: RowKind,
  key: string,
  value: unknown,
  stamp: Stamp,
  write: Write = byStudent(stamp),
): Promise<boolean> {
  const held = await syncRow(db, kind, key);
  if (isRecordKind(kind) && isRecord(value)) {
    const edited = editRecord(held, kind, key, value, recordWrite(stamp, write));
    if (edited) await putSyncedRows(db, [edited]);
    return edited !== null;
  }
  const text = JSON.stringify(value);
  const heldFrom = held ? (held.effectiveAt ?? held.t) : 0;
  if (
    held &&
    !held.deleted &&
    held.value === text &&
    (held.origin ?? "student") === write.origin &&
    heldFrom === write.at
  )
    return false;
  const row: SyncRow = {
    kind,
    key,
    value: text,
    t: stamp.at,
    device: stamp.by,
    deleted: false,
    origin: write.origin,
    effectiveAt: write.at,
  };
  let from = write.at;
  if (held && compareRows(row, held) <= 0) {
    if (!write.edit) return false;
    from = heldFrom + 1;
  }
  await db.run(
    "INSERT OR REPLACE INTO user_row (kind, key, value, deleted, updated_at, updated_by, origin, effective_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?)",
    [kind, key, text, stamp.at, stamp.by, write.origin, from],
  );
  return true;
}

/**
 * A tombstone: the row stays (with its value), so a sync can tell that it was deleted and when. The deletion is the student's and
 * counts from its stamp (a null `effective_at`), so it wins over an edit made before it on another device;
 * from just after a held version that counts from later, as the student's edit in `putRow`. A row already deleted keeps its
 * tombstone as it is. `write`: an assistant's deletion (`weighed`) counts from when it was sent and leaves a version that counts
 * from later, here and, once the devices merge, wherever the student edited the row after that.
 */
export async function deleteRow(
  db: SyncedTx,
  kind: RowKind,
  key: string,
  stamp: Stamp,
  write: Write = byStudent(stamp),
): Promise<void> {
  if (isRecordKind(kind)) {
    const held = await syncRow(db, kind, key);
    const deleted = held && !held.deleted ? deleteRecord(held, recordWrite(stamp, write)) : null;
    if (deleted) await putSyncedRows(db, [deleted]);
    return;
  }
  await db.run(
    `UPDATE user_row SET deleted = 1, updated_at = ?, updated_by = ?, origin = ?,
       effective_at = CASE WHEN COALESCE(effective_at, updated_at) >= ? THEN COALESCE(effective_at, updated_at) + 1 ELSE ? END
     WHERE kind = ? AND key = ? AND deleted = 0 AND (? OR COALESCE(effective_at, updated_at) <= ?)`,
    [
      stamp.at,
      stamp.by,
      write.origin,
      write.at,
      write.at === stamp.at ? null : write.at,
      kind,
      key,
      write.edit ? 1 : 0,
      write.at,
    ],
  );
}

/** Who wrote a row last, the stamp of that write, and when it counts from. */
export interface RowVersion {
  stamp: Stamp;
  origin: RowOrigin;
  from: number;
}

/** The versions of the live rows of `kind` that `where` picks, by key. */
export async function rowVersions(
  db: Db,
  kind: RowKind,
  where: string,
  params: SqlParams,
): Promise<Map<string, RowVersion>> {
  const rows = await db.all<Omit<StoredRow, "kind" | "value" | "deleted">>(
    `SELECT key, updated_at, updated_by, origin, COALESCE(effective_at, updated_at) AS effective_at
       FROM user_row WHERE kind = ? AND deleted = 0 AND ${where}`,
    [kind, ...params],
  );
  return new Map(
    rows.map((row) => [
      row.key,
      { stamp: { at: row.updated_at, by: row.updated_by }, origin: originOf(row.origin), from: row.effective_at },
    ]),
  );
}

interface LiveRow {
  kind: string;
  key: string;
  value: string;
  updated_at: number;
  origin: string;
  effective_at: number;
}

const LIVE_COLUMNS = "kind, key, value, updated_at, origin, COALESCE(effective_at, updated_at) AS effective_at";

const entryOf = (row: LiveRow): RowEntry => ({
  key: row.key,
  value: parseJson<unknown>(row.value, undefined),
  updatedAt: row.updated_at,
  origin: originOf(row.origin),
  effectiveAt: row.effective_at,
});

/** The rows of one kind that aren't deleted, in key order; a damaged value is left out instead of failing the whole load. */
export async function liveRows(db: Db, kind: RowKind): Promise<RowEntry[]> {
  const rows = await db.all<LiveRow>(
    `SELECT ${LIVE_COLUMNS} FROM user_row WHERE kind = ? AND deleted = 0 ORDER BY key`,
    [kind],
  );
  return rows.map(entryOf).filter((row) => row.value !== undefined);
}

/**
 * Every row that isn't deleted, by kind, each kind in key order, read in one statement: one state of the table, never kinds read
 * before and after another write.
 */
export async function liveRowsByKind(db: Db): Promise<ReadonlyMap<string, RowEntry[]>> {
  const byKind = new Map<string, RowEntry[]>();
  for (const row of await db.all<LiveRow>(
    `SELECT ${LIVE_COLUMNS} FROM user_row WHERE deleted = 0 ORDER BY kind, key`,
  )) {
    const entry = entryOf(row);
    if (entry.value === undefined) continue;
    const rows = byKind.get(row.kind);
    if (rows) rows.push(entry);
    else byKind.set(row.kind, [entry]);
  }
  return byKind;
}

/** The place in a list a row holds (`position`), null for none. */
const positionIn = (row: RowEntry | undefined): number | null =>
  isRecord(row?.value) && typeof row.value.position === "number" ? row.value.position : null;

/**
 * Where a row of a list goes: a row there keeps its place, whatever the caller's copy of the list counts, and a new one takes
 * `wanted` when it is free (a deletion undone), else the end. A place is never the index in the list: after a deletion two rows
 * would share one, and each device would order them its own way.
 */
export async function placeInList(db: Db, kind: RowKind, key: string, wanted: number | null = null): Promise<number> {
  const rows = await liveRows(db, kind);
  const held = positionIn(rows.find((row) => row.key === key));
  if (held !== null) return held;
  const taken = rows.flatMap((row) => positionIn(row) ?? []);
  return wanted !== null && !taken.includes(wanted) ? wanted : Math.max(-1, ...taken) + 1;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Every row with its stamp, who wrote the value and when it counts from, tombstones and kinds this app doesn't know included: what
 * sync passes on, `isRelayOnly` ones only through the relay. The writer is passed on as stored, one only a newer app knows too.
 */
export async function allRows(db: Db): Promise<SyncRow[]> {
  return (await db.all<StoredRow>(`${SYNC_COLUMNS} ORDER BY kind, key`)).map(syncRowOf);
}

/** One row as `allRows` gives it; null when there is none. */
export async function syncRow(db: Db, kind: RowKind, key: string): Promise<SyncRow | null> {
  const row = await db.get<StoredRow>(`${SYNC_COLUMNS} WHERE kind = ? AND key = ?`, [kind, key]);
  return row ? syncRowOf(row) : null;
}

interface StoredRow {
  kind: string;
  key: string;
  value: string;
  deleted: number;
  updated_at: number;
  updated_by: string;
  origin: string;
  effective_at: number;
}

const SYNC_COLUMNS =
  "SELECT kind, key, value, deleted, updated_at, updated_by, origin, COALESCE(effective_at, updated_at) AS effective_at FROM user_row";

const syncRowOf = (r: StoredRow): SyncRow =>
  canonicalRow({
    kind: r.kind,
    key: r.key,
    value: r.value,
    t: r.updated_at,
    device: r.updated_by,
    deleted: r.deleted === 1,
    origin: r.origin,
    effectiveAt: r.effective_at,
  });

/**
 * Rows that won a sync's merge, as another device wrote them: their stamp, their device, who wrote the value and when it counts
 * from (an assistant's Lernplan change stays one here, so the student's later edit still beats it), a tombstone as a tombstone.
 */
export async function putSyncedRows(db: SyncedTx, rows: readonly SyncRow[]): Promise<void> {
  for (const row of rows) {
    await db.run(
      "INSERT OR REPLACE INTO user_row (kind, key, value, deleted, updated_at, updated_by, origin, effective_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        row.kind,
        row.key,
        row.value,
        row.deleted ? 1 : 0,
        row.t,
        row.device,
        row.origin ?? "student",
        row.effectiveAt ?? null,
      ],
    );
  }
}
