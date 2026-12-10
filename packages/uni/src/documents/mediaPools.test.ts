/**
 * Media pools in Unterlagen (`ilias/mediaPool.ts`): a pool is a folder, its pool folders are folders, its videos and snippets are
 * items that open ILIAS's preview. Nothing of a pool is downloaded, and nothing of it reaches a notification.
 */
import { describe, expect, it } from "vitest";
import { asPool, asPoolFolder, POOL, poolRows, videoRow, withPoolRows } from "../ilias/testing";
import { createHarness, documentFiles, I, oneCourse, pdf, viewRows, type Harness } from "./testing";
import { documentsView } from "./queries";

const DAY = 24 * 3_600_000;
const FOLDER_1 = "mep:9600000:9600005";
const preview = (id: string) =>
  `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=showPreview&ref_id=9600000&mepitem_id=${id}`;

/** B110 with a script, the measured pool 9600000 (three folders: three videos, one of a new type, none), an empty pool, a snippet pool. */
function poolWorld(h: Harness, withPools = true): void {
  oneCourse(h, [
    { ref: "1001", type: "file", title: "Skript" },
    ...(withPools ? [
      { ref: "9600000", type: "mep" as const, title: "Videos zu den Aufgaben" },
      { ref: "9800000", type: "mep" as const, title: "Leerer Pool" },
      { ref: "9700000", type: "mep" as const, title: "Bausteine" },
    ] : []),
  ]);
  const { pages } = h.ilias;
  pages.set("9600000", POOL.root);
  pages.set(FOLDER_1, POOL.folder);
  const odd = videoRow("9600021", "Animation", "animation.gif").replace("icon_mob.svg", "icon_xnew.svg");
  pages.set("mep:9600000:9600006", asPoolFolder(withPoolRows(POOL.folder, [odd], { from: 1, to: 1, total: 1 }), "9600006"));
  pages.set("mep:9600000:9600007", asPoolFolder(withPoolRows(POOL.folder, [], null), "9600007"));
  pages.set("9800000", asPool(withPoolRows(POOL.snippet, [], null), "9700000", "9800000"));
  pages.set("9700000", POOL.snippet);
  h.ilias.files.set("1001", pdf("Kapitel 1"));
}

describe("media pools in Unterlagen", () => {
  it("lists a pool's folders and objects, each opening ILIAS's preview, and downloads nothing of it", async () => {
    const h = createHarness();
    poolWorld(h);
    const report = await h.sync();
    expect([report.stop, report.listed]).toEqual([null, 8]);
    expect(documentFiles(h.fs)).toEqual(["Documents/B110 Einführung in die Betriebswirtschaftslehre/B110 Skript.pdf"]);
    expect(h.requests.filter((r) => /showPreview|deliver\.php|_trows=/.test(r.url))).toEqual([]);

    const top = await viewRows(h.store, "module:B110");
    expect(top.map((row) => [row.kind, row.title, row.kind === "folder" && row.empty])).toEqual([
      ["document", "Skript", false], ["folder", "Videos zu den Aufgaben", false], ["folder", "Leerer Pool", true], ["folder", "Bausteine", false],
    ]);
    expect(top[1]?.kind === "folder" && top[1].iliasUrl).toBe(`${I}/goto.php/mep/9600000`);
    const folders = await viewRows(h.store, "9600000");
    expect(folders.map((row) => [row.kind, row.id, row.title, row.kind === "folder" && row.empty])).toEqual([
      ["folder", FOLDER_1, "Woche 1 (Abschnitt 1-6)", false],
      ["folder", "mep:9600000:9600006", "Woche 10 (Abschnitt 60 bis 65)", false],
      ["folder", "mep:9600000:9600007", "Woche 11 (Abschnitt 66 bis 72)", true],
    ]);
    expect(folders[0]?.kind === "folder" && folders[0].iliasUrl)
      .toBe(`${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=listMedia&ref_id=9600000&mepitem_id=9600005`);
    const videos = await viewRows(h.store, FOLDER_1);
    expect(videos.map((row) => row.kind === "item" && [row.type, row.title, row.properties, row.iliasUrl, row.ownLink])).toEqual([
      ["mob", "Aufgabe datei-207.mp4", ["datei-139.mp4", "video/mp4"], preview("9600016"), true],
      ["mob", "Aufgabe datei-927.mp4", ["datei-898.mp4", "video/mp4"], preview("9600017"), true],
      ["mob", "Aufgabe datei-463.mp4", ["datei-654.mp4", "video/mp4"], preview("9600018"), true],
    ]);
    expect((await viewRows(h.store, "9700000")).map((row) => row.kind === "item" && [row.type, row.title])).toEqual([["pg", "Entwurf"]]);
    // An object type the reader doesn't know is an item with its link, and counted.
    expect((await viewRows(h.store, "mep:9600000:9600006")).map((row) => row.kind === "item" && [row.type, row.iliasUrl]))
      .toEqual([["xnew", preview("9600021")]]);
    expect(report.unknownTypes).toEqual({ xnew: 1 });
    expect(h.store.dump().documents.map((row) => row.id)).toEqual(["1001"]);
  });

  it("shows a new video as news in the app, never as a notification", async () => {
    const h = createHarness();
    poolWorld(h);
    await h.sync();
    const fourth = videoRow("9600019", "Aufgabe datei-111.mp4", "datei-111.mp4");
    h.ilias.pages.set(FOLDER_1, withPoolRows(POOL.folder, [...poolRows(POOL.folder), fourth], { from: 1, to: 4, total: 4 }));
    h.clock.advance(2 * DAY);
    const report = await h.sync();
    // Notifications come only from new documents and new versions (docs/documents.md, "Report and notifications").
    expect(report.folders.every((folder) => folder.newDocuments === 0 && folder.newVersions === 0)).toBe(true);
    expect(report.newVersions).toEqual([]);
    const view = await documentsView(h.store);
    expect(view.changes.map((change) => [change.kind, change.node, change.entry?.title])).toEqual([["new", FOLDER_1, "Aufgabe datei-111.mp4"]]);
    expect(view.modules[0]).toMatchObject({ newItems: 1, newDocuments: 1 });
    expect(documentFiles(h.fs)).toHaveLength(1);
  });

  it("keeps what it knew when a pool page reads as unknown, and marks the folder unreadable", async () => {
    const h = createHarness();
    poolWorld(h);
    await h.sync();
    h.ilias.pages.set(FOLDER_1, POOL.folder.replace(/ilMepListRow/g, "ilMepRow"));
    h.clock.advance(2 * DAY);
    const report = await h.sync();
    expect(report.problems.listings).toEqual({ unknown: 1 });
    expect((await viewRows(h.store, FOLDER_1)).map((row) => row.title)).toHaveLength(3);
    const folder = (await viewRows(h.store, "9600000")).find((row) => row.id === FOLDER_1);
    expect(folder?.kind === "folder" && [folder.unreadable, folder.empty]).toEqual([true, false]);
  });

  it("turns a pool an older app kept as an item into a folder, without calling it new", async () => {
    const h = createHarness();
    poolWorld(h, false);
    await h.sync();
    // The state an app before pools left: the pool as an item of the course, listings of version 1 (pools came with 2).
    await h.store.putItem({ id: "9600000", courseId: "1000", parentId: "1000", type: "mep", title: "Videos zu den Aufgaben", description: "",
      properties: [], url: `${I}/ilias.php?baseClass=ilMediaPoolPresentationGUI&ref_id=9600000&cmd=`, position: 1, blockTitle: "", removedAt: null });
    for (const row of h.store.dump().containers) await h.store.putContainer({ ...row, listingVersion: 1 });
    await h.store.putSyncState({ ...(await h.store.syncState()), listingVersion: 1 });
    poolWorld(h);
    h.clock.advance(60_000);
    await h.sync();
    const view = await documentsView(h.store);
    expect(view.folders.get("module:B110")?.map((row) => `${row.kind}:${row.title}`)).toEqual([
      "document:Skript", "folder:Videos zu den Aufgaben", "folder:Leerer Pool", "folder:Bausteine",
    ]);
    expect(view.changes).toEqual([]);
  });
});
