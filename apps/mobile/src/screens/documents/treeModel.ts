/**
 * The module page's Unterlagen as one tree (Philip, 06.12.): the Kursseite on top as ILIAS has it, then the course's folders in
 * ILIAS's order (`treeChildren`), each opening in place. What is new or changed is tinted where it lies (no list "Neu und
 * geändert" any more), with "n neu" behind its folder, and a row "Alle 28 neuen Unterlagen" leads the tree while any new file
 * isn't in sight. Folders open only when the student taps them, never because something new came (Philip, 14.12.: the tree
 * unfolding itself for new documents was unwelcome). Pure functions over the snapshot's folders: `flattenTree` makes the rows
 * the view draws.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { FileRow, FolderContents, FolderRow, ItemEntry } from "../../state/documents";
import type { RareKinds } from "./folderKinds";
import { sessionCells, sessionShelf } from "./sessionCells";
import { treeChildren, type TreeChild, type TreeNote } from "./treeChildren";

export type InnerContents = (id: string) => FolderContents | null;

/** Something new below the folder, or changed in it: new files, new versions, new ILIAS objects, edited texts. */
export function holdsNew(
  folder: Pick<FolderRow, "newCount" | "newVersionCount" | "newItemCount" | "textChangeCount">,
): boolean {
  return folder.newCount + folder.newVersionCount + folder.newItemCount + folder.textChangeCount > 0;
}

/** A folder's row is tinted: something new in it, or the folder itself new or its description edited. */
export const freshFolder = (folder: FolderRow) => holdsNew(folder) || folder.change !== null;

/**
 * What "Unterlagen" counts on the module page's switch: what is tinted inside, from the module folder's own counts (new files
 * and versions, new ILIAS objects, edited texts, the Kursseite's among them).
 */
export const newCount = (
  module: Pick<FolderRow, "newCount" | "newVersionCount" | "newItemCount" | "textChangeCount">,
) => module.newCount + module.newVersionCount + module.newItemCount + module.textChangeCount;

/**
 * The sessions "Sitzungen" opens to: the one whose Unterlagen a student opens now (`sessionShelf`) and every one with something
 * new or changed, by date; `all` counts them for "Alle 14 Sitzungen" when some are left out, else null.
 */
export function sessionNodes(
  folders: readonly FolderRow[],
  today: IsoDate,
): { shown: FolderRow[]; all: number | null } {
  const cells = sessionCells(folders, today);
  const shelf = sessionShelf(cells, today);
  const shown = cells
    .filter((cell) => shelf.rows.includes(cell) || freshFolder(cell.folder))
    .map((cell) => cell.folder);
  return { shown, all: shown.length < cells.length ? cells.length : null };
}

export type TreeRow = { key: string; depth: number } & (
  | { kind: "allNew"; count: number }
  /** The course's own page (several courses: all of them), what ILIAS shows above the folders. */
  | { kind: "coursePage" }
  | { kind: "page"; folderId: string }
  | { kind: "note"; note: TreeNote; url: string | null }
  /**
   * `seen`: the folder's own change ("neu", an edited description) while it stands open: open, it shows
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
  return inner
    ? treeChildren(inner, input.today, input.innerOf)
    : [{ kind: "note", note: folder.pending ? "pending" : "empty", url: folder.iliasUrl }];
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
export const seenChanges = (rows: readonly TreeRow[]) =>
  rows.flatMap((row) => (row.kind === "folder" && row.seen ? [row.seen] : []));

function rowOf(child: TreeChild, depth: number, parentId: string, isOpen: (key: string) => boolean): TreeRow {
  switch (child.kind) {
    case "page":
      return { key: `page:${child.folderId}`, depth, kind: "page", folderId: child.folderId };
    case "note":
      return { key: `note:${parentId}`, depth, kind: "note", note: child.note, url: child.url };
    case "folder":
      return folderRow(child.folder, depth, isOpen(folderKey(child.folder.id)));
    case "sessions":
      return {
        key: sessionsKey(parentId),
        depth,
        kind: "sessions",
        folders: child.folders,
        open: isOpen(sessionsKey(parentId)),
        parentId,
        fixed: false,
      };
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
    return all === null
      ? rows
      : [
          ...rows,
          { key: `allSessions:${row.parentId}`, depth, kind: "allSessions", parentId: row.parentId, count: all },
        ];
  }
  if (row.kind !== "folder") return [];
  return childrenOf(input, row.folder).map((child) => rowOf(child, depth, row.folder.id, isOpen));
}

/** The root's rows: the Kursseite, the module's own folder's children, its own files before "Weiteres". */
function rootRows(input: TreeInput, isOpen: (key: string) => boolean): TreeRow[] {
  const id = input.root.folder.id;
  const rows = treeChildren(input.root, input.today, input.innerOf, !input.coursePage).map((child) =>
    rowOf(child, 0, id, isOpen),
  );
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
