/**
 * "In S100 suchen" over the module page's tree: the rows whose title holds every word typed, folded as the document search
 * folds them (`foldForSearch`: "ubung" finds "Übung"), each under the folders that lead to it, which stand open; every session,
 * not only those "Sitzungen" shows, and what "Weiteres" holds. A folder found by its own name stands closed and opens in place to
 * all it holds. Titles only: the page text of the PDFs is the search of Studium's magnifier.
 */
import { foldForSearch } from "@studium-autopilot/core";
import type { FolderRow } from "../../state/documents";
import { folderKey, folderRow, rowsInside, sessionsKey, type TreeInput, type TreeRow } from "./treeModel";
import { treeChildren, type TreeChild } from "./treeChildren";

/** The words typed, folded; none when nothing but spaces and signs was. */
export function searchWords(query: string): string[] {
  return foldForSearch(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "");
}

const holdsAll = (title: string, words: readonly string[]) => {
  const folded = foldForSearch(title);
  return words.every((word) => folded.includes(word));
};

/** The rows found for `query` in tree order, with what a found folder opened by hand shows (`isOpen`). */
export function searchTree(input: TreeInput, query: string, isOpen: (key: string) => boolean): TreeRow[] {
  const words = searchWords(query);
  if (!words.length) return [];
  const below = (row: TreeRow): TreeRow[] => {
    if (!((row.kind === "folder" || row.kind === "sessions") && row.open)) return [];
    return rowsInside(input, row, isOpen).flatMap((inner) => [inner, ...below(inner)]);
  };
  const folderRows = (folder: FolderRow, depth: number, viaSessions: boolean): TreeRow[] => {
    const inner = input.innerOf(folder.id);
    const inside = inner ? walk(treeChildren(inner, input.today, input.innerOf, false), depth + 1, folder.id) : [];
    const key = folderKey(folder.id);
    // On the way to what was found: open for the search, not by the student, so its own change stays, and a tap can't close it.
    if (inside.length) return [{ key, depth, kind: "folder", folder, open: true, seen: null, fixed: true }, ...inside];
    if (!holdsAll(folder.title, words) && !(viaSessions && folder.session && holdsAll(folder.session.topic, words)))
      return [];
    const row = folderRow(folder, depth, isOpen(key));
    return [row, ...below(row)];
  };
  const walk = (children: readonly TreeChild[], depth: number, parentId: string): TreeRow[] =>
    children.flatMap((child): TreeRow[] => {
      switch (child.kind) {
        case "folder":
          return folderRows(child.folder, depth, false);
        case "sessions": {
          const inside = child.folders.flatMap((folder) => folderRows(folder, depth + 1, true));
          return inside.length
            ? [
                {
                  key: sessionsKey(parentId),
                  depth,
                  kind: "sessions",
                  folders: child.folders,
                  open: true,
                  parentId,
                  fixed: true,
                },
                ...inside,
              ]
            : [];
        }
        case "file":
          return holdsAll(child.file.title, words)
            ? [{ key: `file:${child.file.id}`, depth, kind: "file", file: child.file }]
            : [];
        case "item":
          return holdsAll(child.item.title, words)
            ? [{ key: `item:${child.item.id}`, depth, kind: "item", item: child.item }]
            : [];
        case "rare":
          return [
            ...child.rare.places
              .flatMap((group) => group.items)
              .flatMap((item): TreeRow[] =>
                holdsAll(item.title, words) ? [{ key: `item:${item.id}`, depth, kind: "item", item }] : [],
              ),
            ...child.rare.empty.flatMap((folder) => folderRows(folder, depth, false)),
            ...child.rare.removed.flatMap((file): TreeRow[] =>
              holdsAll(file.title, words) ? [{ key: `file:${file.id}`, depth, kind: "file", file }] : [],
            ),
          ];
        case "page":
        case "note":
          return [];
      }
    });
  return walk(treeChildren(input.root, input.today, input.innerOf, false), 0, input.root.folder.id);
}
