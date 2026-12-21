/**
 * What a course's week plan names in plain words ("Tutorium: Übungsblatt 7") found among the course's Unterlagen, so the name
 * opens the sheet (module page declutter, round 2: the week's most useful line named two sheets and led to neither). A name
 * counts only when exactly one file or one folder of the course carries it; a teacher's own link in the cell stays as it is.
 */
import type { LineRun } from "@studium-autopilot/uni";
import type { FileRow, FolderRow } from "../../state/documents";
import type { FolderTree } from "./newFiles";

/** A file or folder of the course a plain name stands for. */
export type NamedPlace = { kind: "file"; file: FileRow } | { kind: "folder"; folder: FolderRow };

/** A run of a week row's cell; `place` where its text names one of the course's Unterlagen. */
export type WeekRun = LineRun & { place?: NamedPlace };

/**
 * A name as it is compared: lower case, blanks as one, a number without its leading zeros ("Übungsblatt 07" is "Übungsblatt
 * 7"), no file type at its end.
 */
export function nameKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,4}$/, "")
    .replace(/\s+/g, " ")
    .replace(/\d+/g, (digits) => String(Number(digits)));
}

/**
 * The course's files and folders by name (`nameKey`), every folder below `top` included: a file where exactly one carries the
 * name (the sheet itself, one tap to it), else a folder where exactly one does. A name two files share stands for neither.
 */
export function placesByName(
  top: FolderTree | null,
  folderOf: (id: string) => FolderTree | null,
): Map<string, NamedPlace> {
  const files = new Map<string, FileRow[]>();
  const folders = new Map<string, FolderRow[]>();
  const add = <T>(map: Map<string, T[]>, key: string, value: T) => map.set(key, [...(map.get(key) ?? []), value]);
  const seen = new Set<string>();
  const visit = (contents: FolderTree | null): void => {
    if (!contents || seen.has(contents.folder.id)) return;
    seen.add(contents.folder.id);
    for (const file of contents.files) if (!file.removedInIlias) add(files, nameKey(file.title), file);
    for (const folder of contents.folders) {
      add(folders, nameKey(folder.title), folder);
      visit(folderOf(folder.id));
    }
  };
  visit(top);
  const places = new Map<string, NamedPlace>();
  for (const [key, [folder, ...more]] of folders)
    if (folder && !more.length) places.set(key, { kind: "folder", folder });
  for (const [key, [file, ...more]] of files) {
    if (file && !more.length) places.set(key, { kind: "file", file });
    // Two files of one name: the folder of that name, if any, would be a guess at which.
    else places.delete(key);
  }
  return places;
}

/**
 * A week row's cells with the names found: in a cell without a link of its own whose text (after its column's head, "Tutorium:
 * ") is one of `places`, that text becomes one run that opens the place. Everything else stays as it is.
 */
export function namedDetails(details: readonly LineRun[][], places: ReadonlyMap<string, NamedPlace>): WeekRun[][] {
  return details.map((runs): WeekRun[] => {
    const [first, ...rest] = runs;
    const headed = first !== undefined && first.target === null && /:\s$/.test(first.text) && rest.length > 0;
    const value = headed ? rest : runs;
    if (!value.length || value.some((run) => run.target !== null)) return runs;
    const text = value.map((run) => run.text).join("");
    const place = places.get(nameKey(text));
    return place ? [...(headed && first ? [first] : []), { text, target: null, place }] : runs;
  });
}
