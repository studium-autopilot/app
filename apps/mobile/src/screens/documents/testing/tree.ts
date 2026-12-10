/** An invented course for the tree's tests: folders, files and items by id, as `documents.folder` gives them. */
import type { FileRow, FolderContents, FolderRow, ItemEntry } from "../../../state/documents";

export const folder = (id: string, patch: Partial<FolderRow> = {}): FolderRow => ({
  id,
  title: id,
  moduleCode: "S100",
  fileCount: 1,
  newCount: 0,
  newVersionCount: 0,
  newItemCount: 0,
  textChangeCount: 0,
  change: null,
  iliasUrl: null,
  session: null,
  description: "",
  empty: false,
  unreadable: false,
  pending: false,
  ...patch,
});

export const file = (id: string, patch: Partial<FileRow> = {}): FileRow => ({
  id,
  title: id,
  fileName: `${id}.pdf`,
  extension: "pdf",
  sizeBytes: 1000,
  modifiedOn: "2026-11-02",
  state: "seen",
  newVersion: null,
  removedInIlias: false,
  uri: null,
  moduleCode: "S100",
  iliasUrl: null,
  description: "",
  properties: [],
  change: null,
  topFolderId: "module:S100",
  ...patch,
});

export const item = (id: string, type: string, patch: Partial<ItemEntry> = {}): ItemEntry => ({
  id,
  type,
  title: id,
  description: "",
  properties: [],
  iliasUrl: "https://ovidius.uni-tuebingen.de/x",
  ownLink: true,
  blockTitle: "",
  change: null,
  facts: { unread: null, joinUntil: null, freePlaces: null },
  ...patch,
});

/** A session folder on `date`, 10:15. */
export const session = (id: string, date: string, patch: Partial<FolderRow> = {}): FolderRow =>
  folder(id, { session: { date, startMinute: 615, endMinute: 705, endDate: null, topic: id }, ...patch });

/** Folders by id, each with its rows in ILIAS order; `innerOf` reads them as `documents.folder` does. */
export function course(rows: Record<string, { self: FolderRow; folders?: FolderRow[]; files?: FileRow[]; items?: ItemEntry[] }>) {
  const parents = new Map<string, string>();
  for (const [id, entry] of Object.entries(rows)) for (const sub of entry.folders ?? []) parents.set(sub.id, id);
  const ancestorsOf = (id: string): FolderRow[] => {
    const parent = parents.get(id);
    return parent ? [...ancestorsOf(parent), rows[parent]!.self] : [];
  };
  const innerOf = (id: string): FolderContents | null => {
    const entry = rows[id];
    if (!entry) return null;
    const folders = entry.folders ?? [];
    const files = entry.files ?? [];
    const items = entry.items ?? [];
    return {
      folder: entry.self,
      ancestors: ancestorsOf(id),
      folders,
      files,
      items,
      order: [...folders.map((f) => ({ kind: "folder" as const, id: f.id })), ...files.map((f) => ({ kind: "file" as const, id: f.id })), ...items.map((i) => ({ kind: "item" as const, id: i.id }))],
      page: [],
      pageChange: null,
    };
  };
  return innerOf;
}
