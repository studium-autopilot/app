import { describe, expect, it } from "vitest";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import { UniError } from "../errors";
import { html } from "../http/fakeTransport";
import { tempPathOf } from "./fileSystem";
import { recoverAfterRestore, removeDownloads } from "./localFiles";
import { markSeen } from "./queries";
import { syncDocuments } from "./sync";
import { downloadDocument } from "./tap";
import { B110_FOLDER, createHarness, documentFiles, oneCourse, pdf, serve, type Harness, type PageItem } from "./testing";

const HOUR = 3_600_000;
const file = (ref: string, title: string, props = ["pdf", "1.2 MB", "12. Okt 2026, 09:31"]): PageItem => ({ ref, type: "file", title, props });
const rowOf = (h: Harness, id: string) => h.store.dump().documents.find((row) => row.id === id);
const containerOf = (h: Harness, id: string) => h.store.dump().containers.find((row) => row.id === id);

/** B110 with two folders of one file each. */
async function twoFolders(options: Parameters<typeof createHarness>[0] = {}): Promise<Harness> {
  const h = createHarness(options);
  oneCourse(h, [{ ref: "1100", type: "fold", title: "Folien" }, { ref: "1200", type: "fold", title: "Übungen" }]);
  serve(h, "1100", "fold", [file("1101", "Kapitel 1")]);
  serve(h, "1200", "fold", [file("1201", "Blatt 1")]);
  h.ilias.files.set("1101", pdf("eins"));
  h.ilias.files.set("1201", pdf("blatt"));
  return h;
}

const noneRemoved = (h: Harness) =>
  h.store.dump().documents.every((row) => row.removedAt === null) && h.store.dump().containers.every((row) => row.removedAt === null);

describe("errors mid-run", () => {
  it("ends the run on 429, stores the backoff and marks nothing gone", async () => {
    const h = await twoFolders();
    await h.sync();
    serve(h, "1100", "fold", []);
    h.ilias.intercept = (request) => (/ref_id=1100\b/.test(request.url) ? { status: 429, headers: { "retry-after": "120" }, body: "" } : null);
    h.clock.advance(2 * HOUR);
    const report = await h.sync();
    expect(report.stop).toEqual({ reason: "unavailable", status: 429, until: h.clock.now() + 120_000 });
    expect(noneRemoved(h)).toBe(true);
    expect(h.store.dump().syncState).toMatchObject({ backoffUntil: h.clock.now() + 120_000, unavailableRuns: 1 });

    const sent = h.requests.length;
    h.clock.advance(60_000);
    expect((await h.sync()).stop).toEqual({ reason: "backoff", until: h.clock.now() + 60_000 });
    expect(h.requests.length).toBe(sent);

    h.ilias.intercept = null;
    h.clock.advance(61_000);
    const after = await h.sync();
    expect([after.stop, rowOf(h, "1101")?.removedAt]).toEqual([null, h.clock.now()]);
    expect(h.store.dump().syncState).toMatchObject({ backoffUntil: null, unavailableRuns: 0 });
  });

  it("ends the run when the login fails mid-run, without marking anything", async () => {
    const h = await twoFolders({ loginResult: { kind: "done", outcome: { kind: "rejected" } } });
    await h.sync();
    serve(h, "1100", "fold", []);
    h.ilias.intercept = (request) => (/ref_id=1100\b/.test(request.url) ? html(iliasLogin) : null);
    h.clock.advance(2 * HOUR);
    const report = await h.sync();
    expect(report.stop).toEqual({ reason: "login", attempt: { kind: "done", outcome: { kind: "rejected" } } });
    expect(noneRemoved(h)).toBe(true);
  });

  it("counts nothing as read when ILIAS answers 503 on every page (maintenance) or refuses the login", async () => {
    const down = await twoFolders();
    await down.sync();
    down.ilias.intercept = () => ({ status: 503, headers: {}, body: "<html><body>Wartung</body></html>" });
    down.clock.advance(2 * HOUR);
    const maintenance = await down.sync();
    expect([maintenance.stop?.reason, maintenance.listed, maintenance.downloaded]).toEqual(["unavailable", 0, 0]);

    const refused = await twoFolders({ loginResult: { kind: "done", outcome: { kind: "rejected" } } });
    refused.ilias.intercept = () => html(iliasLogin);
    const locked = await refused.sync();
    expect([locked.stop?.reason, locked.listed, locked.downloaded]).toEqual(["login", 0, 0]);
  });

  it("crawls the known courses when the memberships page isn't recognised, and keeps them", async () => {
    const h = await twoFolders();
    await h.sync();
    h.ilias.pages.set("memberships", "<html><body><p>Wartungsarbeiten</p></body></html>");
    h.clock.advance(2 * HOUR);
    const report = await h.sync();
    // The memberships page came but wasn't read: it isn't counted, the course and its two folders are.
    expect([report.problems.listings, report.removedCourses, report.listed]).toEqual([{ unknown: 1 }, 0, 3]);
    expect(h.store.dump().courses[0]?.removedAt).toBeNull();
  });

  it("asks a failing folder of a running course again only after its retry delay, also a day after its last good listing", async () => {
    const h = await twoFolders();
    await h.sync();
    h.clock.advance(25 * HOUR);
    h.ilias.pages.set("1200", "<html><body>kaputt</body></html>");
    const asked = () => h.requests.filter((request) => /ref_id=1200\b/.test(request.url)).length;
    const before = asked();
    for (let run = 0; run < 6; run++) {
      await h.sync();
      h.clock.advance(5 * 60_000);
    }
    expect(asked() - before).toBe(2); // at once, and again after 15 min
    expect(containerOf(h, "1200")).toMatchObject({ failures: 2, problem: "unknown" });
  });

  it("stops offline on network errors and when aborted", async () => {
    const h = await twoFolders();
    h.ilias.intercept = () => {
      throw new Error("offline");
    };
    expect((await h.sync()).stop).toEqual({ reason: "offline" });
    h.ilias.intercept = null;
    const signal = { aborted: true, addEventListener: () => undefined, removeEventListener: () => undefined };
    const { client, store, fs, pageTexts, clock, catalog } = h;
    const report = await syncDocuments({ client, store, fs, pageTexts, clock, catalog, budget: { ms: 60_000 }, signal });
    expect(report.stop).toEqual({ reason: "aborted" });
  });

  it("stops at the first page ILIAS closed to this network (no eduVPN), marks nothing gone and keeps the schedule", async () => {
    const h = await twoFolders();
    await h.sync();
    serve(h, "1100", "fold", []);
    const before = h.store.dump();
    h.clock.advance(2 * HOUR);
    const sent = h.requests.length;
    h.ilias.intercept = () => {
      throw new UniError("vpn-required", { host: "ovidius.uni-tuebingen.de" });
    };
    const report = await h.sync();
    expect(report.stop).toEqual({ reason: "vpn-required" });
    // The run ends at its first request: nothing retried, no folder counted as failed, no backoff.
    expect(h.requests.length - sent).toBe(1);
    expect(noneRemoved(h)).toBe(true);
    expect(h.store.dump().containers).toEqual(before.containers);
    expect(h.store.dump().syncState).toEqual(before.syncState);
    // A tap download gets the same stop, for the toast and the refresh line.
    expect(await downloadDocument("1201", h)).toEqual({ kind: "stopped", stop: { reason: "vpn-required" } });
  });
});

describe("a course is complete only after every container was listed ok", () => {
  it("keeps the first sync open while a folder fails, and reports news only after it", async () => {
    const h = await twoFolders();
    h.ilias.pages.set("1200", "<html><body>kaputt</body></html>");
    const first = await h.sync();
    expect(h.store.dump().courses[0]?.completeAt).toBeNull();
    expect(first.folders[0]).toMatchObject({ firstSyncDocuments: 1, newDocuments: 0 });
    expect(containerOf(h, "1200")).toMatchObject({ listedAt: null, failures: 1 });

    serve(h, "1200", "fold", [file("1201", "Blatt 1")]);
    h.clock.advance(HOUR);
    const second = await h.sync();
    expect(second.folders[0]).toMatchObject({ firstSyncDocuments: 1, newDocuments: 0 });
    expect(h.store.dump().courses[0]?.completeAt).toBe(h.clock.now());

    serve(h, "1200", "fold", [file("1201", "Blatt 1"), file("1202", "Blatt 2")]);
    h.ilias.files.set("1202", pdf("zwei"));
    h.clock.advance(2 * HOUR);
    const third = await h.sync();
    expect(third.folders[0]).toMatchObject({ firstSyncDocuments: 0, newDocuments: 1 });
  });

  it("doesn't let a folder that never reads hold the course in its first sync", async () => {
    const h = await twoFolders();
    h.ilias.pages.set("1200", "<html><body>kaputt</body></html>");
    for (let run = 0; run < 3; run++) {
      await h.sync();
      h.clock.advance(HOUR);
    }
    expect(containerOf(h, "1200")).toMatchObject({ listedAt: null, failures: 3 });
    expect(h.store.dump().courses[0]?.completeAt).not.toBeNull();

    serve(h, "1100", "fold", [file("1101", "Kapitel 1"), file("1102", "Kapitel 2")]);
    h.ilias.files.set("1102", pdf("zwei"));
    h.clock.advance(24 * HOUR);
    expect((await h.sync()).folders[0]).toMatchObject({ firstSyncDocuments: 0, newDocuments: 1 });
  });
});

describe("the 50 MB limit", () => {
  it("lists larger files as remote for a tap, and stops unknown sizes at the limit", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Vorlesung 1", ["mp4", "60 MB", "12. Okt 2026, 09:31"]), file("1002", "Aufzeichnung", ["mp4", "12. Okt 2026, 09:31"])]);
    h.ilias.files.set("1001", "sixty megabytes");
    h.ilias.files.set("1002", "x".repeat(50_000_001));
    const report = await h.sync();
    expect(h.requests.some((request) => /ref_id=1001\b/.test(request.url) && /sendfile/.test(request.url))).toBe(false);
    expect([rowOf(h, "1001")?.file, rowOf(h, "1002")?.file, rowOf(h, "1002")?.oversize]).toEqual(["remote", "remote", true]);
    expect([report.stop, report.pending.downloads, documentFiles(h.fs)]).toEqual([null, 0, []]);

    const tapped = await downloadDocument("1001", { client: h.client, store: h.store, fs: h.fs, pageTexts: h.pageTexts, clock: h.clock });
    expect(tapped).toEqual({ kind: "ok", path: `${B110_FOLDER}/B110 Vorlesung 1.mp4`, newVersion: null });
    expect(rowOf(h, "1001")?.file).toBe("local");
  });
});

describe("crashes and missing files", () => {
  it("cleans up when the move into place fails, and downloads again after the retry delay", async () => {
    const h = await twoFolders();
    h.fs.failMove = (from) => from.startsWith("tmp/") && from.includes("1101");
    const report = await h.sync();
    expect(report.problems.downloads).toEqual({ "file-system": 1 });
    expect(h.fs.files.has(tempPathOf("1101"))).toBe(false);
    expect(rowOf(h, "1101")).toMatchObject({ file: "remote", sha256: null, failures: 1, downloadStartedAt: null });
    h.fs.failMove = null;
    h.clock.advance(HOUR);
    await h.sync();
    expect(rowOf(h, "1101")).toMatchObject({ file: "local", failures: 0 });
  });

  it("recovers a download a crash cut off, before and after the move", async () => {
    const h = await twoFolders();
    await h.sync();
    // Crash while a new version was downloading: the row says "downloading", the temp file is still there.
    const local = rowOf(h, "1101");
    if (!local) throw new Error("missing row");
    await h.store.putDocument({ ...local, file: "downloading", downloadStartedAt: h.clock.now() });
    h.fs.files.set(tempPathOf("1101"), "half a file");
    // Crash right after the first move of 1201: the file is in place, the row was never updated.
    const second = rowOf(h, "1201");
    if (!second) throw new Error("missing row");
    await h.store.putDocument({ ...second, file: "downloading", downloadStartedAt: h.clock.now(), sha256: null, bytes: null, fileListing: null });
    h.clock.advance(10 * 60_000);
    await h.sync();
    expect(h.fs.files.has(tempPathOf("1101"))).toBe(false);
    expect(rowOf(h, "1101")).toMatchObject({ file: "local", sha256: local.sha256 });
    expect(rowOf(h, "1201")).toMatchObject({ file: "local", name: "B110 Blatt 1.pdf", sha256: second.sha256 });
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Folien/B110 Kapitel 1.pdf`, `${B110_FOLDER}/Übungen/B110 Blatt 1.pdf`]);
  });

  it("finishes a folder rename the app was killed in, instead of taking its files for deleted ones", async () => {
    const h = await twoFolders();
    await h.sync();
    // ILIAS renames a folder; the app dies after the move on disk, before the row is written.
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Vorlesungsfolien" }, { ref: "1200", type: "fold", title: "Übungen" }]);
    const { putContainer } = h.store;
    h.store.putContainer = async (row) => {
      if (row.title === "Vorlesungsfolien") throw new Error("killed");
      return putContainer(row);
    };
    h.clock.advance(60_000);
    await h.sync();
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/Vorlesungsfolien/B110 Kapitel 1.pdf`);
    expect(containerOf(h, "1100")?.name).toBe("Folien");

    h.store.putContainer = putContainer;
    h.clock.advance(60_000);
    expect((await h.sync()).deletedByStudent).toBe(0);
    expect(containerOf(h, "1100")?.name).toBe("Vorlesungsfolien");
    expect(rowOf(h, "1101")).toMatchObject({ file: "local", deletedAt: null });
    expect(h.store.dump().syncState.moving).toBeNull();
  });

  it("finishes a file rename the app was killed in", async () => {
    const h = await twoFolders();
    await h.sync();
    serve(h, "1100", "fold", [file("1101", "Kapitel 1 (neu)")]);
    const { putDocument } = h.store;
    h.store.putDocument = async (row) => {
      if (row.title === "Kapitel 1 (neu)") throw new Error("killed");
      return putDocument(row);
    };
    h.clock.advance(2 * HOUR);
    await h.sync();
    expect(documentFiles(h.fs)).toContain(`${B110_FOLDER}/Folien/B110 Kapitel 1 (neu).pdf`);
    expect(rowOf(h, "1101")?.name).toBe("B110 Kapitel 1.pdf");

    h.store.putDocument = putDocument;
    h.clock.advance(60_000);
    expect((await h.sync()).deletedByStudent).toBe(0);
    expect(rowOf(h, "1101")).toMatchObject({ file: "local", deletedAt: null, name: "B110 Kapitel 1 (neu).pdf" });
  });

  it("leaves a file the student deleted deleted, but downloads everything again after a restore", async () => {
    const h = createHarness();
    const items = Array.from({ length: 12 }, (_, index) => file(String(1001 + index), `Folie ${index + 1}`));
    oneCourse(h, items);
    for (const item of items) h.ilias.files.set(item.ref, pdf(item.title));
    await h.sync();
    await markSeen(h.store, ["1001"], h.clock);
    h.fs.files.delete(`${B110_FOLDER}/B110 Folie 1.pdf`);
    h.clock.advance(60_000);
    const deleted = await h.sync();
    expect(deleted.deletedByStudent).toBe(1);
    expect(rowOf(h, "1001")).toMatchObject({ file: "remote", deletedAt: h.clock.now() });
    expect(documentFiles(h.fs)).toHaveLength(11);

    // The app finds its device marker missing: a restored container, the database came back without the files.
    const kept = documentFiles(h.fs);
    const unchanged = await recoverAfterRestore(h.store, h.fs, h.clock);
    expect([unchanged.redownload, [...unchanged.onDisk].sort()]).toEqual([0, kept]);
    for (const path of kept) h.fs.files.delete(path);
    expect(await recoverAfterRestore(h.store, h.fs, h.clock)).toEqual({ redownload: 11, onDisk: [] });
    h.clock.advance(60_000);
    const restored = await h.sync();
    expect(restored.deletedByStudent).toBe(0);
    expect(documentFiles(h.fs)).toHaveLength(11);
    expect(restored.newVersions).toEqual([]);

    const tapped = await downloadDocument("1001", { client: h.client, store: h.store, fs: h.fs, pageTexts: h.pageTexts, clock: h.clock });
    expect([tapped.kind, rowOf(h, "1001")?.deletedAt]).toEqual(["ok", null]);
  });
});

describe("signing out", () => {
  it("deletes only what the sync downloaded, and its folders once they are empty", async () => {
    const h = createHarness();
    const folders = ["Folien", "Übungen", "Literatur"].map((title, index) => ({ ref: `1${index + 1}00`, type: "fold" as const, title }));
    oneCourse(h, folders);
    for (const folder of folders) {
      const ref = String(Number(folder.ref) + 1);
      serve(h, folder.ref, "fold", [file(ref, `${folder.title} 1`)]);
      h.ilias.files.set(ref, pdf(folder.title));
    }
    await h.sync();
    // The app's folder is the student's too: an own file at the top and one in a sync folder, and annotations on a download.
    h.fs.files.set("Documents/Lebenslauf.pdf", "own file");
    h.fs.files.set(`${B110_FOLDER}/Folien/Mitschrift.pdf`, "own notes");
    h.fs.files.set(`${B110_FOLDER}/Übungen/B110 Übungen 1.pdf`, `${pdf("Übungen")}|annotations`);

    expect(h.fs.dirs.has(`${B110_FOLDER}/Literatur`)).toBe(true);
    await removeDownloads(h.store, h.fs);
    expect(documentFiles(h.fs)).toEqual([
      `${B110_FOLDER}/Folien/Mitschrift.pdf`,
      `${B110_FOLDER}/Übungen/B110 Übungen 1.pdf`,
      "Documents/Lebenslauf.pdf",
    ]);
    expect(await h.fs.exists(`${B110_FOLDER}/Literatur`)).toBe(false);
    expect(await h.fs.exists(B110_FOLDER)).toBe(true);
  });
});
