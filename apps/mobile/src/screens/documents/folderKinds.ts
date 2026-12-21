/**
 * A folder's contents by kind (module page redesign, 30.11.: in one list of ILIAS's order the five folders a student comes for
 * stood between seven session rows): the course's sessions, its other folders and files, the material that opens ILIAS, and
 * what a student rarely needs (`rare`; Philip, 30.11.: "Stuff that's Never needed needs to be hidden in Info section or sth").
 * The module page's Unterlagen and every folder screen share it. Each keeps ILIAS's order inside it; nothing is dropped. The
 * folders stand before the files: a course's folders are how a student gets to its sheets, slides and videos, and after six
 * loose files they were the list's last rows (module page declutter, round 2).
 */
import type { FileRow, FolderContents, FolderRow, ItemEntry } from "../../state/documents";
import { emptyFolder, type FolderLayout, type InnerOf, type KindGroup, type ListPart } from "./folderLayout";

/** What the list folds into its last row, "Weiteres": each one tap away, and nothing new among it goes unmarked. */
export interface RareKinds {
  /** Places a student visits now and then (`folderLayout`): groups to join, forums, tools. */
  places: KindGroup[];
  /** Folders with nothing to open in them and nothing new about them: empty ones, and ones that hold only a line of text (`emptyFolder`). */
  empty: FolderRow[];
  /** Files ILIAS no longer lists; the copy on the device stays. */
  removed: FileRow[];
}

export interface FolderKinds {
  /** Every session folder, in ILIAS order: tiles, of which `SessionTiles` shows the ones around this week. */
  sessions: FolderRow[];
  /** The other folders, then the files, each in ILIAS order (`FolderList`). */
  shelf: ListPart[];
  /** What the shelf's label names: "Ordner", "Dateien" or both; null when the shelf is empty. */
  shelfLabel: "Ordner" | "Dateien" | "Ordner und Dateien" | null;
  /** Material that opens ILIAS (tests, links, exercises), in ILIAS order, after the shelf. */
  items: ItemEntry[];
  rare: RareKinds;
}

export function folderKinds(
  contents: Pick<FolderContents, "folders" | "files" | "items">,
  layout: FolderLayout,
  innerOf: InnerOf = () => null,
): FolderKinds {
  const folders = new Map(contents.folders.map((folder) => [folder.id, folder]));
  const files = new Map(contents.files.map((file) => [file.id, file]));
  const items = new Map(contents.items.map((item) => [item.id, item]));
  const kinds: FolderKinds = {
    sessions: [],
    shelf: [],
    shelfLabel: null,
    items: [],
    rare: { places: layout.places, empty: [], removed: [] },
  };
  const shelfFolders: ListPart[] = [];
  const shelfFiles: ListPart[] = [];
  for (const part of layout.list) {
    if (part.kind === "folded") {
      if (part.fold === "empty") kinds.rare.empty.push(...part.folders);
      else kinds.sessions.push(...part.folders);
      continue;
    }
    const { entry } = part;
    const folder = entry.kind === "folder" ? folders.get(entry.id) : undefined;
    const file = entry.kind === "file" ? files.get(entry.id) : undefined;
    const item = entry.kind === "item" ? items.get(entry.id) : undefined;
    if (folder?.session) kinds.sessions.push(folder);
    else if (folder && emptyFolder(folder, innerOf)) kinds.rare.empty.push(folder);
    else if (file?.removedInIlias) kinds.rare.removed.push(file);
    else if (item) kinds.items.push(item);
    else if (entry.kind !== "item") {
      (entry.kind === "folder" ? shelfFolders : shelfFiles).push(part);
    }
  }
  kinds.shelf = [...shelfFolders, ...shelfFiles];
  kinds.shelfLabel = shelfName(shelfFolders.length > 0, shelfFiles.length > 0);
  return kinds;
}

/** What a group of a folder's own rows is called by what it holds: "Ordner", "Dateien" or both; null when it holds neither. */
export function shelfName(folders: boolean, files: boolean): FolderKinds["shelfLabel"] {
  return folders && files ? "Ordner und Dateien" : folders ? "Ordner" : files ? "Dateien" : null;
}

/** Whether anything is folded into "Weiteres". */
export function hasRare(rare: RareKinds): boolean {
  return rare.places.length + rare.empty.length + rare.removed.length > 0;
}
