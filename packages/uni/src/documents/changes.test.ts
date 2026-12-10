import { describe, expect, it } from "vitest";
import { markSeen } from "./queries";
import { B110_FOLDER, createHarness, documentFiles, fakeSha, membershipsPage, oneCourse, pdf, serve, viewNew, type Harness, type PageItem } from "./testing";

const HOUR = 3_600_000;
const file = (ref: string, title: string, date = "12. Okt 2026, 09:31", size = "1.2 MB"): PageItem => ({ ref, type: "file", title, props: ["pdf", size, date] });

const stateOf = (h: Harness, id: string) => h.store.dump().states.find((row) => row.id === id) ?? null;
const rowOf = (h: Harness, id: string) => h.store.dump().documents.find((row) => row.id === id);

describe("new versions", () => {
  const V1 = pdf("Titel 1 / 3", "Inhalt A 2 / 3", "Inhalt B 3 / 3");
  const V2 = pdf("Titel 1 / 4", "Inhalt A 2 / 4", "Neue Folie 3 / 4", "Inhalt B geändert 4 / 4");

  async function seenVersionOne(): Promise<Harness> {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien")]);
    h.ilias.files.set("1001", V1);
    await h.sync();
    await markSeen(h.store, ["1001"], h.clock);
    return h;
  }

  it("re-downloads on a newer listing, replaces the file in place and names the changed pages", async () => {
    const h = await seenVersionOne();
    oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", V2);
    h.clock.advance(60_000);
    const report = await h.sync();
    const path = `${B110_FOLDER}/B110 Folien.pdf`;
    expect(documentFiles(h.fs)).toEqual([path]);
    expect(h.fs.files.get(path)).toBe(V2);
    expect(stateOf(h, "1001")?.newVersion).toEqual({
      changedPages: [{ from: 3, to: 4 }], removedPages: 0, previousSha: fakeSha(V1), at: h.clock.now(),
    });
    expect(report.newVersions).toEqual([{ documentId: "1001", folderKey: "module:B110", changedPages: [{ from: 3, to: 4 }] }]);
    expect(report.folders[0]).toMatchObject({ key: "module:B110", newVersions: 1, newDocuments: 0 });
    // The old version's pages were read from the file right before it was replaced.
    expect(h.pageTexts.calls[0]).toBe(path);
    expect((await viewNew(h.store)).map((view) => [view.id, view.status, view.newVersion?.changedPages])).toEqual([
      ["1001", "seen", [{ from: 3, to: 4 }]],
    ]);
  });

  it("compares with the acknowledged version until the student opens the file", async () => {
    const h = await seenVersionOne();
    oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", V2);
    h.clock.advance(60_000);
    await h.sync();
    oneCourse(h, [file("1001", "Folien", "14. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", pdf("Titel", "Inhalt A", "Inhalt B", "Anhang"));
    h.clock.advance(60_000);
    await h.sync();
    expect(stateOf(h, "1001")?.newVersion).toMatchObject({ changedPages: [{ from: 4, to: 4 }], previousSha: fakeSha(V1) });
    await markSeen(h.store, ["1001"], h.clock);
    expect(stateOf(h, "1001")).toMatchObject({ newVersion: null, seenSha: rowOf(h, "1001")?.sha256 });
    expect(h.store.dump().pageKeys.map((row) => row.sha256)).toEqual([rowOf(h, "1001")?.sha256]);
  });

  it("keeps a re-upload with the same content as it is, and a never-opened file simply new", async () => {
    const h = await seenVersionOne();
    oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    h.clock.advance(60_000);
    const same = await h.sync();
    expect([same.downloaded, same.newVersions, stateOf(h, "1001")?.newVersion]).toEqual([0, [], null]);
    expect(rowOf(h, "1001")?.fileListing).toBe(rowOf(h, "1001")?.listing);

    const fresh = createHarness();
    oneCourse(fresh, [file("1001", "Folien")]);
    fresh.ilias.files.set("1001", V1);
    await fresh.sync();
    oneCourse(fresh, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    fresh.ilias.files.set("1001", V2);
    fresh.clock.advance(60_000);
    const report = await fresh.sync();
    expect([report.newVersions.length, stateOf(fresh, "1001"), fresh.pageTexts.calls.length]).toEqual([0, null, 0]);
    expect((await viewNew(fresh.store))[0]?.status).toBe("new");
  });

  it("keeps a file the student edited and puts the new version next to it", async () => {
    const h = await seenVersionOne();
    const path = `${B110_FOLDER}/B110 Folien.pdf`;
    h.fs.files.set(path, `${V1}|annotations`);
    oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", V2);
    h.clock.advance(60_000);
    await h.sync();
    expect(h.fs.files.get(path)).toBe(`${V1}|annotations`);
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Folien (neue Fassung).pdf`)).toBe(V2);
    expect(rowOf(h, "1001")?.name).toBe("B110 Folien (neue Fassung).pdf");
    expect(stateOf(h, "1001")?.newVersion?.changedPages).toEqual([{ from: 3, to: 4 }]);
  });

  it("keeps an acknowledgment the student made while the new version was downloading", async () => {
    const h = await seenVersionOne();
    oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", V2);
    h.clock.advance(60_000);
    // The student opens the file (still the old version) after the download read its state, before it is put in place.
    const move = h.fs.move;
    h.fs.move = async (from, to) => {
      h.fs.move = move;
      h.clock.advance(1_000);
      await markSeen(h.store, ["1001"], h.clock);
      return move(from, to);
    };
    await h.sync();
    expect(stateOf(h, "1001")).toMatchObject({ seenAt: h.clock.now(), seenSha: fakeSha(V1) });
    expect(stateOf(h, "1001")?.newVersion?.changedPages).toEqual([{ from: 3, to: 4 }]);
  });

  it("links a file deleted and uploaded again under a new id as its successor", async () => {
    const h = await seenVersionOne();
    oneCourse(h, [file("1005", "Folien", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1005", V2);
    h.clock.advance(60_000);
    const report = await h.sync();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/B110 Folien.pdf`]);
    expect([rowOf(h, "1001"), stateOf(h, "1001")]).toEqual([undefined, null]);
    expect(rowOf(h, "1005")).toMatchObject({ name: "B110 Folien.pdf", file: "local", sha256: fakeSha(V2) });
    expect(stateOf(h, "1005")?.newVersion?.changedPages).toEqual([{ from: 3, to: 4 }]);
    expect(report.folders[0]).toMatchObject({ newDocuments: 0, newVersions: 1, removed: 1 });
  });
});

describe("renames, moves and removals", () => {
  async function folders(): Promise<Harness> {
    const h = createHarness();
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Folien" }, { ref: "1200", type: "fold", title: "Archiv" }]);
    serve(h, "1100", "fold", [file("1101", "Kapitel 1"), file("1102", "Kapitel 2")]);
    serve(h, "1200", "fold", []);
    h.ilias.files.set("1101", pdf("eins"));
    h.ilias.files.set("1102", pdf("zwei"));
    await h.sync();
    await markSeen(h.store, ["1101"], h.clock);
    return h;
  }

  it("follows a renamed file and a renamed folder", async () => {
    const h = await folders();
    serve(h, "1100", "fold", [file("1101", "Kapitel 1 (neu)"), file("1102", "Kapitel 2")]);
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Vorlesungsfolien" }, { ref: "1200", type: "fold", title: "Archiv" }]);
    h.clock.advance(2 * HOUR);
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([
      `${B110_FOLDER}/Vorlesungsfolien/B110 Kapitel 1 (neu).pdf`, `${B110_FOLDER}/Vorlesungsfolien/B110 Kapitel 2.pdf`,
    ]);
    expect(stateOf(h, "1101")?.seenAt).not.toBeNull();
  });

  it("moves a file that ILIAS moved to another folder, whichever folder is listed first", async () => {
    for (const order of ["source first", "target first"]) {
      const h = await folders();
      serve(h, "1100", "fold", [file("1102", "Kapitel 2")]);
      serve(h, "1200", "fold", [file("1101", "Kapitel 1")]);
      const first = order === "source first" ? "1200" : "1100";
      for (const row of h.store.dump().containers.filter((container) => container.id === first)) {
        await h.store.putContainer({ ...row, nextVisitAt: row.nextVisitAt + 1 });
      }
      h.clock.advance(2 * HOUR);
      await h.sync();
      expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Archiv/B110 Kapitel 1.pdf`, `${B110_FOLDER}/Folien/B110 Kapitel 2.pdf`]);
      expect(rowOf(h, "1101")).toMatchObject({ parentId: "1200", removedAt: null });
    }
  });

  it("marks a file removed only after an ok listing, and keeps the file", async () => {
    const h = await folders();
    serve(h, "1100", "fold", [file("1101", "Kapitel 1")]);
    const withoutSecond = h.ilias.pages.get("1100") as string;
    h.ilias.pages.set("1100", withoutSecond.split("il_ContainerItemTitle").join("c-title"));
    h.clock.advance(2 * HOUR);
    const unknown = await h.sync();
    expect(unknown.problems.listings).toEqual({ unknown: 1 });
    expect(rowOf(h, "1102")?.removedAt).toBeNull();
    expect(h.store.dump().containers.find((row) => row.id === "1100")).toMatchObject({ failures: 1 });

    h.ilias.pages.set("1100", withoutSecond);
    h.clock.advance(HOUR);
    const ok = await h.sync();
    expect(rowOf(h, "1102")?.removedAt).toBe(h.clock.now());
    expect(ok.folders[0]).toMatchObject({ removed: 1 });
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/Folien/B110 Kapitel 2.pdf`);
  });

  it("never marks anything removed for no access or a vanished folder page", async () => {
    const h = await folders();
    h.ilias.pages.delete("1100");
    h.clock.advance(2 * HOUR);
    const report = await h.sync();
    expect(report.problems.listings).toEqual({ "not-found": 1 });
    expect(h.store.dump().documents.every((row) => row.removedAt === null)).toBe(true);
  });
});

describe("names", () => {
  it("numbers colliding names case-insensitively and never overwrites a file it doesn't own", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien"), file("1002", "folien"), file("1003", "Folien"), file("1004", "Notizen")]);
    for (const id of ["1001", "1002", "1003", "1004"]) h.ilias.files.set(id, pdf(`Datei ${id}`));
    h.fs.files.set(`${B110_FOLDER}/B110 Notizen.pdf`, "my own notes");
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([
      `${B110_FOLDER}/B110 Folien (3).pdf`, `${B110_FOLDER}/B110 Folien.pdf`, `${B110_FOLDER}/B110 Notizen (2).pdf`,
      `${B110_FOLDER}/B110 Notizen.pdf`, `${B110_FOLDER}/B110 folien (2).pdf`,
    ]);
    expect(h.fs.files.get(`${B110_FOLDER}/B110 Notizen.pdf`)).toBe("my own notes");
  });

  it("puts each course of a module into its own subfolder once a second one appears", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien")]);
    h.ilias.files.set("1001", pdf("eins"));
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/B110 Folien.pdf`]);
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" }, { ref: "2000", type: "crs", title: "B110 Übung zur BWL" },
    ]));
    serve(h, "2000", "crs", [file("2001", "Blatt 1")]);
    h.ilias.files.set("2001", pdf("blatt"));
    h.clock.advance(60_000);
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([
      `${B110_FOLDER}/B110 Einführung in die BWL/B110 Folien.pdf`, `${B110_FOLDER}/B110 Übung zur BWL/B110 Blatt 1.pdf`,
    ]);
  });
});
