/**
 * A course's new files for the lists that name them: which stand first where only a few fit (`readingFirst`), and by which
 * folder of the course they lie on the page that lists them all (`newFilesByFolder`).
 */
import type { FileRow, FolderContents, FolderRow } from "../../state/documents";
import { count } from "../../ui/text";
import { inlineFolder } from "./folderLayout";
import { fileSymbol } from "./folderText";

/** What a student reads: a sheet, its solution, slides, a script. Data, code, recordings and pictures come with them. */
const READING: ReadonlySet<string> = new Set(["doc.text", "rectangle.on.rectangle", "doc.richtext"]);
const reads = (file: Pick<FileRow, "extension">) => READING.has(fileSymbol(file.extension));

/**
 * New files with what a student reads first, each kind newest first, and of one day the later of a numbered series first
 * ("Übungsblatt 07" before "Übungsblatt 06"): of 28 new files the three shown were a lab's recording, its survey data and a
 * notebook, and the two new exercise sheets stood behind "22 weitere" (module page declutter, round 2).
 */
export function readingFirst<F extends Pick<FileRow, "extension" | "modifiedOn" | "title">>(files: readonly F[]): F[] {
  const newest = (list: F[]) =>
    list.sort(
      (a, b) =>
        (b.modifiedOn ?? "").localeCompare(a.modifiedOn ?? "") ||
        b.title.localeCompare(a.title, "de", { numeric: true }),
    );
  return [...newest(files.filter(reads)), ...newest(files.filter((file) => !reads(file)))];
}

/**
 * The new files a news list names as rows, what a student reads first (`readingFirst`): `room` rows, or all of them without a
 * limit (null). `all`: what its last row counts when files are left over, every new file of the course (`total`), which is
 * what the page that row opens lists and what the "neu" on the course's rows add up to; null when every file is a row. As "22
 * weitere neue Unterlagen" it counted the files the course's page doesn't show less the three rows: of 28 new files, three on
 * the page and eight in a new folder with a row of its own, it said 22, which no sum on the page gave (round 2's judges).
 */
export function newsFileRows<F extends Pick<FileRow, "extension" | "modifiedOn" | "title">>(
  files: readonly F[],
  room: number | null,
  total: number,
): { direct: F[]; all: number | null } {
  const ranked = readingFirst(files);
  const direct = room === null ? ranked : ranked.slice(0, room);
  return { direct, all: direct.length < ranked.length ? Math.max(total, ranked.length) : null };
}

/** The row that opens all new files of a course: "Alle 28 neuen Unterlagen"; a single one has no "alle". */
export const allNewTitle = (files: number): string =>
  files === 1 ? "1 neue Unterlage" : `Alle ${files} neuen Unterlagen`;

/**
 * Under `allNewTitle` on the module page, what the rest of the badge on "Unterlagen" counts: `news` counts everything new, the
 * row only files, and "Unterlagen 4" stood over "Alle 2 neuen Unterlagen" without a word (reviews, 22.12.).
 */
export function otherNews(news: number, files: number): string | undefined {
  return news > files ? `dazu ${count(news - files, "andere Neuerung", "andere Neuerungen")} in der Liste` : undefined;
}

/** What the walk reads of a folder: itself, its folders and its files. */
export type FolderTree = Pick<FolderContents, "folder" | "folders" | "files">;

/** A folder for `newFilesByFolder`: also what decides whether its parent's page shows it by its files (`inlineFolder`). */
export type FolderNews = FolderTree & Pick<FolderContents, "items" | "page">;

interface NewFilesGroup<F> {
  /** The folder whose page shows the files (a course's folder, or one below it with a row of its own); null for the course's own. */
  folder: FolderRow | null;
  files: F[];
}

/**
 * A folder's new files with those of one folder below it together (a sheet with its data), the folder with the newest file
 * first and of one day the later of a numbered series ("Übungsblatt 07" before "Übungsblatt 06"), what a student reads first
 * in each. Ranked across the whole folder, the sheets stood apart from their data and the solutions between them (round 3).
 */
function together<F extends Pick<FileRow, "id" | "extension" | "modifiedOn" | "title">>(
  files: readonly F[],
  leafOf: (file: F) => FolderRow | undefined,
): F[] {
  const buckets = new Map<string, { title: string; files: F[] }>();
  for (const file of files) {
    const leaf = leafOf(file);
    const bucket = buckets.get(leaf?.id ?? "") ?? { title: leaf?.title ?? "", files: [] };
    bucket.files.push(file);
    buckets.set(leaf?.id ?? "", bucket);
  }
  const newest = (list: readonly F[]) =>
    list.reduce((latest, file) => ((file.modifiedOn ?? "") > latest ? (file.modifiedOn ?? "") : latest), "");
  return [...buckets.values()]
    .sort(
      (a, b) =>
        newest(b.files).localeCompare(newest(a.files)) || b.title.localeCompare(a.title, "de", { numeric: true }),
    )
    .flatMap((bucket) => readingFirst(bucket.files));
}

/**
 * New files by the folder whose page shows them, as the folder pages do: each folder of the course (`top`), and below it each
 * subfolder its parent's page shows as a row; one its parent shows by its files (`inlineFolder`: a sheet with its data) stays
 * in its parent's group. The real-size course's new "R Lab 5", a row on its folder's page and in "Neu und geändert", stood as
 * eight files in the card of "Codes/Skripte/Daten/…" (final review). The course's own files first, then one group per folder,
 * the folders with something to read (sheets, slides) before those with only recordings, data or code, each kind in ILIAS's
 * order, a subfolder after its parent: eleven videos filled a phone's first screen before the two new sheets (round 3). Inside
 * a group the files of one folder stay together (`together`). A file no folder lists stays with the course's own, so none is
 * dropped.
 */
export function newFilesByFolder<F extends Pick<FileRow, "id" | "extension" | "modifiedOn" | "title">>(
  files: readonly F[],
  top: FolderNews | null,
  folderOf: (id: string) => FolderNews | null,
): NewFilesGroup<F>[] {
  const place = new Map<string, FolderRow>();
  const leaf = new Map<string, FolderRow>();
  const order: FolderRow[] = [];
  const seen = new Set([top?.folder.id ?? ""]);
  const visit = (row: FolderRow, contents: FolderNews | null, under: FolderRow): void => {
    if (!contents || seen.has(contents.folder.id)) return;
    seen.add(contents.folder.id);
    if (under === row) order.push(row);
    for (const file of contents.files) {
      place.set(file.id, under);
      leaf.set(file.id, contents.folder);
    }
    for (const folder of contents.folders) {
      const inner = folderOf(folder.id);
      visit(folder, inner, inlineFolder(folder, inner) ? under : folder);
    }
  };
  for (const folder of top?.folders ?? []) visit(folder, folderOf(folder.id), folder);
  const own = files.filter((file) => !place.has(file.id));
  const inFolders: NewFilesGroup<F>[] = [];
  for (const folder of order) {
    const inside = files.filter((file) => place.get(file.id) === folder);
    if (inside.length) inFolders.push({ folder, files: together(inside, (file) => leaf.get(file.id)) });
  }
  const toRead = (group: NewFilesGroup<F>) => group.files.some(reads);
  return [
    ...(own.length ? [{ folder: null, files: readingFirst(own) }] : []),
    ...inFolders.filter(toRead),
    ...inFolders.filter((group) => !toRead(group)),
  ];
}
