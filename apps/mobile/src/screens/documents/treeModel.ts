/**
 * The module page's Unterlagen as one tree (Philip, 06.12.): the Kursseite on top as ILIAS has it, then the course's folders in
 * ILIAS's order (`treeChildren`), each opening in place. What is new or changed is tinted where it lies (no list "Neu und
 * geändert" any more), and folders that hold it open by themselves (`autoOpen`), within a budget of rows so that a course that
 * uploads 28 files at once doesn't fill three screens; the rest stays tinted with "n neu" behind its folder, and a row "Alle 28
 * neuen Unterlagen" leads the tree while any new file isn't in sight. Pure functions over the snapshot's folders: `flattenTree`
 * makes the rows the view draws.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { ChangeEntry, FileRow, FolderContents, FolderRow, ItemEntry } from "../../state/documents";
import type { RareKinds } from "./folderKinds";
import { readingFirst } from "./newFiles";
import { sessionCells, sessionShelf } from "./sessionCells";
import { treeChildren, type TreeChild, type TreeNote } from "./treeChildren";

/** About this many rows open by themselves; the folders past it stay closed, tinted, with "n neu" (decision 2, 06.12.). */
export const AUTO_ROWS = 12;

export type InnerContents = (id: string) => FolderContents | null;

/** Something new below the folder, or changed in it: new files, new versions, new ILIAS objects, edited texts. */
export function holdsNew(folder: Pick<FolderRow, "newCount" | "newVersionCount" | "newItemCount" | "textChangeCount">): boolean {
  return folder.newCount + folder.newVersionCount + folder.newItemCount + folder.textChangeCount > 0;
}

/** A folder's row is tinted: something new in it, or the folder itself new or its description edited. */
export const freshFolder = (folder: FolderRow) => holdsNew(folder) || folder.change !== null;

/**
 * What "Unterlagen" counts on the module page's switch: what is tinted inside, from the module folder's own counts (new files
 * and versions, new ILIAS objects, edited texts, the Kursseite's among them).
 */
export const newCount = (module: Pick<FolderRow, "newCount" | "newVersionCount" | "newItemCount" | "textChangeCount">) =>
  module.newCount + module.newVersionCount + module.newItemCount + module.textChangeCount;

/**
 * The sessions "Sitzungen" opens to: the one whose Unterlagen a student opens now (`sessionShelf`) and every one with something
 * new or changed, by date; `all` counts them for "Alle 14 Sitzungen" when some are left out, else null.
 */
export function sessionNodes(folders: readonly FolderRow[], today: IsoDate): { shown: FolderRow[]; all: number | null } {
  const cells = sessionCells(folders, today);
  const shelf = sessionShelf(cells, today);
  const shown = cells.filter((cell) => shelf.rows.includes(cell) || freshFolder(cell.folder)).map((cell) => cell.folder);
  return { shown, all: shown.length < cells.length ? cells.length : null };
}

export type TreeRow = { key: string; depth: number } & (
  | { kind: "allNew"; count: number }
  /** The course's own page (several courses: all of them), what ILIAS shows above the folders. */
  | { kind: "coursePage" }
  | { kind: "page"; folderId: string }
  | { kind: "note"; note: TreeNote; url: string | null }
  /**
   * `seen`: the folder's own change ("neu", an edited description) while it stands open, by hand or by itself: open, it shows
   * the student what it holds, as expanding an edit does, and the mark goes when the page is left (`useSeenOnLeave`).
   */
  | { kind: "folder"; folder: FolderRow; open: boolean; seen: string | null; fixed: boolean }
  /** `fixed`, here and on a folder: open on the way to what the search found, and a tap doesn't close it (`searchTree`). */
  | { kind: "sessions"; folders: FolderRow[]; open: boolean; parentId: string; fixed: boolean }
  | { kind: "allSessions"; parentId: string; count: number }
  | { kind: "file"; file: FileRow }
  | { kind: "item"; item: ItemEntry }
  | { kind: "rare"; rare: RareKinds; folderId: string }
  /** The student's own files, the root's row before "Weiteres". */
  | { kind: "own" }
);

export const folderKey = (id: string) => `folder:${id}`;
export const sessionsKey = (parentId: string) => `sessions:${parentId}`;

export interface TreeInput {
  root: FolderContents;
  today: IsoDate;
  innerOf: InnerContents;
  /** The Kursseite is the first row. */
  coursePage: boolean;
  /** "Eigene Dateien" is a row. */
  own: boolean;
}

/** A folder's child parts, one level: what opening it shows; a folder the snapshot hasn't read says so. */
function childrenOf(input: TreeInput, folder: FolderRow): TreeChild[] {
  const inner = input.innerOf(folder.id);
  return inner ? treeChildren(inner, input.today, input.innerOf) : [{ kind: "note", note: folder.pending ? "pending" : "empty", url: folder.iliasUrl }];
}

/** A folder's row, open or closed; open, its own change counts as seen. */
export const folderRow = (folder: FolderRow, depth: number, open: boolean): TreeRow => ({
  key: folderKey(folder.id),
  depth,
  kind: "folder",
  folder,
  open,
  seen: open && folder.change ? folder.change.id : null,
  fixed: false,
});

/** The changes the rows show the student: the open folders' own (`seen`). */
export const seenChanges = (rows: readonly TreeRow[]) => rows.flatMap((row) => (row.kind === "folder" && row.seen ? [row.seen] : []));

function rowOf(child: TreeChild, depth: number, parentId: string, isOpen: (key: string) => boolean): TreeRow {
  switch (child.kind) {
    case "page":
      return { key: `page:${child.folderId}`, depth, kind: "page", folderId: child.folderId };
    case "note":
      return { key: `note:${parentId}`, depth, kind: "note", note: child.note, url: child.url };
    case "folder":
      return folderRow(child.folder, depth, isOpen(folderKey(child.folder.id)));
    case "sessions":
      return { key: sessionsKey(parentId), depth, kind: "sessions", folders: child.folders, open: isOpen(sessionsKey(parentId)), parentId, fixed: false };
    case "file":
      return { key: `file:${child.file.id}`, depth, kind: "file", file: child.file };
    case "item":
      return { key: `item:${child.item.id}`, depth, kind: "item", item: child.item };
    case "rare":
      return { key: `rare:${parentId}`, depth, kind: "rare", rare: child.rare, folderId: parentId };
  }
}

/** The rows opening `row` shows (none for a leaf). */
export function rowsInside(input: TreeInput, row: TreeRow, isOpen: (key: string) => boolean): TreeRow[] {
  const depth = row.depth + 1;
  if (row.kind === "sessions") {
    const { shown, all } = sessionNodes(row.folders, input.today);
    const rows = shown.map((folder) => rowOf({ kind: "folder", folder }, depth, row.parentId, isOpen));
    return all === null ? rows : [...rows, { key: `allSessions:${row.parentId}`, depth, kind: "allSessions", parentId: row.parentId, count: all }];
  }
  if (row.kind !== "folder") return [];
  return childrenOf(input, row.folder).map((child) => rowOf(child, depth, row.folder.id, isOpen));
}

/** The root's rows: the Kursseite, the module's own folder's children, its own files before "Weiteres". */
function rootRows(input: TreeInput, isOpen: (key: string) => boolean): TreeRow[] {
  const id = input.root.folder.id;
  const rows = treeChildren(input.root, input.today, input.innerOf, !input.coursePage).map((child) => rowOf(child, 0, id, isOpen));
  const head: TreeRow[] = input.coursePage ? [{ key: "coursePage", depth: 0, kind: "coursePage" }] : [];
  if (!input.own) return [...head, ...rows];
  const rare = rows.findIndex((row) => row.kind === "rare");
  const own: TreeRow = { key: "own", depth: 0, kind: "own" };
  return rare < 0 ? [...head, ...rows, own] : [...head, ...rows.slice(0, rare), own, ...rows.slice(rare)];
}

/** Every visible row in order, with the open nodes' rows under them. */
export function flattenTree(input: TreeInput, isOpen: (key: string) => boolean): TreeRow[] {
  const out: TreeRow[] = [];
  const walk = (rows: readonly TreeRow[]) => {
    for (const row of rows) {
      out.push(row);
      if ((row.kind === "folder" || row.kind === "sessions") && row.open) walk(rowsInside(input, row, isOpen));
    }
  };
  walk(rootRows(input, isOpen));
  return out;
}

/** The node keys from the root down to the folder `id` (a session's through its parent's "Sitzungen"); null where it isn't in the tree. */
export function pathTo(input: TreeInput, id: string): string[] | null {
  if (id === input.root.folder.id) return [];
  const chain: FolderRow[] = [];
  let at = input.innerOf(id);
  while (at && at.folder.id !== input.root.folder.id) {
    chain.unshift(at.folder);
    at = at.ancestors.length ? input.innerOf(at.ancestors[at.ancestors.length - 1]?.id ?? "") : null;
  }
  if (!at) return null;
  let parent = input.root.folder.id;
  return chain.flatMap((folder) => {
    const keys = folder.session ? [sessionsKey(parent), folderKey(folder.id)] : [folderKey(folder.id)];
    parent = folder.id;
    return keys;
  });
}

/** Where to look for each new thing: the folder a new file lies in, and the folder that lists a change. */
export interface NewThings {
  /** The module's new files and new versions, with the folder each lies in. */
  files: readonly { file: FileRow; folderId: string }[];
  changes: readonly Pick<ChangeEntry, "folderId" | "entry">[];
}

/**
 * The nodes that open by themselves (decision 2, 06.12.): the folders of the new files in the order a student reads them
 * (`readingFirst`), then the folders that list an edit or a new ILIAS object, each down from the root, while the rows they show
 * fit `AUTO_ROWS`; the first folder opens whatever it holds. From the first folder that doesn't fit, the rest stay closed, tinted
 * with "n neu": a recordings folder of twenty files after the new slides would fill a phone's screen and a half.
 */
export function autoOpen(input: TreeInput, news: NewThings, budget = AUTO_ROWS): Set<string> {
  const open = new Set<string>();
  const folderOf = new Map(news.files.map(({ file, folderId }) => [file.id, folderId]));
  const targets = [...readingFirst(news.files.map(({ file }) => file)).map((file) => folderOf.get(file.id) ?? ""), ...news.changes.map((change) => change.folderId)];
  const rows = new Map<string, TreeRow>();
  const remember = (list: readonly TreeRow[]) => {
    for (const row of list) rows.set(row.key, row);
  };
  remember(rootRows(input, () => false));
  let used = 0;
  for (const target of targets) {
    for (const key of pathTo(input, target) ?? []) {
      if (open.has(key)) continue;
      const row = rows.get(key);
      // Not a node of the tree: behind "Weiteres", or a session "Sitzungen" doesn't open to.
      if (!row) break;
      const inside = rowsInside(input, row, () => false);
      // The first folder opens whatever it holds, so the first new thing is in sight; after it only what fits the budget.
      if (open.size && used + inside.length > budget) return open;
      open.add(key);
      used += inside.length;
      remember(inside);
    }
  }
  return open;
}

/**
 * What stands open by itself while the page is shown: the first folders `autoOpen` opened on this visit, kept, so nothing closes
 * under the finger, and nothing more. A refresh that brings more news while the page is open tints it where it lies, and adding
 * its folders to the open ones could pass the budget again with each refresh; the next visit opens them.
 */
export function keptOpen(kept: ReadonlySet<string> | null, auto: ReadonlySet<string>): ReadonlySet<string> | null {
  return kept ?? (auto.size ? auto : null);
}

/** The folder each file below `root` lies in, by file id. */
export function fileFolders(root: FolderContents, innerOf: InnerContents): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Set<string>();
  const visit = (contents: FolderContents | null) => {
    if (!contents || seen.has(contents.folder.id)) return;
    seen.add(contents.folder.id);
    for (const file of contents.files) out.set(file.id, contents.folder.id);
    for (const folder of contents.folders) visit(innerOf(folder.id));
  };
  visit(root);
  return out;
}

/**
 * The files selected in the tree, in the order they were tapped, whether their folder still stands open or the search still
 * shows them: closing a folder doesn't unselect what is in it, so the bar's count and Teilen take all of them.
 */
export function chosenFiles(selected: ReadonlySet<string>, fileOf: (id: string) => FileRow | null): FileRow[] {
  return [...selected].flatMap((id) => {
    const file = fileOf(id);
    return file ? [file] : [];
  });
}

/** New files the open tree doesn't show as a row: then "Alle 28 neuen Unterlagen" leads it. */
export function hiddenNew(rows: readonly TreeRow[], files: readonly Pick<FileRow, "id">[]): boolean {
  const shown = new Set(rows.flatMap((row) => (row.kind === "file" ? [row.file.id] : [])));
  return files.some((file) => !shown.has(file.id));
}
