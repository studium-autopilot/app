import { describe, expect, it } from "vitest";
import { asPool, asPoolFolder, POOL, videoRow, withPoolRows } from "../ilias/testing";
import { createHarness, documentFiles, I, oneCourse, pdf, viewRows, type Harness } from "./testing";

const DAY = 24 * 3_600_000;
const FOLDER_1 = "mep:9600000:9600005";
const preview = (id: string) =>
  `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=showPreview&ref_id=9600000&mepitem_id=${id}`;

function poolWorld(h: Harness): void {
  oneCourse(h, [
    { ref: "1001", type: "file", title: "Skript" },
    { ref: "9600000", type: "mep", title: "Videos zu den Aufgaben" },
    { ref: "9700000", type: "mep", title: "Bausteine" },
  ]);
  const { pages } = h.ilias;
  pages.set("9600000", POOL.root);
  pages.set(FOLDER_1, POOL.folder);
  const odd = videoRow("9600021", "Animation", "animation.gif").replace("icon_mob.svg", "icon_xnew.svg");
  pages.set(
    "mep:9600000:9600006",
    asPoolFolder(withPoolRows(POOL.folder, [odd], { from: 1, to: 1, total: 1 }), "9600006"),
  );
  pages.set("mep:9600000:9600007", asPoolFolder(withPoolRows(POOL.folder, [], null), "9600007"));
  pages.set("9700000", asPool(POOL.snippet, "9700000", "9700000"));
  h.ilias.files.set("1001", pdf("Kapitel 1"));
}

describe("media pools in Unterlagen", () => {
  it("lists pool folders, videos, snippets and unknown types with preview links, downloading nothing", async () => {
    const h = createHarness();
    poolWorld(h);
    const report = await h.sync();
    expect(report.stop).toBeNull();
    expect(documentFiles(h.fs)).toEqual(["Documents/B110 Einführung in die Betriebswirtschaftslehre/B110 Skript.pdf"]);
    expect(h.requests.filter((r) => /showPreview|deliver\.php|_trows=/.test(r.url))).toEqual([]);

    expect((await viewRows(h.store, FOLDER_1)).map((r) => r.kind === "item" && [r.type, r.title, r.iliasUrl])).toEqual([
      ["mob", "Aufgabe datei-207.mp4", preview("9600016")],
      ["mob", "Aufgabe datei-927.mp4", preview("9600017")],
      ["mob", "Aufgabe datei-463.mp4", preview("9600018")],
    ]);
    expect((await viewRows(h.store, "9700000")).map((r) => r.kind === "item" && [r.type, r.title])).toEqual([
      ["pg", "Entwurf"],
    ]);
    expect((await viewRows(h.store, "mep:9600000:9600006")).map((r) => r.kind === "item" && r.type)).toEqual(["xnew"]);
    expect(report.unknownTypes).toEqual({ xnew: 1 });
  });

  it("keeps prior items and marks folder unreadable when a pool page reads as unknown", async () => {
    const h = createHarness();
    poolWorld(h);
    await h.sync();
    h.ilias.pages.set(FOLDER_1, POOL.folder.replace(/ilMepListRow/g, "ilMepRow"));
    h.clock.advance(2 * DAY);
    expect((await h.sync()).problems.listings).toEqual({ unknown: 1 });
    expect(await viewRows(h.store, FOLDER_1)).toHaveLength(3);
    const folder = (await viewRows(h.store, "9600000")).find((r) => r.id === FOLDER_1);
    expect(folder?.kind === "folder" && folder.unreadable).toBe(true);
  });
});
