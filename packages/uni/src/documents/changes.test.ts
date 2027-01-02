import { describe, expect, it } from "vitest";
import { markSeen } from "./queries";
import {
  B110_FOLDER,
  createHarness,
  documentFiles,
  fakeSha,
  membershipsPage,
  oneCourse,
  pdf,
  serve,
  viewNew,
  type Harness,
  type PageItem,
} from "./testing";

const HOUR = 3_600_000;
const file = (ref: string, title: string, date = "12. Okt 2026, 09:31", size = "1.2 MB"): PageItem => ({
  ref,
  type: "file",
  title,
  props: ["pdf", size, date],
});
const stateOf = (h: Harness, id: string) => h.store.dump().states.find((row) => row.id === id) ?? null;
const rowOf = (h: Harness, id: string) => h.store.dump().documents.find((row) => row.id === id);

describe("new versions and file preservation", () => {
  const V1 = pdf("Titel 1 / 3", "Inhalt A 2 / 3", "Inhalt B 3 / 3");
  const V2 = pdf("Titel 1 / 4", "Inhalt A 2 / 4", "Neue Folie 3 / 4", "Inhalt B geändert 4 / 4");

  async function seenV1(): Promise<Harness> {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien")]);
    h.ilias.files.set("1001", V1);
    await h.sync();
    await markSeen(h.store, ["1001"], h.clock);
    return h;
  }

  it("re-downloads a newer listing, reports changed pages, and clears on markSeen", async () => {
    const h = await seenV1();
    oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", V2);
    h.clock.advance(60_000);
    const report = await h.sync();
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Folien.pdf`)).toBe(V2);
    expect(report.newVersions).toEqual([
      { documentId: "1001", folderKey: "module:B110", changedPages: [{ from: 3, to: 4 }] },
    ]);
    expect((await viewNew(h.store)).map((v) => [v.id, v.newVersion?.changedPages])).toEqual([
      ["1001", [{ from: 3, to: 4 }]],
    ]);
    await markSeen(h.store, ["1001"], h.clock);
    expect(stateOf(h, "1001")).toMatchObject({ newVersion: null, seenSha: fakeSha(V2) });
  });

  it("keeps a student-edited file untouched and puts the new version beside it", async () => {
    const h = await seenV1();
    const path = `${B110_FOLDER}/B110 Folien.pdf`;
    h.fs.files.set(path, `${V1}|annotations`);
    oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", V2);
    h.clock.advance(60_000);
    await h.sync();
    expect(h.fs.files.get(path)).toBe(`${V1}|annotations`);
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Folien (neue Fassung).pdf`)).toBe(V2);
    expect(rowOf(h, "1001")?.name).toBe("B110 Folien (neue Fassung).pdf");
  });

  it("links a re-uploaded successor under a new id", async () => {
    const h = await seenV1();
    oneCourse(h, [file("1005", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1005", V2);
    h.clock.advance(60_000);
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/B110 Folien.pdf`]);
    expect(stateOf(h, "1005")?.newVersion?.changedPages).toEqual([{ from: 3, to: 4 }]);
    // The copy on the student's server still knows it by the old one.
    expect(rowOf(h, "1005")?.replaces).toEqual(["1001"]);
  });

  it("remembers which download the student deleted, also under ILIAS's new id", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folie 1")]);
    h.ilias.files.set("1001", V1);
    await h.sync();
    const { downloadedAt } = rowOf(h, "1001")!;
    expect(downloadedAt).toBe(h.clock.now());
    h.fs.files.delete(`${B110_FOLDER}/B110 Folie 1.pdf`);
    h.clock.advance(60_000);
    await h.sync();
    expect(rowOf(h, "1001")).toMatchObject({ sha256: null, downloadedAt });
    oneCourse(h, [file("1005", "Folie 1")]);
    h.clock.advance(HOUR);
    await h.sync();
    expect(rowOf(h, "1005")).toMatchObject({ replaces: ["1001"], sha256: null, downloadedAt });
  });
});

describe("renames, moves, removals and collisions", () => {
  it("follows renamed/moved files and folders, and marks removed only after an ok listing while keeping disk file", async () => {
    const h = createHarness();
    oneCourse(h, [
      { ref: "1100", type: "fold", title: "Folien" },
      { ref: "1200", type: "fold", title: "Archiv" },
    ]);
    serve(h, "1100", "fold", [file("1101", "Kapitel 1"), file("1102", "Kapitel 2")]);
    serve(h, "1200", "fold", []);
    h.ilias.files.set("1101", pdf("eins"));
    h.ilias.files.set("1102", pdf("zwei"));
    await h.sync();

    oneCourse(h, [
      { ref: "1100", type: "fold", title: "Vorlesungsfolien" },
      { ref: "1200", type: "fold", title: "Archiv" },
    ]);
    serve(h, "1100", "fold", [file("1102", "Kapitel 2")]);
    serve(h, "1200", "fold", [file("1101", "Kapitel 1 (neu)")]);
    h.clock.advance(2 * HOUR);
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([
      `${B110_FOLDER}/Archiv/B110 Kapitel 1 (neu).pdf`,
      `${B110_FOLDER}/Vorlesungsfolien/B110 Kapitel 2.pdf`,
    ]);

    // Unknown markup never marks files removed; an ok listing without it marks removedAt while keeping the disk file.
    h.ilias.pages.set("1100", "<html><body>unbekannt</body></html>");
    h.clock.advance(2 * HOUR);
    await h.sync();
    expect(rowOf(h, "1102")?.removedAt).toBeNull();
    serve(h, "1100", "fold", []);
    h.clock.advance(HOUR);
    await h.sync();
    expect(rowOf(h, "1102")?.removedAt).toBe(h.clock.now());
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/Vorlesungsfolien/B110 Kapitel 2.pdf`);
  });

  it("numbers colliding names without overwriting a student file and splits multi-course modules", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien"), file("1002", "folien"), file("1003", "Notizen")]);
    for (const id of ["1001", "1002", "1003"]) h.ilias.files.set(id, pdf(`Datei ${id}`));
    h.fs.files.set(`${B110_FOLDER}/B110 Notizen.pdf`, "my own notes");
    await h.sync();
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Notizen.pdf`)).toBe("my own notes");
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/B110 Notizen (2).pdf`);
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/B110 folien (2).pdf`);

    h.ilias.pages.set(
      "memberships",
      membershipsPage([
        { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" },
        { ref: "2000", type: "crs", title: "B110 Übung zur BWL" },
      ]),
    );
    serve(h, "2000", "crs", [file("2001", "Blatt 1")]);
    h.ilias.files.set("2001", pdf("blatt"));
    h.clock.advance(60_000);
    await h.sync();
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/B110 Einführung in die BWL/B110 Folien.pdf`);
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/B110 Übung zur BWL/B110 Blatt 1.pdf`);
  });
});
