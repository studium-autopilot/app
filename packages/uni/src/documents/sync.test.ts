import { describe, expect, it } from "vitest";
import contentPage from "../../fixtures/ilias-pages/content-page.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import groupFolder from "../../fixtures/ilias-pages/group-folder.html?raw";
import snippetPool from "../../fixtures/ilias-pages/media-pool-snippet.html?raw";
import memberships from "../../fixtures/ilias-pages/memberships.html?raw";
import session from "../../fixtures/ilias-pages/session.html?raw";
import type { SyncProgress } from "./sync";
import {
  containerPage,
  createHarness,
  documentFiles,
  entryName,
  pdf,
  viewModules,
  viewRows,
  type Harness,
} from "./testing";

const B110 = "Documents/B110 Einführung in die Betriebswirtschaftslehre";
const S100 = "Documents/S100 Mathematische Methoden der Wirtschaftswissenschaft";

function fixtureWorld(h: Harness): void {
  const { pages, files } = h.ilias;
  pages.set("memberships", memberships);
  pages.set("2000001", course);
  pages.set("2000011", folder.replace("fold\\/2000100", "fold\\/2000011"));
  pages.set("2000101", containerPage("2000101", "fold", [{ ref: "2000110", type: "file", title: "Lösung Blatt 1" }]));
  pages.set("2000030", session);
  pages.set(
    "2000031",
    containerPage("2000031", "sess", [
      { ref: "2000032", type: "file", title: "Übungsblatt 1", props: ["pdf", "252.23 KB", "Gestern, 11:47"] },
    ]),
  );
  pages.set("2000044", containerPage("2000044", "grp", [{ ref: "2000050", type: "file", title: "Tutorium Blatt 1" }]));
  pages.set("2000002", containerPage("2000002", "crs", [{ ref: "2000900", type: "copa", title: "Klausurinfos" }]));
  pages.set("2000900", contentPage);
  pages.set("2000003", containerPage("2000003", "crs", [{ ref: "2000301", type: "file", title: "Programm" }]));
  pages.set("2000045", groupFolder);
  pages.set("2000043", snippetPool.replace(/9700000/g, "2000043"));
  pages.set("3000024", containerPage("3000024", "grp", [{ ref: "3000100", type: "file", title: "Gruppenblatt" }]));
  pages.set("3000025", containerPage("3000025", "grp", []));
  for (const id of [
    "2000012",
    "2000032",
    "2000102",
    "2000103",
    "2000110",
    "2000201",
    "2000202",
    "2000050",
    "2000301",
    "3000100",
    "f2000901",
  ]) {
    files.set(id, pdf(`Datei ${id}`, "Seite zwei"));
  }
  files.set("2000104", "video bytes");
  files.set("2000105", "zip bytes");
  files.set("f2000902", "docx bytes");
  files.set("video0000000001.mp4", "page video bytes");
}

describe("syncDocuments", () => {
  it("mirrors the exact ILIAS folder tree with <Code> <ILIAS title> file names and keeps ILIAS order", async () => {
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
    const rows = await viewRows(h.store, "module:B110");
    expect(rows.map((row) => `${row.kind}:${entryName(row)}`)).toEqual([
      "folder:Vorlesungsfolien",
      "document:B110 Skript Kapitel 1.pdf",
      "item:Videoaufzeichnungen",
      "item:01 Einführungsvideo",
      "folder:2026-10-12, 10-15 - 11-45 - Vorlesung 1",
      "folder:2026-10-16, 14-15 - 15-45 - Übung 1",
      "item:Diskussionsforum",
      "item:Quiz 1",
      "item:Lernassistent",
      "folder:Videos zu den Aufgaben",
      "folder:Tutorium 1",
      "item:Tutorium 2 (Anmeldung noch nicht offen)",
      "document:B110 Begrüßung zur Vorlesung.mp4",
      "item:Fremdes Video",
    ]);
    expect((await viewModules(h.store)).map((f) => [f.name, f.documents, f.newDocuments])).toEqual([
      ["B110 Einführung in die Betriebswirtschaftslehre", 11, 11],
      ["S100 Mathematische Methoden der Wirtschaftswissenschaft", 2, 2],
      ["Gruppe 4", 1, 1],
      ["Ringvorlesung ohne Modulcode", 1, 1],
    ]);
  });

  it("revisits folders only when due, doubles intervals when unchanged and stays within budget", async () => {
    const h = createHarness();
    fixtureWorld(h);
    h.ilias.latencyMs = 1_000;
    const partial = await h.sync(15_000);
    expect(partial.stop).toEqual({ reason: "budget" });
    expect(partial.finishedAt - partial.startedAt).toBeLessThanOrEqual(15_000);
    h.ilias.latencyMs = 0;
    await h.sync();

    const before = h.requests.length;
    h.clock.advance(10 * 60_000);
    const quick = await h.sync();
    expect([quick.stop, quick.listed, quick.downloaded, h.requests.length - before]).toEqual([null, 5, 0, 5]);
    h.clock.advance(2 * 3_600_000);
    expect((await h.sync()).listed).toBe(14);
    expect(h.store.dump().containers.find((row) => row.id === "2000011")?.intervalMs).toBe(2 * 3_600_000);
  });

  it("leaves a revisit that comes due while it runs to the next run, so a listing once done stays done", async () => {
    const h = createHarness();
    fixtureWorld(h);
    await h.sync();
    // Every folder is due again an hour after the first sync; this run starts 2 s before and takes a second per request.
    h.clock.advance(3_600_000 - 2_000);
    h.ilias.latencyMs = 1_000;
    const told: SyncProgress[] = [];
    const quick = await h.sync(undefined, (progress) => told.push(progress));
    const listingEnds = told.findIndex((progress) => progress.toList === 0);
    expect(told.slice(listingEnds).every((progress) => progress.toList === 0)).toBe(true);
    // Done with what was due as it began; the folders that came due since are left for the next run (a background round goes on).
    expect([quick.stop, quick.listed]).toEqual([{ reason: "budget" }, 5]);
    expect(quick.pending.containers).toBeGreaterThan(0);
    h.ilias.latencyMs = 0;
    expect((await h.sync()).listed).toBeGreaterThan(5);
  });

  it("retries a fresh page video whose retry time comes while it runs, as only this run's link loads it", async () => {
    const h = createHarness();
    fixtureWorld(h);
    // The page video fails the first time: it waits an hour for its retry.
    h.ilias.files.delete("video0000000001.mp4");
    await h.sync();
    const failed = h.store
      .dump()
      .documents.find((row) => row.type === "mob" && row.file === "remote" && row.failures > 0);
    if (!failed) throw new Error("fixture: the page video did not fail");
    h.ilias.files.set("video0000000001.mp4", "page video bytes");
    // The next run starts just before that retry and takes a second per request: the video's page is listed after it came due.
    h.clock.set(failed.retryAt - 500);
    h.ilias.latencyMs = 1_000;
    await h.sync();
    expect(h.store.dump().documents.find((row) => row.id === failed.id)?.file).toBe("local");
  });

  it("counts as left what came due during its last writes, so a background round goes on for it", async () => {
    const h = createHarness();
    fixtureWorld(h);
    // One file fails: it waits an hour for its retry.
    h.ilias.files.delete("2000301");
    // The run's last writes (marking the courses it read completely) take past that hour.
    const putCourse = h.store.putCourse.bind(h.store);
    let late = false;
    h.store.putCourse = async (row) => {
      if (row.completeAt !== null && !late) {
        late = true;
        h.clock.advance(2 * 3_600_000);
      }
      await putCourse(row);
    };
    const report = await h.sync();
    expect(report.pending.downloads).toBe(1);
    expect(report.stop).toEqual({ reason: "budget" });
  });

  it("tells the listing ended before its first download starts, so the count shows while that file loads", async () => {
    const h = createHarness();
    fixtureWorld(h);
    // No groups: the courses' roots are the run's last listings, told while the groups' pass was still ahead.
    const noGroups = memberships.replace(
      /<li class="il-std-item-container">(?:(?!<li class="il-std-item-container">)[\s\S])*?icon_grp[\s\S]*?<\/div><\/li>/g,
      "",
    );
    expect(noGroups).not.toContain("icon_grp");
    h.ilias.pages.set("memberships", noGroups);
    await h.sync();
    h.clock.advance(10 * 60_000);
    // One new file in a course root, nothing else due: the run lists the roots, then loads that one file.
    h.ilias.pages.set(
      "2000003",
      containerPage("2000003", "crs", [
        { ref: "2000301", type: "file", title: "Programm" },
        { ref: "2000302", type: "file", title: "Programm Teil 2" },
      ]),
    );
    h.ilias.files.set("2000302", pdf("Datei 2000302", "Seite zwei"));
    const told: SyncProgress[] = [];
    let atDownload: SyncProgress | undefined;
    h.ilias.intercept = (request) => {
      if (/cmd=sendfile&ref_id=2000302\b/.test(request.url)) atDownload = told.at(-1);
      return null;
    };
    const report = await h.sync(undefined, (progress) => told.push(progress));
    expect(report.downloaded).toBe(1);
    expect(atDownload).toMatchObject({ toList: 0, downloaded: 0, queued: 1 });
  });

  it("counts a page video the last listing found in the total it tells, before it loads", async () => {
    const h = createHarness();
    fixtureWorld(h);
    await h.sync();
    h.clock.advance(10 * 60_000);
    // The run's last listing: a folder that now holds a page video and a new file.
    const video = `<figure class="ilc_media_cont_MediaContainer"><div class="ilc_Mob"><video class="il-video-player ilPageVideo" controls="controls"><source type="video/mp4" src="https://ovidius.uni-tuebingen.de/deliver.php/BEISPIELTOKEN0002/-/video0000000002.mp4" /></video></div><figcaption><div class="ilc_media_caption_MediaCaption">Lösungsweg</div></figcaption></figure>`;
    h.ilias.pages.set(
      "2000101",
      containerPage(
        "2000101",
        "fold",
        [
          { ref: "2000110", type: "file", title: "Lösung Blatt 1" },
          { ref: "2000111", type: "file", title: "Lösung Blatt 2" },
        ],
        video,
      ),
    );
    h.ilias.files.set("2000111", pdf("Datei 2000111", "Seite zwei"));
    h.ilias.files.set("video0000000002.mp4", "page video bytes");
    const folder = h.store.dump().containers.find((row) => row.id === "2000101");
    if (!folder) throw new Error("fixture: folder 2000101");
    await h.store.putContainer({ ...folder, nextVisitAt: h.clock.now() });
    const told: SyncProgress[] = [];
    const report = await h.sync(undefined, (progress) => told.push(progress));
    expect(report.downloaded).toBe(2);
    const counted = told.filter((progress) => progress.toList === 0 && progress.downloaded + progress.queued > 0);
    expect(counted.map((progress) => progress.downloaded + progress.queued)).toEqual(counted.map(() => 2));
  });

  it("tells how far it is: pages still to read until the listing ends, then a downloads' total that holds", async () => {
    const h = createHarness();
    fixtureWorld(h);
    const told: SyncProgress[] = [];
    const report = await h.sync(undefined, (progress) => told.push(progress));
    expect(told[0]).toMatchObject({ listed: 1, downloaded: 0 });
    expect(told[0]?.toList).toBeGreaterThan(0);
    const listingEnds = told.findIndex((progress) => progress.toList === 0);
    expect(listingEnds).toBeGreaterThan(0);
    const after = told.slice(listingEnds);
    expect(after.every((progress) => progress.toList === 0)).toBe(true);
    const totals = after.map((progress) => progress.downloaded + progress.queued);
    expect(new Set(totals).size).toBe(1);
    expect(told.at(-1)).toMatchObject({ listed: report.listed, downloaded: report.downloaded, queued: 0, toList: 0 });
    expect(told.map((progress) => progress.listed)).toEqual(
      [...told.map((progress) => progress.listed)].sort((a, b) => a - b),
    );
  });
});
