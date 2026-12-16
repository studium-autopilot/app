/**
 * The document sync's `DocumentStore` (packages/uni/src/documents/store.ts) on SQLite: one table per row type, the row as JSON
 * next to its key. Write-through over an in-memory copy loaded once: the sync reads its rows many times per run, and the
 * Unterlagen snapshot is computed from memory after every change. Reads return copies, as the contract asks.
 *
 * `document_state` is the student's row (seen, acknowledged version, new-version flag). The acknowledgment (`seen_at`,
 * `seen_sha`) syncs between the student's devices with its own stamp (`seen_t`, `seen_by`, from the device's one clock); the
 * new-version flag doesn't, each device derives it from its own downloads. The other tables are this device's listing and can be
 * fetched again from ILIAS.
 */
import {
  EMPTY_SYNC_STATE,
  type ChangeRow,
  type ContainerRow,
  type CourseRow,
  type DocumentRow,
  type DocumentStateRow,
  type DocumentStore,
  type GroupRow,
  type ItemRow,
  type NewVersion,
  type PageKeysRow,
  type SyncStateRow,
} from "@studium-autopilot/uni";
import { compareRows, type SyncRow } from "@studium-autopilot/core";
import { parseJson, type Db } from "./db";
import type { Stamper } from "./stamp";

const copy = <T>(row: T): T => JSON.parse(JSON.stringify(row)) as T;

/** A row as an older app version saved it, without the fields `K`. */
type Older<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/** An acknowledgment's stamp: when and on which device the student made it (`t` 0: none, or from before syncing). */
interface SeenStamp {
  t: number;
  by: string;
}

const NO_STAMP: SeenStamp = { t: 0, by: "" };

interface StateRow {
  id: string;
  seen_at: number | null;
  seen_sha: string | null;
  new_version: string | null;
  updated_at: number;
  seen_t: number;
  seen_by: string;
}

/** Sync's kind for an acknowledgment (docs/sync.md); its value is `{ seenAt, seenSha }`. */
export const SEEN_KIND = "documentSeen";

/** An acknowledgment as another device's sync file has it. */
export interface SeenRow {
  id: string;
  seenAt: number;
  seenSha: string | null;
  t: number;
  by: string;
}

export interface SqlDocumentStore extends DocumentStore {
  /** Drops every row (signing out, leaving demo mode). */
  clear(): Promise<void>;
  /**
   * The acknowledgments of documents this device lists, as sync rows. One of a document the device no longer lists (gone from
   * ILIAS, or signed out) isn't passed on, so it can't come back between devices forever.
   */
  seenRows(): SyncRow[];
  /**
   * Another device's acknowledgment, where it wins over the one this device holds (as sync rows do: the stamp, then the
   * device), listed or not: the document reads as seen here too. A new version this device found goes when that is the version
   * acknowledged. A document not listed yet keeps it for its first listing. Says whether it was taken.
   */
  applySeen(row: SeenRow): Promise<boolean>;
}

const seenRow = (id: string, seen: { seenAt: number; seenSha: string | null }, stamp: SeenStamp): SyncRow => ({
  kind: SEEN_KIND, key: id, value: JSON.stringify({ seenAt: seen.seenAt, seenSha: seen.seenSha }), t: stamp.t, device: stamp.by, deleted: false,
});

/**
 * `stamper` stamps a change of a document's acknowledgment; without one (tests of the store alone) it keeps time 0. A write that
 * carries the acknowledgment it read (`putState`'s `from`) keeps the one held now with its stamp: for a successor the newer of
 * its predecessor's and one another device made of the successor before this device listed it. Where that isn't what the caller
 * read, a new version this device found goes when the kept acknowledgment is of the version on disk, as in `applySeen`.
 */
export async function openDocumentStore(db: Db, stamper?: Stamper): Promise<SqlDocumentStore> {
  const load = async <T>(sql: string): Promise<T[]> =>
    (await db.all<{ data: string }>(sql)).map((r) => parseJson<T | null>(r.data, null)).filter((row): row is T => row !== null);
  // Rows saved before a field existed get its default; the sync lists every container again once to fill it (`LISTING_VERSION`).
  // Older course rows carry the course page, which now lives on the root's container row.
  const courseRows = await load<Older<CourseRow, "description"> & { page?: unknown }>("SELECT data FROM doc_course");
  const courses = new Map(courseRows.map(({ page: _page, ...r }): [string, CourseRow] => [r.refId, { description: "", ...r }]));
  // A container without `listingVersion` was listed before 11/2026: its next listing sets the baseline for changes.
  const containerRows = await load<Older<ContainerRow, "description" | "problem" | "page" | "pageDescription" | "listingVersion">>(
    "SELECT data FROM doc_container",
  );
  const containers = new Map(containerRows.map((r): [string, ContainerRow] => [
    r.id, { description: "", problem: null, page: [], pageDescription: "", listingVersion: 0, ...r },
  ]));
  const documentRows = await load<Older<DocumentRow, "description" | "properties" | "fileModifiedAt">>("SELECT data FROM doc_document");
  const documents = new Map(documentRows.map((r): [string, DocumentRow] => [r.id, { description: "", properties: [], fileModifiedAt: null, ...r }]));
  const items = new Map((await load<ItemRow>("SELECT data FROM doc_item")).map((r) => [r.id, r]));
  const changes = new Map((await load<ChangeRow>("SELECT data FROM doc_change")).map((r) => [r.id, r]));
  const stateRows = await db.all<StateRow>("SELECT * FROM document_state");
  const states = new Map(
    stateRows.map((r): [string, DocumentStateRow] => [
      r.id,
      { id: r.id, seenAt: r.seen_at, seenSha: r.seen_sha, newVersion: parseJson<NewVersion | null>(r.new_version, null), updatedAt: r.updated_at },
    ]),
  );
  const seenStamps = new Map(stateRows.map((r): [string, SeenStamp] => [r.id, { t: r.seen_t, by: r.seen_by }]));
  // Memory first: a write that starts while this one's statement is queued already computes from it. One the database refused is
  // taken back in memory too, unless a later write replaced it meanwhile.
  const writeState = async (row: DocumentStateRow, seen: SeenStamp): Promise<void> => {
    const before = { state: states.get(row.id), seen: seenStamps.get(row.id) };
    const mine = copy(row);
    states.set(row.id, mine);
    seenStamps.set(row.id, seen);
    try {
      await db.run(
        "INSERT OR REPLACE INTO document_state (id, seen_at, seen_sha, new_version, updated_at, seen_t, seen_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [row.id, row.seenAt, row.seenSha, row.newVersion ? JSON.stringify(row.newVersion) : null, row.updatedAt, seen.t, seen.by],
      );
    } catch (error) {
      if (states.get(row.id) === mine) {
        if (before.state) states.set(row.id, before.state);
        else states.delete(row.id);
        if (before.seen) seenStamps.set(row.id, before.seen);
        else seenStamps.delete(row.id);
      }
      throw error;
    }
  };
  const versionOnDisk = (id: string, sha: string | null) => {
    const document = documents.get(id);
    return document?.file === "local" && document.sha256 === sha;
  };
  const carry = (row: DocumentStateRow, from: DocumentStateRow) => {
    const stamped = (id: string) => {
      const state = states.get(id);
      return state ? { state, stamp: seenStamps.get(id) ?? NO_STAMP } : null;
    };
    const candidates = [stamped(from.id), from.id === row.id ? null : stamped(row.id)].filter((one) => one !== null);
    const held = candidates.sort((a, b) => b.stamp.t - a.stamp.t || (a.stamp.by === b.stamp.by ? 0 : a.stamp.by < b.stamp.by ? 1 : -1))[0];
    if (!held) return writeState(row, NO_STAMP);
    const { seenAt, seenSha } = held.state;
    const changed = seenAt !== row.seenAt || seenSha !== row.seenSha;
    const newVersion = changed && versionOnDisk(row.id, seenSha) ? null : row.newVersion;
    return writeState({ ...row, seenAt, seenSha, newVersion }, held.stamp);
  };
  const syncRow = await db.get<{ data: string }>("SELECT data FROM doc_sync_state WHERE id = 1");
  // A row saved before a field existed gets its default.
  let syncState: SyncStateRow = { ...EMPTY_SYNC_STATE, ...(syncRow ? parseJson<Partial<SyncStateRow>>(syncRow.data, {}) : {}) };
  // The sync-state row's changes, one after the other (`DocumentStore.updateSyncState`).
  let syncWrites: Promise<unknown> = Promise.resolve();
  const all = <T>(map: Map<string, T>): T[] => Array.from(map.values(), copy);
  const one = <T>(map: Map<string, T>, id: string): T | null => {
    const row = map.get(id);
    return row ? copy(row) : null;
  };

  return {
    courses: async () => all(courses),
    async putCourse(row) {
      await db.run("INSERT OR REPLACE INTO doc_course (ref_id, data) VALUES (?, ?)", [row.refId, JSON.stringify(row)]);
      courses.set(row.refId, copy(row));
    },
    async deleteCourse(refId) {
      await db.run("DELETE FROM doc_course WHERE ref_id = ?", [refId]);
      courses.delete(refId);
    },
    containers: async () => all(containers),
    async putContainer(row) {
      await db.run("INSERT OR REPLACE INTO doc_container (id, data) VALUES (?, ?)", [row.id, JSON.stringify(row)]);
      containers.set(row.id, copy(row));
    },
    documents: async () => all(documents),
    document: async (id) => one(documents, id),
    async putDocument(row) {
      await db.run("INSERT OR REPLACE INTO doc_document (id, data) VALUES (?, ?)", [row.id, JSON.stringify(row)]);
      documents.set(row.id, copy(row));
    },
    async deleteDocument(id) {
      // All of it or none: a kill never leaves a state or page keys without their document.
      await db.transaction(async (tx) => {
        for (const sql of ["DELETE FROM doc_document WHERE id = ?", "DELETE FROM document_state WHERE id = ?", "DELETE FROM doc_page_keys WHERE document_id = ?"]) {
          await tx.run(sql, [id]);
        }
      });
      documents.delete(id);
      states.delete(id);
      seenStamps.delete(id);
    },
    states: async () => all(states),
    state: async (id) => one(states, id),
    async putState(row, from) {
      if (from && row.seenAt === from.seenAt && row.seenSha === from.seenSha) return carry(row, from);
      const held = states.get(row.id);
      const acknowledged = row.seenAt !== null && (held?.seenAt !== row.seenAt || held.seenSha !== row.seenSha);
      // An acknowledgment is its own row's write, which the merge's `applySeen` weighs (docs/sync.md › Merge).
      const stamp = acknowledged && stamper ? stamper.acknowledgment() : null;
      // The student's act wins over the acknowledgment held, also one a device whose clock runs ahead made: stamped just after
      // it (docs/sync.md › Limits). The device's clock doesn't move for it (`lastStamp` caps acknowledgments).
      const before = seenStamps.get(row.id) ?? NO_STAMP;
      await writeState(row, stamp ? { t: Math.max(stamp.at, before.t + 1), by: stamp.by } : before);
      if (stamp) stamper?.wrote();
    },
    seenRows() {
      const rows: SyncRow[] = [];
      for (const [id, state] of states) {
        const seen = seenStamps.get(id);
        if (!seen || seen.t <= 0 || !seen.by || state.seenAt === null || !documents.has(id)) continue;
        rows.push(seenRow(id, { seenAt: state.seenAt, seenSha: state.seenSha }, seen));
      }
      return rows;
    },
    async applySeen(row) {
      const held = states.get(row.id);
      const stamp = { t: row.t, by: row.by };
      if (held && held.seenAt !== null && compareRows(seenRow(row.id, row, stamp), seenRow(row.id, { seenAt: held.seenAt, seenSha: held.seenSha }, seenStamps.get(row.id) ?? NO_STAMP)) <= 0) {
        return false;
      }
      const newVersion = held?.newVersion && !versionOnDisk(row.id, row.seenSha) ? held.newVersion : null;
      await writeState({ id: row.id, seenAt: row.seenAt, seenSha: row.seenSha, newVersion, updatedAt: held?.updatedAt ?? row.seenAt }, stamp);
      return true;
    },
    async pageKeys(documentId, sha256) {
      const row = await db.get<{ pages: string }>("SELECT pages FROM doc_page_keys WHERE document_id = ? AND sha256 = ?", [documentId, sha256]);
      return row ? parseJson<number[]>(row.pages, []) : null;
    },
    async putPageKeys(row: PageKeysRow) {
      await db.run("INSERT OR REPLACE INTO doc_page_keys (document_id, sha256, pages) VALUES (?, ?, ?)", [
        row.documentId, row.sha256, JSON.stringify(row.pages),
      ]);
    },
    async deletePageKeys(documentId, keep) {
      const rows = await db.all<{ sha256: string }>("SELECT sha256 FROM doc_page_keys WHERE document_id = ?", [documentId]);
      for (const row of rows) {
        if (!keep.includes(row.sha256)) await db.run("DELETE FROM doc_page_keys WHERE document_id = ? AND sha256 = ?", [documentId, row.sha256]);
      }
    },
    syncState: async () => copy(syncState),
    updateSyncState(change) {
      const written = syncWrites.then(async () => {
        const row = change(copy(syncState));
        await db.run("INSERT OR REPLACE INTO doc_sync_state (id, data) VALUES (1, ?)", [JSON.stringify(row)]);
        syncState = copy(row);
        return copy(row);
      });
      syncWrites = written.catch(() => undefined);
      return written;
    },
    items: async () => all(items),
    async putItem(row) {
      await db.run("INSERT OR REPLACE INTO doc_item (id, data) VALUES (?, ?)", [row.id, JSON.stringify(row)]);
      items.set(row.id, copy(row));
    },
    changes: async () => all(changes),
    change: async (id) => one(changes, id),
    async putChange(row) {
      await db.run("INSERT OR REPLACE INTO doc_change (id, data) VALUES (?, ?)", [row.id, JSON.stringify(row)]);
      changes.set(row.id, copy(row));
    },
    async deleteChange(id) {
      await db.run("DELETE FROM doc_change WHERE id = ?", [id]);
      changes.delete(id);
    },
    // rowid keeps the memberships page's order.
    groups: () => load<GroupRow>("SELECT data FROM doc_group ORDER BY rowid"),
    async putGroups(rows) {
      await db.transaction(async (tx) => {
        await tx.run("DELETE FROM doc_group");
        for (const row of rows) await tx.run("INSERT INTO doc_group (ref_id, data) VALUES (?, ?)", [row.refId, JSON.stringify(row)]);
      });
    },
    async clear() {
      // `doc_exercise` is no longer read (V6), but an older bundle may have written it.
      const tables = ["doc_course", "doc_container", "doc_document", "doc_item", "doc_page_keys", "doc_sync_state", "doc_exercise", "doc_group", "document_state", "doc_change"];
      await db.transaction(async (tx) => {
        for (const table of tables) await tx.run(`DELETE FROM ${table}`);
      });
      courses.clear();
      containers.clear();
      documents.clear();
      items.clear();
      changes.clear();
      states.clear();
      seenStamps.clear();
      syncState = { ...EMPTY_SYNC_STATE };
    },
  };
}
