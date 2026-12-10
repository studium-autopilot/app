import { describe, expect, it } from "vitest";
import type { FileRow, FolderRow } from "../../state/documents";
import { newFilesByFolder, newsFileRows, readingFirst, type FolderNews } from "./newFiles";

const file = (id: string, extension = "pdf", modifiedOn: string | null = null) => ({ id, title: id, extension, modifiedOn }) as FileRow;
const folder = (id: string) => ({ id, title: id }) as FolderRow;
const tree = (id: string, folders: string[], files: FileRow[]): FolderNews => ({ folder: folder(id), folders: folders.map(folder), files, items: [], page: [] });

describe("readingFirst", () => {
  it("puts what a student reads before data, code and recordings", () => {
    const day = "2026-11-29";
    const files = [file("Aufzeichnung", "mp4", day), file("umfrage", "csv", day), file("Übungsblatt 07", "pdf", day), file("Lab5.nb", "html", day), file("Folien", "pptx", day)];
    expect(readingFirst(files).map((f) => f.id)).toEqual(["Übungsblatt 07", "Folien", "umfrage", "Lab5.nb", "Aufzeichnung"]);
  });

  it("puts the newest first inside each kind, of one day the later of a series, one without a date last", () => {
    const files = [file("Lösung 04", "pdf", "2026-11-28"), file("alt", "pdf"), file("Blatt 6", "pdf", "2026-11-29"), file("Blatt 10", "pdf", "2026-11-29"), file("Daten", "csv", "2026-11-30")];
    expect(readingFirst(files).map((f) => f.id)).toEqual(["Blatt 10", "Blatt 6", "Lösung 04", "alt", "Daten"]);
    expect(readingFirst([])).toEqual([]);
  });
});

describe("newsFileRows", () => {
  const day = "2026-11-29";
  const files = [file("Aufzeichnung", "mp4", day), file("Blatt 6", "pdf", day), file("umfrage", "csv", day), file("Blatt 7", "pdf", day), file("Lösung 5", "pdf", "2026-11-28")];

  it("names as many rows as there is room for, what a student reads first", () => {
    expect(newsFileRows(files, 3, 5).direct.map((f) => f.id)).toEqual(["Blatt 7", "Blatt 6", "Lösung 5"]);
    expect(newsFileRows(files, 5, 5).direct).toHaveLength(5);
  });

  it("names every file without a limit", () => {
    expect(newsFileRows(files, null, 5).direct).toHaveLength(5);
    expect(newsFileRows([], 3, 0).direct).toEqual([]);
  });

  // Round 2's judges: "22 weitere neue Unterlagen" under four rows, with 28 new on the page. Of the real-size course's 28 new
  // files three are rows of its Unterlagen, so the news list gets 25, and eight of those lie in a new folder with its own row.
  it("counts, behind its last row, every new file of the course: what the page it opens lists", () => {
    const offPage = Array.from({ length: 25 }, (_, n) => file(`Datei ${n}`, "pdf", day));
    expect(newsFileRows(offPage, 3, 28).all).toBe(28);
    expect(newsFileRows(offPage, 3, 28).direct).toHaveLength(3);
  });

  it("counts nothing when every file is a row, and never fewer than it was given", () => {
    expect(newsFileRows(files, 5, 9).all).toBeNull();
    expect(newsFileRows(files, null, 9).all).toBeNull();
    expect(newsFileRows(files, 3, 0).all).toBe(5);
  });
});

describe("newFilesByFolder", () => {
  // The course holds a loose file, the sheets (a folder per sheet) and the videos.
  const sheets = [file("Blatt 7"), file("Daten 7", "csv")];
  const trees = new Map<string, FolderNews>([
    ["Übungsblätter", tree("Übungsblätter", ["Blatt 06", "Blatt 07"], [])],
    ["Blatt 06", tree("Blatt 06", [], [file("Blatt 6")])],
    ["Blatt 07", tree("Blatt 07", [], sheets)],
    ["Lehrvideos", tree("Lehrvideos", [], [file("Video 29", "mp4")])],
  ]);
  const top = tree("module:S110", ["Lehrvideos", "Übungsblätter"], [file("Fragen")]);
  const folderOf = (id: string) => trees.get(id) ?? null;
  const shape = (files: FileRow[]) => newFilesByFolder(files, top, folderOf).map((group) => [group.folder?.id ?? null, group.files.map((f) => f.id)]);

  it("groups by the course's folder a file lies in or below: the course's own files, then the folders with something to read, then the others", () => {
    expect(shape([file("Video 29", "mp4"), file("Daten 7", "csv"), file("Blatt 7"), file("Blatt 6"), file("Fragen")])).toEqual([
      [null, ["Fragen"]],
      ["Übungsblätter", ["Blatt 7", "Daten 7", "Blatt 6"]],
      ["Lehrvideos", ["Video 29"]],
    ]);
  });

  it("keeps ILIAS's order among folders of one kind, and a sheet's files together, the folder with the newest file first", () => {
    const more = new Map(trees);
    more.set("Folien", tree("Folien", [], [file("Folien 8", "pdf", "2026-11-30")]));
    more.set("Blatt 06", tree("Blatt 06", [], [file("Blatt 6", "pdf", "2026-11-29"), file("Lösung 6", "pdf", "2026-11-30")]));
    more.set("Blatt 07", tree("Blatt 07", [], [file("Blatt 7", "pdf", "2026-11-29"), file("Daten 7", "csv", "2026-11-29")]));
    const course = tree("module:S110", ["Lehrvideos", "Übungsblätter", "Folien"], []);
    const fresh = [...["Blatt 06", "Blatt 07", "Folien", "Lehrvideos"].flatMap((id) => more.get(id)?.files ?? [])];
    expect(newFilesByFolder(fresh, course, (id) => more.get(id) ?? null).map((group) => [group.folder?.id, group.files.map((f) => f.id)])).toEqual([
      ["Übungsblätter", ["Lösung 6", "Blatt 6", "Blatt 7", "Daten 7"]],
      ["Folien", ["Folien 8"]],
      ["Lehrvideos", ["Video 29"]],
    ]);
  });

  it("leaves out a folder without new files and keeps a file no folder lists", () => {
    expect(shape([file("Blatt 7"), file("unbekannt")])).toEqual([
      [null, ["unbekannt"]],
      ["Übungsblätter", ["Blatt 7"]],
    ]);
    expect(newFilesByFolder([file("x")], null, folderOf).map((group) => group.folder)).toEqual([null]);
    expect(shape([])).toEqual([]);
  });

  // Final review: the real-size course's new "R Lab 5" (a row on its folder's page and in "Neu und geändert") stood as eight
  // files in the card of "Codes/Skripte/Daten/…". A subfolder its parent's page shows as a row gets a card under that row; one it
  // shows by its files (a sheet with its data) stays in its parent's card.
  it("gives a subfolder its parent's page shows as a row a group of its own, after its parent", () => {
    const lab = { ...folder("R Lab 5"), change: { id: "new:R Lab 5", kind: "new" } } as FolderRow;
    const labs = new Map<string, FolderNews>([
      // "R Lab 4" holds few files and nothing else: its parent's page shows its files. "Große" holds more than fit there.
      ["Codes", { ...tree("Codes", [], [file("Lab4", "rmd")]), folders: [folder("R Lab 4"), lab, folder("Große")] }],
      ["R Lab 4", tree("R Lab 4", [], [file("Lab4 alt", "rmd")])],
      ["R Lab 5", tree("R Lab 5", [], [file("Lab5", "rmd"), file("umfrage_lab5", "csv")])],
      ["Große", tree("Große", [], Array.from({ length: 9 }, (_, n) => file(`Teil ${n}`, "rmd")))],
      ...trees,
    ]);
    const course = tree("module:S110", ["Übungsblätter", "Codes"], []);
    const fresh = [file("Lab5", "rmd"), file("umfrage_lab5", "csv"), file("Lab4 alt", "rmd"), file("Teil 0", "rmd"), file("Blatt 7"), file("Lab4", "rmd")];
    expect(newFilesByFolder(fresh, course, (id) => labs.get(id) ?? null).map((group) => [group.folder?.id, group.files.map((f) => f.id)])).toEqual([
      ["Übungsblätter", ["Blatt 7"]],
      ["Codes", ["Lab4 alt", "Lab4"]],
      ["R Lab 5", ["umfrage_lab5", "Lab5"]],
      ["Große", ["Teil 0"]],
    ]);
  });

  it("ends at a folder that lists itself", () => {
    const loop = new Map<string, FolderNews>([["a", tree("a", ["a"], [file("in a")])]]);
    const groups = newFilesByFolder([file("in a")], tree("top", ["a"], []), (id) => loop.get(id) ?? null);
    expect(groups.map((group) => [group.folder?.id, group.files.length])).toEqual([["a", 1]]);
  });
});
