/**
 * What a folder holds as nodes of the module page's Unterlagen tree (Philip, 06.12.: students who only know ILIAS find their
 * files where ILIAS has them). ILIAS's order, with the app's own help kept: the course's sessions are one node "Sitzungen" at the
 * place of the first (a semester has fourteen), a numbered series of folders stands latest first (`latestFirst`), folders of
 * solutions after the sheets they solve (`solutionsLast`), and what a student rarely needs is the last node, "Weiteres"
 * (`folderKinds`' rare kinds: places one visits now and then, folders with nothing in them, files ILIAS no longer lists). Nothing
 * is dropped: a folder ILIAS showed unexpectedly, one not read yet and an empty one say so as a note.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { FileRow, FolderContents, FolderRow, ItemEntry } from "../../state/documents";
import { hasRare, type RareKinds } from "./folderKinds";
import { emptyFolder, folderLayout, holdsSolutions, latestFirst, showsNothing, type InnerOf } from "./folderLayout";

export type TreeNote = "unreadable" | "pending" | "empty";

export type TreeChild =
  /** What the teacher wrote on the folder's own page, as ILIAS shows it on top. */
  | { kind: "page"; folderId: string }
  | { kind: "note"; note: TreeNote; url: string | null }
  | { kind: "folder"; folder: FolderRow }
  /** Every session folder of the folder, in ILIAS order; it opens to the ones that matter now (`sessionNodes`). */
  | { kind: "sessions"; folders: FolderRow[] }
  | { kind: "file"; file: FileRow }
  | { kind: "item"; item: ItemEntry }
  | { kind: "rare"; rare: RareKinds };

/** The folder's contents as `folderLayout` and `documents.folder` give them. */
export type TreeContents = Pick<
  FolderContents,
  "folder" | "order" | "folders" | "files" | "items" | "page" | "pageChange"
>;

/** A folder's children in the tree; `page`: whether its own page text is a node (the module's own is the Kursseite instead). */
export function treeChildren(contents: TreeContents, today: IsoDate, innerOf: InnerOf, page = true): TreeChild[] {
  const { folder } = contents;
  const head: TreeChild[] = [];
  if (folder.unreadable) head.push({ kind: "note", note: "unreadable", url: folder.iliasUrl });
  // A page emptied since it was seen keeps its row until then: it is counted, and the row shows what went.
  if (page && (contents.page.length || contents.pageChange)) head.push({ kind: "page", folderId: folder.id });
  if (showsNothing(contents)) {
    if (!folder.unreadable)
      head.push({ kind: "note", note: folder.pending ? "pending" : "empty", url: folder.iliasUrl });
    return head;
  }
  const layout = folderLayout(contents, today, innerOf);
  const folders = new Map(contents.folders.map((one) => [one.id, one]));
  const files = new Map(contents.files.map((one) => [one.id, one]));
  const items = new Map(contents.items.map((one) => [one.id, one]));
  const rare: RareKinds = { places: layout.places, empty: [], removed: [] };
  const sessions: FolderRow[] = [];
  const body: TreeChild[] = [];
  const addSessions = (list: readonly FolderRow[]) => {
    if (!sessions.length) body.push({ kind: "sessions", folders: sessions });
    sessions.push(...list);
  };
  for (const part of layout.list) {
    if (part.kind === "folded") {
      if (part.fold === "empty") rare.empty.push(...part.folders);
      else addSessions(part.folders);
      continue;
    }
    const { entry } = part;
    const row = entry.kind === "folder" ? folders.get(entry.id) : undefined;
    const file = entry.kind === "file" ? files.get(entry.id) : undefined;
    const item = entry.kind === "item" ? items.get(entry.id) : undefined;
    if (row?.session) addSessions([row]);
    else if (row && emptyFolder(row, innerOf)) rare.empty.push(row);
    else if (row) body.push({ kind: "folder", folder: row });
    else if (file?.removedInIlias) rare.removed.push(file);
    else if (file) body.push({ kind: "file", file });
    else if (item) body.push({ kind: "item", item });
  }
  // The folded runs and the rows came in ILIAS's order, which is the sessions' too only per run: by date, as their page lists them.
  sessions.sort((a, b) => (sessionStart(a) < sessionStart(b) ? -1 : sessionStart(a) > sessionStart(b) ? 1 : 0));
  return [...head, ...ordered(body), ...(hasRare(rare) ? [{ kind: "rare" as const, rare }] : [])];
}

const sessionStart = (folder: FolderRow) =>
  `${folder.session?.date ?? ""} ${String(folder.session?.startMinute ?? 0).padStart(4, "0")}`;

const label = (child: TreeChild) => (child.kind === "folder" ? child.folder.title : undefined);

/**
 * The app's help inside ILIAS's order: each run of folders side by side with a numbered series latest first ("Übungsblatt 07"
 * before "06", `latestFirst`), and the folders of solutions after the last folder or file they don't solve (`solutionsLast`),
 * before the material that opens ILIAS.
 */
export function ordered(children: readonly TreeChild[]): TreeChild[] {
  const runs: TreeChild[][] = [];
  for (const child of children) {
    const last = runs[runs.length - 1];
    if (child.kind === "folder" && last?.[0]?.kind === "folder") last.push(child);
    else runs.push([child]);
  }
  const turned = runs.flatMap((run) =>
    run[0]?.kind === "folder"
      ? latestFirst(run.map((child) => ({ child, label: label(child) }))).map(({ child }) => child)
      : run,
  );
  const solves = turned.filter((child) => holdsSolutions(label(child)));
  if (!solves.length) return turned;
  const rest = turned.filter((child) => !holdsSolutions(label(child)));
  const after = rest.reduce(
    (at, child, index) => (child.kind === "folder" || child.kind === "file" ? index + 1 : at),
    0,
  );
  return [...rest.slice(0, after), ...solves, ...rest.slice(after)];
}
