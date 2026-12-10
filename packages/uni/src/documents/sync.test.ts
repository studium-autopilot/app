import { describe, expect, it } from "vitest";
import contentPage from "../../fixtures/ilias-pages/content-page.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import groupFolder from "../../fixtures/ilias-pages/group-folder.html?raw";
import snippetPool from "../../fixtures/ilias-pages/media-pool-snippet.html?raw";
import memberships from "../../fixtures/ilias-pages/memberships.html?raw";
import session from "../../fixtures/ilias-pages/session.html?raw";
import { containerPage, createHarness, documentFiles, entryName, membershipsPage, oneCourse, pdf, serve, viewModules, viewRows, type Harness } from "./testing";

const B110 = "Documents/B110 Einführung in die Betriebswirtschaftslehre";
const S100 = "Documents/S100 Mathematische Methoden der Wirtschaftswissenschaft";

/** The fixture pages wired into one ILIAS: three courses, a tutorial group inside B110 and a group of its own. */
function fixtureWorld(h: Harness): void {
  const { pages, files } = h.ilias;
  pages.set("memberships", memberships);
  pages.set("2000001", course);
  pages.set("2000011", folder.replace("fold\\/2000100", "fold\\/2000011"));
  pages.set("2000101", containerPage("2000101", "fold", [{ ref: "2000110", type: "file", title: "Lösung Blatt 1" }]));
  pages.set("2000030", session);
  pages.set("2000031", containerPage("2000031", "sess", [{ ref: "2000032", type: "file", title: "Übungsblatt 1", props: ["pdf", "252.23 KB", "Gestern, 11:47"] }]));
  pages.set("2000044", containerPage("2000044", "grp", [{ ref: "2000050", type: "file", title: "Tutorium Blatt 1" }]));
  pages.set("2000002", containerPage("2000002", "crs", [{ ref: "2000900", type: "copa", title: "Klausurinfos" }]));
  pages.set("2000900", contentPage);
  pages.set("2000003", containerPage("2000003", "crs", [{ ref: "2000301", type: "file", title: "Programm" }]));
  pages.set("2000045", groupFolder);
  pages.set("2000043", snippetPool.replace(/9700000/g, "2000043"));
  pages.set("3000024", containerPage("3000024", "grp", [{ ref: "3000100", type: "file", title: "Gruppenblatt" }]));
  pages.set("3000025", containerPage("3000025", "grp", []));
  for (const id of ["2000012", "2000032", "2000102", "2000103", "2000110", "2000201", "2000202", "2000050", "2000301", "3000100", "f2000901"]) {
    files.set(id, pdf(`Datei ${id}`, "Seite zwei"));
  }
  files.set("2000104", "video bytes");
  files.set("2000105", "zip bytes");
  files.set("f2000902", "docx bytes");
  files.set("video0000000001.mp4", "page video bytes");
}

describe("syncDocuments: a full first sync", () => {
  it("mirrors the ILIAS tree under one folder per module, with <Code> <ILIAS title> file names", async () => {
    const h = createHarness();
    fixtureWorld(h);
    const report = await h.sync();
    expect(report.stop).toBeNull();
    expect(documentFiles(h.fs)).toEqual([
      `${B110}/2026-10-12, 10-15 - 11-45 - Vorlesung 1/B110 Folien Vorlesung 1 (beschriftet).pdf`,
      `${B110}/2026-10-12, 10-15 - 11-45 - Vorlesung 1/B110 Folien Vorlesung 1.pdf`,
      `${B110}/2026-10-16, 14-15 - 15-45 - Übung 1/B110 Übungsblatt 1.pdf`,
      `${B110}/B110 Begrüßung zur Vorlesung.mp4`,
      `${B110}/B110 Skript Kapitel 1.pdf`,
      `${B110}/Tutorium 1/B110 Tutorium Blatt 1.pdf`,
      `${B110}/Vorlesungsfolien/B110 Daten & Code (R).zip`,
      `${B110}/Vorlesungsfolien/B110 EDA_02_Beispielvideo.mp4`,
      `${B110}/Vorlesungsfolien/B110 Klausur 2025.pdf`,
      `${B110}/Vorlesungsfolien/B110 Übung 1 - Lösung-Teil A.pdf`,
      `${B110}/Vorlesungsfolien/Lösungsvorschläge/B110 Lösung Blatt 1.pdf`,
      "Documents/Gruppe 4/Gruppe 4/Gruppenblatt.pdf",
      "Documents/Ringvorlesung ohne Modulcode/Programm.pdf",
      `${S100}/Klausurinfos/S100 Hinweise zur Klausur.pdf`,
      `${S100}/Klausurinfos/S100 Literaturliste.docx`,
    ]);
    expect([...h.fs.files.keys()].filter((path) => path.startsWith("tmp/"))).toEqual([]);
  });

  it("tells its progress from ILIAS's first page on, before any folder or file: the app knows the connection works", async () => {
    const h = createHarness();
    fixtureWorld(h);
    const seen: { listed: number; downloaded: number; requests: number }[] = [];
    await h.sync(undefined, ({ listed, downloaded }) => seen.push({ listed, downloaded, requests: h.requests.length }));
    expect(seen[0]).toEqual({ listed: 1, downloaded: 0, requests: 1 });
    expect(seen.at(-1)?.downloaded).toBe(15);
  });

  it("keeps ILIAS order, nests the tutorial group in its course and reports the first sync without news", async () => {
    const h = createHarness();
    fixtureWorld(h);
    const report = await h.sync();
    const rows = await viewRows(h.store, "module:B110");
    expect(rows.map((row) => `${row.kind}:${entryName(row)}`)).toEqual([
      "folder:Vorlesungsfolien", "document:B110 Skript Kapitel 1.pdf", "item:Videoaufzeichnungen", "item:01 Einführungsvideo",
      "folder:2026-10-12, 10-15 - 11-45 - Vorlesung 1", "folder:2026-10-16, 14-15 - 15-45 - Übung 1", "item:Diskussionsforum",
      "item:Quiz 1", "item:Lernassistent", "folder:Videos zu den Aufgaben", "folder:Tutorium 1",
      "item:Tutorium 2 (Anmeldung noch nicht offen)", "document:B110 Begrüßung zur Vorlesung.mp4", "item:Fremdes Video",
    ]);
    const { courses, documents } = h.store.dump();
    expect(courses.map((row) => [row.refId, row.moduleCode, row.completeAt !== null]).sort()).toEqual([
      ["2000001", "B110", true], ["2000002", "S100", true], ["2000003", null, true],
      ["2000045", null, true],
    ]);
    expect(documents.every((row) => row.file === "local" && row.sha256 !== null)).toBe(true);
    expect(report.folders.map((f) => [f.key, f.firstSyncDocuments, f.newDocuments]).sort()).toEqual([
      ["course:2000003", 1, 0], ["course:2000045", 1, 0], ["module:B110", 11, 0], ["module:S100", 2, 0],
    ]);
    expect((await viewModules(h.store)).map((f) => [f.name, f.documents, f.newDocuments])).toEqual([
      ["B110 Einführung in die Betriebswirtschaftslehre", 11, 11], ["S100 Mathematische Methoden der Wirtschaftswissenschaft", 2, 2],
      ["Gruppe 4", 1, 1], ["Ringvorlesung ohne Modulcode", 1, 1],
    ]);
  });
});

describe("syncDocuments: incremental runs", () => {
  it("fetches only memberships and course roots until containers are due, then doubles their interval", async () => {
    const h = createHarness();
    fixtureWorld(h);
    await h.sync();
    const before = h.requests.length;
    h.clock.advance(10 * 60_000);
    const quick = await h.sync();
    expect([quick.stop, quick.listed, quick.downloaded, h.requests.length - before]).toEqual([null, 5, 0, 5]);
    h.clock.advance(2 * 3_600_000);
    const due = await h.sync();
    expect(due.listed).toBe(14);
    const folderRow = h.store.dump().containers.find((row) => row.id === "2000011");
    expect(folderRow?.intervalMs).toBe(2 * 3_600_000);
  });

  it("stays within the budget, continues where the last run stopped and leaves big files to a longer run", async () => {
    const h = createHarness();
    fixtureWorld(h);
    h.ilias.latencyMs = 1_000;
    const budget = 15_000;
    const runs = [];
    for (let run = 0; run < 6; run++) {
      const report = await h.sync(budget);
      runs.push(report);
      expect(report.finishedAt - report.startedAt).toBeLessThanOrEqual(budget);
      h.clock.advance(60_000);
    }
    expect(runs[0]?.stop).toEqual({ reason: "budget" });
    // Folders never listed come before downloads: the first run reads all but one.
    expect(runs.map((r) => r.pending.containers)).toEqual([1, 0, 0, 0, 0, 0]);
    // Each container was listed once (the media pool through its permalink's redirect), the roots every run.
    const pageRequests = h.requests.filter((r) => !/sendfile|file_id|deliver\.php/.test(r.url)).length;
    expect(pageRequests).toBe(10 + 5 * runs.length);
    // At an assumed 1 MB/s, the 38 MB video and the page video of unknown size never fit into 15 s.
    expect(documentFiles(h.fs)).toHaveLength(13);
    expect(runs[runs.length - 1]?.pending).toEqual({ containers: 0, downloads: 2 });
    const foreground = await h.sync(120_000);
    expect([foreground.stop, foreground.downloaded, documentFiles(h.fs).length]).toEqual([null, 2, 15]);
  });

  it("reads a lower course's new folders in a short run while the courses above have folders due, before a queue of videos", async () => {
    // S110 of 11/2026: exercise sheets in a folder per sheet, two PDFs in "Zusatzmaterial", a folder of lecture videos. Ordered
    // by course, S100's revisits took every background run and S110 showed three of its files for days; downloading what each
    // listing found before reading the next folder, the videos would take the run before "Übungsblatt 01".
    const h = createHarness();
    const s100 = { ref: "1000", type: "crs" as const, title: "S100 Mathematische Methoden" };
    const s110 = { ref: "5000", type: "crs" as const, title: "S110 Explorative Datenanalyse" };
    h.ilias.pages.set("memberships", membershipsPage([s100]));
    const folders = Array.from({ length: 20 }, (_, i) => ({ ref: `${1100 + i}`, type: "fold" as const, title: `Woche ${i + 1}` }));
    serve(h, "1000", "crs", folders);
    for (const folder of folders) serve(h, folder.ref, "fold", [{ ref: `${folder.ref}1`, type: "file", title: `Folien ${folder.title}` }]);
    serve(h, "5000", "crs", [
      { ref: "5100", type: "fold", title: "Lehrvideos" }, { ref: "5200", type: "fold", title: "Zusatzmaterial" },
      { ref: "5300", type: "fold", title: "Übungsblätter" },
    ]);
    serve(h, "5100", "fold", [{ ref: "5110", type: "fold", title: "Download Videos" }]);
    const videos = Array.from({ length: 20 }, (_, i) => `${5111 + i}`);
    serve(h, "5110", "fold", videos.map((ref) => ({ ref, type: "file", title: `Video ${ref}`, props: ["mp4", "1 MB", "12. Okt 2026, 09:31"] })));
    serve(h, "5200", "fold", [{ ref: "5201", type: "file", title: "Quantile" }, { ref: "5202", type: "file", title: "Studie" }]);
    serve(h, "5300", "fold", [{ ref: "5310", type: "fold", title: "Übungsblatt 01" }]);
    serve(h, "5310", "fold", [{ ref: "5311", type: "file", title: "Blatt 1" }, { ref: "5312", type: "file", title: "Daten zu Blatt 1" }]);
    for (const ref of [...folders.map((folder) => `${folder.ref}1`), "5201", "5202", "5311", "5312"]) h.ilias.files.set(ref, pdf(ref));
    for (const ref of videos) h.ilias.files.set(ref, "video");
    await h.sync();
    h.ilias.pages.set("memberships", membershipsPage([s100, s110]));
    h.clock.advance(2 * 3_600_000);
    h.ilias.latencyMs = 1_000;
    const run = await h.sync(20_000);
    const s110Folders = h.store.dump().containers.filter((row) => row.courseId === "5000");
    expect(s110Folders.map((row) => [row.title, row.listedAt !== null])).toEqual([
      ["S110 Explorative Datenanalyse", true], ["Lehrvideos", true], ["Zusatzmaterial", true], ["Übungsblätter", true],
      ["Download Videos", true], ["Übungsblatt 01", true],
    ]);
    expect((await viewModules(h.store)).find((module) => module.moduleCode === "S110")?.documents).toBe(24);
    // Then the downloads, and S100's revisits as far as the run goes.
    expect([run.downloaded > 0, run.pending.containers]).toEqual([true, 18]);
  });

  it("revisits the folder due longest first, not the folders of the course higher up in the list", async () => {
    const h = createHarness();
    h.ilias.pages.set("memberships", membershipsPage([
      { ref: "1000", type: "crs", title: "S100 Mathematische Methoden" }, { ref: "5000", type: "crs", title: "S110 Explorative Datenanalyse" },
    ]));
    const folders = ["1100", "1200", "1300", "1400"];
    serve(h, "1000", "crs", folders.map((ref) => ({ ref, type: "fold" as const, title: `Woche ${ref}` })));
    for (const ref of folders) serve(h, ref, "fold", []);
    serve(h, "5000", "crs", [{ ref: "5300", type: "fold", title: "Übungsblätter" }]);
    serve(h, "5300", "fold", [{ ref: "5301", type: "file", title: "Blatt 1" }]);
    h.ilias.files.set("5301", pdf("eins"));
    h.ilias.files.set("5302", pdf("zwei"));
    await h.sync();
    // An hour later S110's folder has a new sheet (due again in 1 h), S100's are unchanged (due in 2 h).
    h.clock.advance(3_600_000);
    serve(h, "5300", "fold", [{ ref: "5301", type: "file", title: "Blatt 1" }, { ref: "5302", type: "file", title: "Blatt 2" }]);
    await h.sync();
    h.clock.advance(3 * 3_600_000);
    h.ilias.latencyMs = 1_000;
    const startedAt = h.clock.now();
    await h.sync(6_000); // memberships and two roots, then room for two folders
    const listedNow = h.store.dump().containers.filter((row) => row.parentId !== null && (row.listedAt ?? 0) > startedAt).map((row) => row.id);
    expect(listedNow).toEqual(["1100", "5300"]);
  });
});

describe("syncDocuments: active and quiet courses", () => {
  const HOUR = 3_600_000;

  it("finds a weekly upload in a quiet folder of a running course within a day", async () => {
    const h = createHarness();
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Übungsblätter" }]);
    serve(h, "1100", "fold", [{ ref: "1101", type: "file", title: "Blatt 1" }]);
    h.ilias.files.set("1101", pdf("eins"));
    for (let hour = 0; hour <= 7 * 24; hour += 6) {
      await h.sync();
      h.clock.advance(6 * HOUR);
    }
    serve(h, "1100", "fold", [{ ref: "1101", type: "file", title: "Blatt 1" }, { ref: "1102", type: "file", title: "Blatt 2" }]);
    h.ilias.files.set("1102", pdf("zwei"));
    const found: number[] = [];
    for (let hour = 6; hour <= 24; hour += 6) {
      h.clock.advance(6 * HOUR);
      if ((await h.sync()).folders[0]?.newDocuments) found.push(hour);
    }
    expect(found).toHaveLength(1);
  });

  it("fetches a quiet course's start page only when it is due, not every run", async () => {
    const h = createHarness();
    oneCourse(h, [{ ref: "1101", type: "file", title: "Altklausur", props: ["pdf", "1.2 MB", "12. Okt 2025, 09:31"] }]);
    h.ilias.files.set("1101", pdf("alt"));
    await h.sync();
    const pagesOf = () => h.requests.filter((r) => !/sendfile/.test(r.url)).length;
    const before = pagesOf();
    h.clock.advance(10 * 60_000);
    await h.sync();
    expect(pagesOf() - before).toBe(1); // only the memberships page
    h.clock.advance(HOUR);
    expect((await h.sync()).listed).toBe(2);
  });
});

describe("syncDocuments: the course page", () => {
  const paragraph = (text: string) => `<p class="ilc_Paragraph ilc_text_block_Standard">${text}</p>`;
  const items = [{ ref: "1101", type: "file" as const, title: "Folien" }];

  it("keeps what the teacher wrote on a root and follows its changes, which are no sign of new material", async () => {
    const h = createHarness();
    oneCourse(h, items);
    serve(h, "1000", "crs", items, paragraph("Woche 1: Einführung"));
    h.ilias.files.set("1101", pdf("folien"));
    await h.sync();
    const root = () => h.store.dump().containers.find((row) => row.id === "1000");
    expect(root()?.page).toEqual([{ kind: "paragraph", lines: ["Woche 1: Einführung"] }]);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    const changedAt = root()?.changedAt;
    serve(h, "1000", "crs", items, paragraph("Woche 1: Einführung") + paragraph("Woche 2: Märkte"));
    h.clock.advance(3 * 3_600_000);
    await h.sync();
    expect(root()?.page).toHaveLength(2);
    expect([root()?.changedAt, root()?.intervalMs]).toEqual([changedAt, 4 * 3_600_000]);
  });
});
