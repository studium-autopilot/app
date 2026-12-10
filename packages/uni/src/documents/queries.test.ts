import { describe, expect, it } from "vitest";
import { containerUrl } from "../ilias/client";
import { documentsView, markFolderSeen, markSeen } from "./queries";
import { B110_FOLDER, containerPage, createHarness, documentFiles, entryName, membershipsPage, oneCourse, pdf, serve, viewModules, viewNew, viewRows, type PageItem } from "./testing";

const file = (ref: string, title: string): PageItem => ({ ref, type: "file", title });

describe("the Unterlagen screens", () => {
  it("shows items, the page text of every folder, and a folder ILIAS shows in a way the reader doesn't know", async () => {
    const h = createHarness();
    oneCourse(h, [
      { ref: "1100", type: "fold", title: "Neu gestaltet" }, { ref: "1200", type: "copa", title: "Infos" },
      { ref: "1001", type: "frm", title: "Forum", props: ["Beiträge (Ungelesen): 4 (1)"] },
      { ref: "1002", type: "grp", title: "Tutorium 2", unlinked: true },
    ]);
    h.ilias.pages.set("1100", containerPage("1100", "fold", [file("1101", "Blatt")]).split("il_ContainerItemTitle").join("c-title"));
    serve(h, "1200", "copa", [], `<p class="ilc_Paragraph ilc_text_block_Standard">Bitte vor der Sitzung lesen.</p>`);
    await h.sync();
    const view = await documentsView(h.store);
    const rows = view.folders.get("module:B110") ?? [];
    expect(rows.map((row) => [row.kind, entryName(row), row.kind === "folder" && [row.empty, row.unreadable]])).toEqual([
      ["folder", "Neu gestaltet", [false, true]], ["folder", "Infos", [false, false]], ["item", "Forum", false],
      ["item", "Tutorium 2", false],
    ]);
    expect(rows.slice(2).map((row) => row.kind === "item" && [row.type, row.properties, row.ownLink, row.iliasUrl])).toEqual([
      ["frm", ["Beiträge (Ungelesen): 4 (1)"], true, "https://ovidius.uni-tuebingen.de/goto.php/frm/1001"],
      ["grp", [], false, containerUrl({ refId: "1000", type: "crs" })],
    ]);
    expect(view.pages.get("1200")).toEqual([{ kind: "paragraph", lines: ["Bitte vor der Sitzung lesen."] }]);
  });

  it("shows a module with several courses as one folder per course, and empty folders as empty", async () => {
    const h = createHarness();
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "B110 Vorlesung" }, { ref: "2000", type: "crs", title: "B110 Übung" },
      { ref: "3000", type: "crs", title: "Ringvorlesung" },
    ]));
    serve(h, "1000", "crs", [{ ref: "1100", type: "fold", title: "Leer" }, file("1001", "Folien")]);
    serve(h, "1100", "fold", []);
    serve(h, "2000", "crs", [file("2001", "Blatt 1")]);
    serve(h, "3000", "crs", [file("3001", "Programm")]);
    for (const id of ["1001", "2001", "3001"]) h.ilias.files.set(id, pdf(id));
    await h.sync();
    expect((await viewModules(h.store)).map((f) => [f.key, f.name, f.documents, f.newDocuments])).toEqual([
      ["module:B110", "B110 Einführung in die Betriebswirtschaftslehre", 2, 2], ["course:3000", "Ringvorlesung", 1, 1],
    ]);
    expect((await viewRows(h.store, "module:B110")).map((row) => [row.kind, row.id, entryName(row)])).toEqual([
      ["folder", "1000", "B110 Vorlesung"], ["folder", "2000", "B110 Übung"],
    ]);
    expect((await viewRows(h.store, "1000")).map((row) => [row.kind, entryName(row), row.kind === "folder" && row.empty])).toEqual([
      ["folder", "Leer", true], ["document", "B110 Folien.pdf", false],
    ]);
    expect((await viewRows(h.store, "course:3000")).map(entryName)).toEqual(["Programm.pdf"]);
  });

  it("marks a folder not read yet, and every folder and the module above it, as pending, never as empty", async () => {
    const h = createHarness();
    oneCourse(h, [
      { ref: "1100", type: "fold", title: "Excel" }, { ref: "1200", type: "fold", title: "Zusatzmaterial" },
      { ref: "1300", type: "fold", title: "Übungsblätter" }, { ref: "1400", type: "fold", title: "Gesperrt" },
    ]);
    serve(h, "1100", "fold", []);
    serve(h, "1200", "fold", [file("1201", "Quantile")]);
    serve(h, "1300", "fold", [{ ref: "1310", type: "fold", title: "Übungsblatt 01" }, { ref: "1320", type: "fold", title: "Übungsblatt 05" }]);
    serve(h, "1310", "fold", [file("1311", "Blatt 1")]);
    serve(h, "1400", "fold", [{ ref: "1410", type: "fold", title: "Blatt 5 (ab 20.11)" }]);
    h.ilias.files.set("1201", pdf("q"));
    h.ilias.files.set("1311", pdf("b"));
    // The run ends before the sheets are read (ILIAS answers 503), then ILIAS refuses two folders it lists (no page: 404).
    h.ilias.intercept = (request) => (/ref_id=13[12]0\b/.test(request.url) ? { status: 503, body: "" } : null);
    await h.sync();
    const state = async () => ({
      module: (await viewModules(h.store))[0]?.pending,
      rows: (await viewRows(h.store, "module:B110")).map((row) => row.kind === "folder" && [entryName(row), row.documents, row.empty, row.pending]),
      sheets: (await viewRows(h.store, "1300")).map((row) => row.kind === "folder" && [entryName(row), row.empty, row.pending, row.unreadable]),
    });
    expect(await state()).toEqual({
      module: true,
      rows: [["Excel", 0, true, false], ["Zusatzmaterial", 1, false, false], ["Übungsblätter", 0, false, true], ["Gesperrt", 0, false, true]],
      sheets: [["Übungsblatt 01", false, true, false], ["Übungsblatt 05", false, true, false]],
    });
    h.ilias.intercept = null;
    h.clock.advance(3_600_000);
    await h.sync();
    // Refused folders say so and send the student to ILIAS; they don't wait, and their folders aren't "leer".
    expect(await state()).toEqual({
      module: false,
      rows: [["Excel", 0, true, false], ["Zusatzmaterial", 1, false, false], ["Übungsblätter", 1, false, false], ["Gesperrt", 0, false, false]],
      sheets: [["Übungsblatt 01", false, false, false], ["Übungsblatt 05", false, false, true]],
    });
    expect((await viewRows(h.store, "1400")).map((row) => row.kind === "folder" && [entryName(row), row.empty, row.pending, row.unreadable])).toEqual([
      ["Blatt 5 (ab 20.11)", false, false, true],
    ]);
  });

  it("links every folder and file to its page in ILIAS, a module folder only when it holds one course", async () => {
    const h = createHarness();
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "B110 Vorlesung" }, { ref: "2000", type: "crs", title: "B110 Übung" },
      { ref: "3000", type: "crs", title: "Ringvorlesung" },
    ]));
    serve(h, "1000", "crs", [{ ref: "1100", type: "sess", title: "12. Okt 2026, 10:15 - 11:45: Vorlesung 1", props: ["Materialien zur Sitzung: 1"] }]);
    serve(h, "1100", "sess", [file("1101", "Folien")]);
    serve(h, "2000", "crs", [file("2001", "Blatt 1")]);
    serve(h, "3000", "crs", [file("3001", "Programm")]);
    for (const id of ["1101", "2001", "3001"]) h.ilias.files.set(id, pdf(id));
    await h.sync();
    const view = await documentsView(h.store);
    expect(view.modules.map((m) => [m.key, m.iliasUrl])).toEqual([
      ["module:B110", null], ["course:3000", containerUrl({ refId: "3000", type: "crs" })],
    ]);
    expect(view.folders.get("module:B110")?.map((row) => row.iliasUrl)).toEqual(["1000", "2000"].map((refId) => containerUrl({ refId, type: "crs" })));
    expect(view.folders.get("1000")?.map((row) => row.iliasUrl)).toEqual([containerUrl({ refId: "1100", type: "sess" })]);
    expect(view.folders.get("1100")?.map((row) => row.iliasUrl)).toEqual([containerUrl({ refId: "1100", type: "sess" })]);
  });

  it("reads a session's date, times and topic from its title, while the folder keeps its ILIAS name", async () => {
    const h = createHarness();
    oneCourse(h, [
      { ref: "1100", type: "sess", title: "Heute, 10:15 - 11:45: Sitzung 1: Vektoren und Matrizen", props: ["Materialien zur Sitzung: 1"] },
      { ref: "1200", type: "fold", title: "Folien" },
    ]);
    serve(h, "1100", "sess", [file("1101", "Handout")]);
    serve(h, "1200", "fold", [file("1201", "Kapitel 1")]);
    for (const id of ["1101", "1201"]) h.ilias.files.set(id, pdf(id));
    await h.sync();
    const folders = (await viewRows(h.store, "module:B110")).flatMap((row) => (row.kind === "folder" ? [[row.title, row.session]] : []));
    expect(folders).toEqual([
      [
        "2026-10-16, 10:15 - 11:45: Sitzung 1: Vektoren und Matrizen",
        { date: "2026-10-16", startMinute: 615, endDate: null, endMinute: 705, title: "Sitzung 1: Vektoren und Matrizen" },
      ],
      ["Folien", null],
    ]);
    expect(documentFiles(h.fs)[0]).toBe(`${B110_FOLDER}/2026-10-16, 10-15 - 11-45 - Sitzung 1 - Vektoren und Matrizen/B110 Handout.pdf`);
  });

  it("lists the course pages with text of current courses, in memberships order", async () => {
    const h = createHarness();
    const text = (words: string) => `<p class="ilc_Paragraph ilc_text_block_Standard">${words}</p>`;
    const courses = [
      { ref: "3000", type: "crs" as const, title: "Ringvorlesung" }, { ref: "1000", type: "crs" as const, title: "B110 Vorlesung" },
      { ref: "2000", type: "crs" as const, title: "B110 Übung" }, { ref: "4000", type: "crs" as const, title: "B999 Altes Modul" },
    ];
    h.ilias.pages.set("memberships", membershipsPage(courses));
    serve(h, "3000", "crs", [], text("Termine im Sommer"));
    serve(h, "1000", "crs", [file("1001", "Folien")], text("Woche 1: Einführung"));
    serve(h, "2000", "crs", [file("2001", "Blatt 1")]);
    serve(h, "4000", "crs", [], text("Altes Modul"));
    for (const id of ["1001", "2001"]) h.ilias.files.set(id, pdf(id));
    await h.sync();
    h.ilias.pages.set("memberships", membershipsPage(courses.slice(0, 3)));
    h.clock.advance(60_000);
    await h.sync();
    const view = await documentsView(h.store);
    expect(view.coursePages.map((page) => [page.key, page.refId, page.name, page.iliasUrl, page.blocks])).toEqual([
      ["course:3000", "3000", "", containerUrl({ refId: "3000", type: "crs" }), [{ kind: "paragraph", lines: ["Termine im Sommer"] }]],
      ["module:B110", "1000", "B110 Vorlesung", containerUrl({ refId: "1000", type: "crs" }), [{ kind: "paragraph", lines: ["Woche 1: Einführung"] }]],
    ]);
  });

  it("builds the whole view from one read of the store, however many folders there are", async () => {
    const h = createHarness();
    const folders = Array.from({ length: 12 }, (_, index): PageItem => ({ ref: String(1100 + index), type: "fold", title: `Ordner ${index}` }));
    oneCourse(h, folders);
    for (const folder of folders) {
      serve(h, folder.ref, "fold", [file(`${folder.ref}1`, `Blatt ${folder.ref}`)]);
      h.ilias.files.set(`${folder.ref}1`, pdf(folder.ref));
    }
    await h.sync();
    let reads = 0;
    const counted = { ...h.store, documents: () => (reads++, h.store.documents()) };
    const view = await documentsView(counted);
    expect(reads).toBe(1);
    expect(view.folders.get("module:B110")).toHaveLength(12);
    expect(view.folders.get("1100")?.map(entryName)).toEqual(["B110 Blatt 1100.pdf"]);
  });

  it("lists new and new-version files newest first until they are marked seen", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Eins")]);
    h.ilias.files.set("1001", pdf("eins"));
    await h.sync();
    oneCourse(h, [file("1001", "Eins"), file("1002", "Zwei")]);
    h.ilias.files.set("1002", pdf("zwei"));
    h.clock.advance(60_000);
    await h.sync();
    expect((await viewNew(h.store)).map((view) => [view.id, view.status, view.path])).toEqual([
      ["1002", "new", `${B110_FOLDER}/B110 Zwei.pdf`], ["1001", "new", `${B110_FOLDER}/B110 Eins.pdf`],
    ]);
    expect(await markSeen(h.store, ["1002", "unknown"], h.clock)).toBe(1);
    expect((await viewNew(h.store)).map((view) => view.id)).toEqual(["1001"]);
    expect(await markFolderSeen(h.store, "module:B110", h.clock)).toBe(2);
    expect(await viewNew(h.store)).toEqual([]);
    expect((await viewModules(h.store))[0]).toMatchObject({ documents: 2, newDocuments: 0, newVersions: 0 });
  });

  it("keeps a removed file visible while it is on disk, flagged", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Eins"), { ref: "1002", type: "file", title: "Groß", props: ["mp4", "80 MB", "12. Okt 2026, 09:31"] }]);
    h.ilias.files.set("1001", pdf("eins"));
    await h.sync();
    oneCourse(h, []);
    h.clock.advance(60_000);
    await h.sync();
    expect((await viewRows(h.store, "module:B110")).map((row) => [entryName(row), row.kind === "document" && row.removed])).toEqual([
      ["B110 Eins.pdf", true],
    ]);
  });

  it("moves a group that was its own folder into the course where it turns up, with the module code", async () => {
    const h = createHarness();
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" }, { ref: "3000", type: "grp", title: "Tutorium 1" },
    ]));
    serve(h, "1000", "crs", [{ ref: "1100", type: "fold", title: "Tutorien" }]);
    serve(h, "1100", "fold", [{ ref: "3000", type: "grp", title: "Tutorium 1" }]);
    serve(h, "3000", "grp", [file("3001", "Blatt")]);
    h.ilias.files.set("3001", pdf("blatt"));
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Tutorien/Tutorium 1/B110 Blatt.pdf`]);
    expect(h.store.dump().courses.map((course) => course.refId)).toEqual(["1000"]);
    expect((await viewModules(h.store)).map((folder) => folder.key)).toEqual(["module:B110"]);
  });
});
