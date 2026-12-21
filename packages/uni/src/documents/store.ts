/**
 * Where the document sync keeps its rows. The app implements it with expo-sqlite, one table per row type (`types.ts`); the
 * in-memory version below serves tests and the demo mode. Reads return copies, so callers never share mutable rows with the
 * store, and `put*` replaces the whole row.
 */
import type {
  ChangeRow,
  ContainerRow,
  CourseRow,
  DocumentRow,
  DocumentStateRow,
  GroupRow,
  ItemRow,
  PageKeysRow,
  SyncStateRow,
} from "./types";

export interface DocumentStore {
  courses(): Promise<CourseRow[]>;
  putCourse(row: CourseRow): Promise<void>;
  /** Only for a group root that turned out to sit inside a course: its container row stays. */
  deleteCourse(refId: string): Promise<void>;
  containers(): Promise<ContainerRow[]>;
  putContainer(row: ContainerRow): Promise<void>;
  documents(): Promise<DocumentRow[]>;
  document(id: string): Promise<DocumentRow | null>;
  putDocument(row: DocumentRow): Promise<void>;
  /** Deletes a document with its state and page keys: a successor took them over. */
  deleteDocument(id: string): Promise<void>;
  /** The student's state rows; the app syncs their acknowledgments between the student's devices. */
  states(): Promise<DocumentStateRow[]>;
  state(id: string): Promise<DocumentStateRow | null>;
  /**
   * Without `from`, `row` is the student's own acknowledgment (or the lack of one). `from` is the state the caller read and
   * computed `row` from (a download setting the new-version flag, a successor taking over its predecessor's row): where `row`
   * carries `from`'s acknowledgment unchanged, the store keeps the acknowledgment it holds now for `from.id` instead, since the
   * student or another device may have acknowledged the document after that read.
   */
  putState(row: DocumentStateRow, from?: DocumentStateRow): Promise<void>;
  pageKeys(documentId: string, sha256: string): Promise<number[] | null>;
  putPageKeys(row: PageKeysRow): Promise<void>;
  /** Deletes the document's page keys except those of the listed versions. */
  deletePageKeys(documentId: string, keep: readonly string[]): Promise<void>;
  /** The single sync-state row; a fresh one when none was saved. */
  syncState(): Promise<SyncStateRow>;
  /**
   * Changes the sync-state row and returns it: one change at a time, each on the row the one before left, so writers of different
   * fields (a sync's backoff, a pending move) never overwrite each other.
   */
  updateSyncState(change: (row: SyncStateRow) => SyncStateRow): Promise<SyncStateRow>;
  items(): Promise<ItemRow[]>;
  putItem(row: ItemRow): Promise<void>;
  groups(): Promise<GroupRow[]>;
  /** Replaces every group row. */
  putGroups(rows: readonly GroupRow[]): Promise<void>;
  /** Changes the student hasn't marked seen (synced between devices later, as their file states). */
  changes(): Promise<ChangeRow[]>;
  change(id: string): Promise<ChangeRow | null>;
  putChange(row: ChangeRow): Promise<void>;
  deleteChange(id: string): Promise<void>;
}

export const EMPTY_SYNC_STATE: SyncStateRow = {
  backoffUntil: null,
  unavailableRuns: 0,
  moving: null,
  listingVersion: 0,
};

const copy = <T>(row: T): T => JSON.parse(JSON.stringify(row)) as T;

export interface MemoryDocumentStore extends DocumentStore {
  /** Every row as stored, for tests and the demo snapshot. */
  dump(): {
    courses: CourseRow[];
    containers: ContainerRow[];
    documents: DocumentRow[];
    states: DocumentStateRow[];
    pageKeys: PageKeysRow[];
    syncState: SyncStateRow;
    items: ItemRow[];
    groups: GroupRow[];
    changes: ChangeRow[];
  };
}

export function createMemoryDocumentStore(): MemoryDocumentStore {
  const courses = new Map<string, CourseRow>();
  const containers = new Map<string, ContainerRow>();
  const documents = new Map<string, DocumentRow>();
  const states = new Map<string, DocumentStateRow>();
  const pageKeys = new Map<string, PageKeysRow>();
  const items = new Map<string, ItemRow>();
  const changes = new Map<string, ChangeRow>();
  let groups: GroupRow[] = [];
  let syncState: SyncStateRow = { ...EMPTY_SYNC_STATE };
  const keyOf = (documentId: string, sha256: string) => `${documentId}\u0000${sha256}`;
  const all = <T>(map: Map<string, T>): T[] => Array.from(map.values(), copy);

  return {
    courses: async () => all(courses),
    putCourse: async (row) => void courses.set(row.refId, copy(row)),
    deleteCourse: async (refId) => void courses.delete(refId),
    containers: async () => all(containers),
    putContainer: async (row) => void containers.set(row.id, copy(row)),
    documents: async () => all(documents),
    document: async (id) => {
      const row = documents.get(id);
      return row ? copy(row) : null;
    },
    putDocument: async (row) => void documents.set(row.id, copy(row)),
    deleteDocument: async (id) => {
      documents.delete(id);
      states.delete(id);
      for (const [key, row] of pageKeys) if (row.documentId === id) pageKeys.delete(key);
    },
    states: async () => all(states),
    state: async (id) => {
      const row = states.get(id);
      return row ? copy(row) : null;
    },
    putState: async (row, from) => {
      const held = from && row.seenAt === from.seenAt && row.seenSha === from.seenSha ? states.get(from.id) : undefined;
      states.set(row.id, copy(held ? { ...row, seenAt: held.seenAt, seenSha: held.seenSha } : row));
    },
    pageKeys: async (documentId, sha256) => {
      const row = pageKeys.get(keyOf(documentId, sha256));
      return row ? [...row.pages] : null;
    },
    putPageKeys: async (row) => void pageKeys.set(keyOf(row.documentId, row.sha256), copy(row)),
    deletePageKeys: async (documentId, keep) => {
      for (const [key, row] of pageKeys)
        if (row.documentId === documentId && !keep.includes(row.sha256)) pageKeys.delete(key);
    },
    syncState: async () => copy(syncState),
    updateSyncState: async (change) => {
      syncState = copy(change(copy(syncState)));
      return copy(syncState);
    },
    items: async () => all(items),
    putItem: async (row) => void items.set(row.id, copy(row)),
    groups: async () => copy(groups),
    putGroups: async (rows) => {
      groups = copy([...rows]);
    },
    changes: async () => all(changes),
    change: async (id) => {
      const row = changes.get(id);
      return row ? copy(row) : null;
    },
    putChange: async (row) => void changes.set(row.id, copy(row)),
    deleteChange: async (id) => void changes.delete(id),
    dump: () => ({
      courses: all(courses),
      containers: all(containers),
      documents: all(documents),
      states: all(states),
      pageKeys: all(pageKeys),
      syncState: copy(syncState),
      items: all(items),
      groups: copy(groups),
      changes: all(changes),
    }),
  };
}
