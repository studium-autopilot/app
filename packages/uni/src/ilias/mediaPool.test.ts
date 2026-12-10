import { describe, expect, it } from "vitest";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import noAccess from "../../fixtures/ilias-pages/no-access.html?raw";
import { parseHtml } from "../html/tree";
import { poolNodeId, poolNodeOf, readMediaPool, type PoolPage } from "./mediaPool";
import { asPool, asPoolFolder, POOL, poolRows, videoRow, withMediaInfo, withPoolRows } from "./testing";

const I = "https://ovidius.uni-tuebingen.de";
const PAGE_URL = `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&ref_id=9600000`;
const preview = (ref: string, id: string) =>
  `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=showPreview&ref_id=${ref}&mepitem_id=${id}`;
const listMedia = (ref: string, id: string) =>
  `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=listMedia&ref_id=${ref}&mepitem_id=${id}`;

const read = (html: string, folderId: string | null = null, refId = POOL.ref) => readMediaPool(parseHtml(html), PAGE_URL, { refId, folderId });
function page(html: string, folderId: string | null = null, refId = POOL.ref): PoolPage {
  const result = read(html, folderId, refId);
  if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}: ${result.signature}`);
  return result.value;
}
const reason = (html: string, folderId: string | null = null) => {
  const result = read(html, folderId);
  return result.kind === "ok" ? "ok" : `${result.kind}:${result.signature.slice(result.signature.lastIndexOf(";") + 1)}`;
};

describe("readMediaPool on the measured pages", () => {
  it("reads a pool's root: its folders, each opening its own page", () => {
    const root = page(POOL.root);
    expect(root.items.map((item) => [item.id, item.type, item.kind, item.title, item.refId])).toEqual([
      ["mep:9600000:9600005", "mepfold", "folder", "Woche 1 (Abschnitt 1-6)", null],
      ["mep:9600000:9600006", "mepfold", "folder", "Woche 10 (Abschnitt 60 bis 65)", null],
      ["mep:9600000:9600007", "mepfold", "folder", "Woche 11 (Abschnitt 66 bis 72)", null],
    ]);
    expect(root.items[0]?.url).toBe(listMedia("9600000", "9600005"));
    expect([root.rows, root.next, root.permalink.type, root.permalink.refId]).toEqual([{ from: 1, to: 3, total: 3 }, null, "mep", "9600000"]);
  });

  it("reads a pool folder: videos with file name and format, opening their preview, never a file", () => {
    const videos = page(POOL.folder, POOL.folderId);
    expect(videos.items.map((item) => [item.id, item.type, item.kind, item.title, item.properties, item.description])).toEqual([
      ["mep:9600000:9600016", "mob", "link", "Aufgabe datei-207.mp4", ["datei-139.mp4", "video/mp4"], ""],
      ["mep:9600000:9600017", "mob", "link", "Aufgabe datei-927.mp4", ["datei-898.mp4", "video/mp4"], ""],
      ["mep:9600000:9600018", "mob", "link", "Aufgabe datei-463.mp4", ["datei-654.mp4", "video/mp4"], ""],
    ]);
    expect(videos.items.map((item) => item.url)).toEqual(["9600016", "9600017", "9600018"].map((id) => preview("9600000", id)));
    expect(videos.items.every((item) => item.extension === null && item.size === null && !/deliver/.test(item.url ?? ""))).toBe(true);
    expect(videos.rows).toEqual({ from: 1, to: 3, total: 3 });
  });

  it("keeps what ILIAS writes about a video: further facts, its caption and keywords below, a full-screen item", () => {
    const row = withMediaInfo(videoRow("9600021", "Teil 2", "teil2.mp4"), {
      more: ", Größe: 640x480",
      notes: ["Beschriftung: Korrektur: in Minute 12 gilt 0,5", "Schlagwörter: Regression, Test"],
      fullscreen: "teil2-voll.mp4",
    });
    const [video] = page(withPoolRows(POOL.folder, [row], { from: 1, to: 1, total: 1 }), POOL.folderId).items;
    expect(video?.properties).toEqual(["teil2.mp4", "video/mp4", "Größe: 640x480", "teil2-voll.mp4"]);
    expect(video?.description).toBe("Beschriftung: Korrektur: in Minute 12 gilt 0,5\nSchlagwörter: Regression, Test");
    expect(JSON.stringify(video)).not.toMatch(/Standardansicht|Vollbild|Bytes/);
  });

  it("reads a content snippet as an item of type pg", () => {
    const snippets = page(POOL.snippet, null, POOL.snippetRef);
    expect(snippets.items).toMatchObject([
      { id: "mep:9700000:9700005", type: "pg", kind: "link", title: "Entwurf", properties: [], url: preview("9700000", "9700005") },
    ]);
  });

  it("keeps a row of a type it doesn't know as an item with its preview link", () => {
    const [row = ""] = poolRows(POOL.snippet);
    const unknown = page(withPoolRows(POOL.snippet, [row.replace("icon_pg.svg", "icon_xnew.svg")], { from: 1, to: 1, total: 1 }), null, POOL.snippetRef);
    expect(unknown.items).toMatchObject([{ type: "xnew", kind: "link", url: preview("9700000", "9700005") }]);
  });

  it("reads a folder page that lists folders too", () => {
    const rows = [poolRows(POOL.root)[1] ?? "", videoRow("9600020", "Einführung", "einfuehrung.m4v")];
    const mixed = page(withPoolRows(POOL.folder, rows, { from: 1, to: 2, total: 2 }), POOL.folderId);
    expect(mixed.items.map((item) => [item.type, item.kind, item.properties])).toEqual([
      ["mepfold", "folder", []], ["mob", "link", ["einfuehrung.m4v", "video/mp4"]],
    ]);
  });

  it("reads an empty table as an empty pool", () => {
    expect(page(withPoolRows(POOL.snippet, [], null), null, POOL.snippetRef)).toMatchObject({ items: [], rows: null, next: null });
    expect(page(withPoolRows(POOL.snippet, [], { from: 0, to: 0, total: 0 }), null, POOL.snippetRef).items).toEqual([]);
  });
});

describe("readMediaPool: more rows than one page shows", () => {
  const nav = `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&cmd=listMedia&ref_id=9600000` +
    "&mepitem_id=9600005&mepfold_table_nav=:asc:3";

  it("offers the table's link to the next rows, never a rows-per-page link", () => {
    const first = page(withPoolRows(POOL.folder, poolRows(POOL.folder), { from: 1, to: 3, total: 5 }, nav), POOL.folderId);
    expect([first.items.length, first.rows, first.next]).toEqual([3, { from: 1, to: 3, total: 5 }, nav]);
    expect(first.next).not.toMatch(/_trows=/);
  });

  it("is unknown when more rows exist and no link leads to them, or the footer doesn't match the rows", () => {
    expect(reason(withPoolRows(POOL.folder, poolRows(POOL.folder), { from: 1, to: 3, total: 5 }), POOL.folderId)).toBe("unknown:pool=next");
    const elsewhere = nav.replace(":3", ":40");
    expect(reason(withPoolRows(POOL.folder, poolRows(POOL.folder), { from: 1, to: 3, total: 5 }, elsewhere), POOL.folderId)).toBe("unknown:pool=next");
    expect(reason(withPoolRows(POOL.folder, poolRows(POOL.folder), { from: 1, to: 4, total: 5 }, nav), POOL.folderId)).toBe("unknown:pool=footer");
    expect(reason(withPoolRows(POOL.folder, poolRows(POOL.folder), null), POOL.folderId)).toBe("unknown:pool=footer");
    expect(reason(withPoolRows(POOL.folder, [], { from: 1, to: 3, total: 3 }), POOL.folderId)).toBe("unknown:pool=footer");
  });
});

describe("readMediaPool fails closed", () => {
  it("is unknown for another folder, another pool or the root asked as a folder", () => {
    expect(reason(POOL.folder)).toBe("unknown:mismatch=folder");
    expect(reason(POOL.root, POOL.folderId)).toBe("unknown:mismatch=folder");
    expect(reason(asPoolFolder(POOL.folder, "9600006"), POOL.folderId)).toBe("unknown:mismatch=folder");
    expect(read(POOL.root, null, "9600099").signature).toMatch(/;mismatch=permalink$/);
    expect(reason(asPool(POOL.snippet, "9700000", "9600000"))).toBe("ok");
  });

  it("is unknown for a page that isn't a pool's folder view, and says why without any value", () => {
    const repositoryFolder = read(folder);
    expect(repositoryFolder.kind).toBe("unknown");
    const renamedRows = read(POOL.root.replace(/ilMepListRow/g, "ilMepRow"));
    expect([renamedRows.kind, renamedRows.signature.endsWith(";pool=rows")]).toEqual(["unknown", true]);
    const renamedPreview = reason(POOL.folder.replace(/il\.MediaPool\.preview/g, "il.MediaPool.show"), POOL.folderId);
    expect(renamedPreview).toBe("unknown:pool=untitled");
    expect(reason(POOL.root.replace(/mepfold9600004/g, "mepall9600004"))).toBe("unknown:pool=table");
    for (const result of [repositoryFolder, renamedRows]) expect(result.signature).not.toMatch(/9600|Woche|datei|ovidius/i);
  });

  it("is unknown for a folder listing itself or a folder above it", () => {
    const self = poolRows(POOL.root)[0]?.replace(/9600005/g, POOL.folderId) ?? "";
    expect(reason(withPoolRows(POOL.folder, [self], { from: 1, to: 1, total: 1 }), POOL.folderId)).toBe("unknown:pool=cycle");
    const rootRow = poolRows(POOL.root)[0]?.replace(/9600005/g, "1") ?? "";
    expect(reason(withPoolRows(POOL.folder, [rootRow], { from: 1, to: 1, total: 1 }), POOL.folderId)).toBe("unknown:pool=cycle");
  });

  it("passes on the login and access pages", () => {
    expect(read(iliasLogin).kind).toBe("login");
    expect(read(noAccess).kind).toBe("no-access");
  });
});

describe("pool node ids", () => {
  it("round-trip, and nothing else reads as one", () => {
    expect(poolNodeOf(poolNodeId("9600000", "9600005"))).toEqual({ poolRef: "9600000", itemId: "9600005" });
    expect([poolNodeOf("9600000"), poolNodeOf("mob:a.mp4@1"), poolNodeOf("mep:1:x")]).toEqual([null, null, null]);
  });
});
