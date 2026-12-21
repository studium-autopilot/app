import { describe, expect, it } from "vitest";
import { removeDownloads } from "./localFiles";
import { ownFilePath, ownFiles } from "./ownFiles";
import {
  B110_FOLDER,
  createHarness,
  documentFiles,
  membershipsPage,
  oneCourse,
  pdf,
  serve,
  type Harness,
  type PageItem,
} from "./testing";

const file = (ref: string, title: string, date = "12. Okt 2026, 09:31"): PageItem => ({
  ref,
  type: "file",
  title,
  props: ["pdf", "1.2 MB", date],
});
const deps = (h: Harness) => ({ store: h.store, fs: h.fs, catalog: h.catalog });

async function add(h: Harness, name: string, content: string): Promise<string> {
  const path = await ownFilePath(deps(h), "B110", name);
  h.fs.files.set(path, content);
  return path;
}

describe("student's own files", () => {
  it("lists non-ILIAS files with ILIAS folder titles and numbers colliding names", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien"), { ref: "1100", type: "fold", title: "Codes/Skripte: Lab" }]);
    serve(h, "1100", "fold", [file("1101", "Lab1")]);
    h.ilias.files.set("1001", pdf("Folien"));
    h.ilias.files.set("1101", pdf("Lab1"));
    await h.sync();

    expect(await add(h, "B110 Folien.pdf", "mine")).toBe(`${B110_FOLDER}/B110 Folien (2).pdf`);
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Folien.pdf`)).toBe(pdf("Folien"));
    h.fs.files.set(`${B110_FOLDER}/Codes-Skripte - Lab/Meine Lösung.Rmd`, "x");
    expect((await ownFiles(deps(h), "B110")).map((o) => [o.name, o.folderTitles])).toEqual([
      ["B110 Folien (2).pdf", []],
      ["Meine Lösung.Rmd", ["Codes/Skripte: Lab"]],
    ]);
  });

  it("sync, renames, multi-course splits and sign-out never overwrite, move or delete own files", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien")]);
    h.ilias.files.set("1001", pdf("Folien"));
    await h.sync();
    const own = new Map([
      [await add(h, "B110 Skript.pdf", "Mein Skript"), "Mein Skript"],
      [`${B110_FOLDER}/Altklausuren/Klausur 2024.pdf`, pdf("Klausur 2024")],
    ]);
    h.fs.files.set(`${B110_FOLDER}/Altklausuren/Klausur 2024.pdf`, pdf("Klausur 2024"));

    oneCourse(h, [file("1001", "Folien"), file("1002", "Skript")]);
    h.ilias.files.set("1002", pdf("Skript"));
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Skript.pdf`)).toBe("Mein Skript");
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Skript (2).pdf`)).toBe(pdf("Skript"));

    h.ilias.pages.set(
      "memberships",
      membershipsPage([
        { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" },
        { ref: "2000", type: "crs", title: "B110 Übung zur BWL" },
      ]),
    );
    serve(h, "2000", "crs", [file("2001", "Blatt 1")]);
    h.ilias.files.set("2001", pdf("Blatt 1"));
    h.clock.advance(2 * 3_600_000);
    await h.sync();

    await removeDownloads(h.store, h.fs);
    expect(documentFiles(h.fs)).toEqual([...own.keys()].sort());
    for (const [path, content] of own) expect(h.fs.files.get(path)).toBe(content);
  });
});
