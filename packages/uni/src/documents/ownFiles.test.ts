import { catalogModule } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { removeDownloads } from "./localFiles";
import { ownFilePath, ownFiles } from "./ownFiles";
import { markSeen } from "./queries";
import { syncDocuments } from "./sync";
import { B110_FOLDER, createHarness, documentFiles, membershipsPage, oneCourse, pdf, serve, type Harness, type PageItem } from "./testing";

const file = (ref: string, title: string, date = "12. Okt 2026, 09:31"): PageItem => ({ ref, type: "file", title, props: ["pdf", "1.2 MB", date] });
const deps = (h: Harness) => ({ store: h.store, fs: h.fs, catalog: h.catalog });

/** "Datei hinzufügen" on the module page: the picked file goes where `ownFilePath` says. */
async function add(h: Harness, name: string, content: string): Promise<string> {
  const path = await ownFilePath(deps(h), "B110", name);
  h.fs.files.set(path, content);
  return path;
}

async function later(h: Harness): Promise<void> {
  h.clock.advance(2 * 3_600_000);
  await h.sync();
}

describe("the student's own files", () => {
  it("are what isn't from ILIAS: added on the page or in the Files app, in a folder of the student's or of ILIAS", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien"), { ref: "1100", type: "fold", title: "Übungen" }]);
    serve(h, "1100", "fold", [file("1101", "Blatt 1")]);
    h.ilias.files.set("1001", pdf("Folien"));
    h.ilias.files.set("1101", pdf("Blatt 1"));
    await h.sync();
    const added = await add(h, "Altklausur WS25.pdf", pdf("Altklausur"));
    h.fs.files.set(`${B110_FOLDER}/Altklausuren/Klausur 2024.pdf`, pdf("Klausur 2024"));
    h.fs.files.set(`${B110_FOLDER}/Übungen/Meine Lösung.pdf`, pdf("Lösung"));
    expect(added).toBe(`${B110_FOLDER}/Altklausur WS25.pdf`);
    expect(await ownFiles(deps(h), "B110")).toEqual([
      { path: added, name: "Altklausur WS25.pdf", folder: "", folderTitles: [] },
      { path: `${B110_FOLDER}/Altklausuren/Klausur 2024.pdf`, name: "Klausur 2024.pdf", folder: "Altklausuren", folderTitles: ["Altklausuren"] },
      { path: `${B110_FOLDER}/Übungen/Meine Lösung.pdf`, name: "Meine Lösung.pdf", folder: "Übungen", folderTitles: ["Übungen"] },
    ]);
  });

  // Final review: the own files' page labelled a group "CODES-SKRIPTE-DATEN-… › R LAB 1", the name on disk of the folder that the
  // module page and the folder pages call "Codes/Skripte/Daten/…". A folder the sync made for ILIAS's keeps ILIAS's title; one the
  // student made, or below ILIAS's, keeps its name on disk.
  it("name a folder the sync made by its ILIAS title, and the student's folders by their names", async () => {
    const h = createHarness();
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Codes/Skripte: Lab" }]);
    serve(h, "1100", "fold", [{ ref: "1110", type: "fold", title: "R Lab 1" }]);
    serve(h, "1110", "fold", [file("1111", "Lab1")]);
    h.ilias.files.set("1111", pdf("Lab1"));
    await h.sync();
    const lab = `${B110_FOLDER}/Codes-Skripte - Lab/R Lab 1`;
    expect(documentFiles(h.fs)).toEqual([`${lab}/B110 Lab1.pdf`]);
    h.fs.files.set(`${lab}/Meine Lösung.Rmd`, "x");
    h.fs.files.set(`${lab}/Entwürfe/Lösung alt.Rmd`, "x");
    expect((await ownFiles(deps(h), "B110")).map((own) => [own.folder, own.folderTitles])).toEqual([
      ["Codes-Skripte - Lab/R Lab 1/Entwürfe", ["Codes/Skripte: Lab", "R Lab 1", "Entwürfe"]],
      ["Codes-Skripte - Lab/R Lab 1", ["Codes/Skripte: Lab", "R Lab 1"]],
    ]);
  });

  it("include a download the student annotated once its new version went next to it", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien")]);
    h.ilias.files.set("1001", pdf("Folien", "A"));
    await h.sync();
    await markSeen(h.store, ["1001"], h.clock);
    h.fs.edit(`${B110_FOLDER}/B110 Folien.pdf`, pdf("Folien", "A mit Notizen"));
    expect(await ownFiles(deps(h), "B110")).toEqual([]);
    oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", pdf("Folien", "B"));
    await later(h);
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/B110 Folien (neue Fassung).pdf`, `${B110_FOLDER}/B110 Folien.pdf`]);
    expect((await ownFiles(deps(h), "B110")).map((own) => own.name)).toEqual(["B110 Folien.pdf"]);
  });

  it("go to the module's folder before ILIAS has a course for it", async () => {
    const h = createHarness();
    const title = catalogModule(h.catalog, "B110")?.title;
    expect(`Documents/B110 ${title}`).toBe(B110_FOLDER);
    expect(await ownFilePath(deps(h), "B110", "Scan.pdf")).toBe(`${B110_FOLDER}/Scan.pdf`);
    expect(await ownFiles(deps(h), "B110")).toEqual([]);
  });
});

describe("a name the module's folder has already", () => {
  it("gets a number, never the place of an ILIAS file: downloaded, not downloaded yet, or only differing in case", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien"), { ref: "1002", type: "file", title: "Aufzeichnung", props: ["mp4", "80 MB", "12. Okt 2026, 09:31"] }]);
    h.ilias.files.set("1001", pdf("Folien"));
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/B110 Folien.pdf`]);
    expect(await add(h, "B110 Folien.pdf", pdf("Meine Folien"))).toBe(`${B110_FOLDER}/B110 Folien (2).pdf`);
    expect(await add(h, "B110 Aufzeichnung.MP4", "Meine Aufzeichnung")).toBe(`${B110_FOLDER}/B110 Aufzeichnung (2).mp4`);
    expect(await ownFilePath(deps(h), "B110", "b110 folien.pdf")).toBe(`${B110_FOLDER}/b110 folien (3).pdf`);
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Folien.pdf`)).toBe(pdf("Folien"));
  });

  it("gets a number when the student's own file has it, and loses what the disk can't take", async () => {
    const h = createHarness();
    expect(await add(h, "Klausur: 2024/25.pdf", "eins")).toBe(`${B110_FOLDER}/Klausur - 2024-25.pdf`);
    expect(await add(h, "Klausur: 2024/25.pdf", "zwei")).toBe(`${B110_FOLDER}/Klausur - 2024-25 (2).pdf`);
    expect(h.fs.files.get(`${B110_FOLDER}/Klausur - 2024-25.pdf`)).toBe("eins");
  });
});

describe("a sync never overwrites, moves or deletes a file the student added", () => {
  it("through new files and renames in ILIAS, a second course, the course leaving, and signing out", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien")]);
    h.ilias.files.set("1001", pdf("Folien"));
    await h.sync();
    const own = new Map([
      [await add(h, "Altklausur WS25.pdf", pdf("Altklausur")), pdf("Altklausur")],
      // Names ILIAS gives its next files: a new one and a rename.
      [await add(h, "B110 Skript.pdf", "Mein Skript"), "Mein Skript"],
      [await add(h, "B110 Zusammenfassung.pdf", "Meine Zusammenfassung"), "Meine Zusammenfassung"],
      [`${B110_FOLDER}/Altklausuren/Klausur 2024.pdf`, pdf("Klausur 2024")],
    ]);
    h.fs.files.set(`${B110_FOLDER}/Altklausuren/Klausur 2024.pdf`, pdf("Klausur 2024"));
    const kept = async () => {
      for (const [path, content] of own) expect(h.fs.files.get(path), path).toBe(content);
      expect((await ownFiles(deps(h), "B110")).map((file) => file.path).sort()).toEqual([...own.keys()].sort());
    };
    await kept();

    oneCourse(h, [file("1001", "Zusammenfassung", "13. Okt 2026, 10:00"), file("1002", "Skript")]);
    h.ilias.files.set("1001", pdf("Folien"));
    h.ilias.files.set("1002", pdf("Skript"));
    await later(h);
    await kept();
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/B110 Zusammenfassung (2).pdf`);
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Skript (2).pdf`)).toBe(pdf("Skript"));

    // A second course of the module: the first one's files move into its own subfolder, the student's stay.
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" },
      { ref: "2000", type: "crs", title: "B110 Übung zur BWL" },
    ]));
    serve(h, "2000", "crs", [file("2001", "Blatt 1")]);
    h.ilias.files.set("2001", pdf("Blatt 1"));
    await later(h);
    await kept();
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/B110 Einführung in die BWL/B110 Skript (2).pdf`);

    h.ilias.pages.set("memberships", membershipsPage([{ ref: "2000", type: "crs", title: "B110 Übung zur BWL" }]));
    await later(h);
    await kept();

    await removeDownloads(h.store, h.fs);
    expect(documentFiles(h.fs)).toEqual([...own.keys()].sort());
    await kept();
  });

  it("moves them along when the module's folder gets a new name, also from beside several courses", async () => {
    const h = createHarness();
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" },
      { ref: "2000", type: "crs", title: "B110 Übung zur BWL" },
    ]));
    serve(h, "1000", "crs", [file("1001", "Folien")]);
    serve(h, "2000", "crs", [file("2001", "Blatt 1")]);
    h.ilias.files.set("1001", pdf("Folien"));
    h.ilias.files.set("2001", pdf("Blatt 1"));
    await h.sync();
    await add(h, "Scan.pdf", "Scan");
    h.fs.files.set(`${B110_FOLDER}/Altklausuren/Klausur 2024.pdf`, "Klausur");
    // An update corrects the module's title in the catalog.
    const catalog = { ...h.catalog, modules: h.catalog.modules.map((module) => (module.code === "B110" ? { ...module, title: "Grundlagen der BWL" } : module)) };
    h.clock.advance(2 * 3_600_000);
    await syncDocuments({ client: h.client, store: h.store, fs: h.fs, pageTexts: h.pageTexts, clock: h.clock, catalog, budget: { ms: 600_000 } });
    const moved = "Documents/B110 Grundlagen der BWL";
    expect(documentFiles(h.fs)).toEqual([
      `${moved}/Altklausuren/Klausur 2024.pdf`,
      `${moved}/B110 Einführung in die BWL/B110 Folien.pdf`,
      `${moved}/B110 Übung zur BWL/B110 Blatt 1.pdf`,
      `${moved}/Scan.pdf`,
    ]);
    expect(h.fs.files.get(`${moved}/Scan.pdf`)).toBe("Scan");
    expect((await ownFiles({ ...deps(h), catalog }, "B110")).map((own) => own.path)).toEqual([`${moved}/Altklausuren/Klausur 2024.pdf`, `${moved}/Scan.pdf`]);
  });
});
