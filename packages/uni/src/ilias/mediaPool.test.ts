import { describe, expect, it } from "vitest";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import noAccess from "../../fixtures/ilias-pages/no-access.html?raw";
import { parseHtml } from "../html/tree";
import { readMediaPool, type PoolPage } from "./mediaPool";
import { asPoolFolder, POOL, poolRows, videoRow, withMediaInfo, withPoolRows } from "./testing";

const I = "https://ovidius.uni-tuebingen.de";
const PAGE_URL = `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&ref_id=9600000`;
const preview = (ref: string, id: string) =>
  `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=showPreview&ref_id=${ref}&mepitem_id=${id}`;

const read = (html: string, folderId: string | null = null, refId = POOL.ref) =>
  readMediaPool(parseHtml(html), PAGE_URL, { refId, folderId });
function page(html: string, folderId: string | null = null, refId = POOL.ref): PoolPage {
  const result = read(html, folderId, refId);
  if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}: ${result.signature}`);
  return result.value;
}
const reason = (html: string, folderId: string | null = null) => {
  const result = read(html, folderId);
  return result.kind === "ok"
    ? "ok"
    : `${result.kind}:${result.signature.slice(result.signature.lastIndexOf(";") + 1)}`;
};

describe("readMediaPool", () => {
  it("reads root folders, folder videos with media info, snippets, unknown types and empty pools", () => {
    const root = page(POOL.root);
    expect(root.items.map((i) => [i.id, i.type, i.kind])).toEqual([
      ["mep:9600000:9600005", "mepfold", "folder"],
      ["mep:9600000:9600006", "mepfold", "folder"],
      ["mep:9600000:9600007", "mepfold", "folder"],
    ]);

    const videos = page(POOL.folder, POOL.folderId);
    expect(videos.items.map((i) => [i.id, i.type, i.url])).toEqual(
      ["9600016", "9600017", "9600018"].map((id) => [`mep:9600000:${id}`, "mob", preview("9600000", id)]),
    );

    const rich = withMediaInfo(videoRow("9600021", "Teil 2", "teil2.mp4"), {
      more: ", Größe: 640x480",
      notes: ["Beschriftung: Hinweis"],
      fullscreen: "teil2-voll.mp4",
    });
    expect(page(withPoolRows(POOL.folder, [rich], { from: 1, to: 1, total: 1 }), POOL.folderId).items[0]).toMatchObject(
      {
        properties: ["teil2.mp4", "video/mp4", "Größe: 640x480", "teil2-voll.mp4"],
        description: "Beschriftung: Hinweis",
      },
    );

    expect(page(POOL.snippet, null, POOL.snippetRef).items[0]).toMatchObject({ type: "pg", title: "Entwurf" });
    const [snip = ""] = poolRows(POOL.snippet);
    expect(
      page(
        withPoolRows(POOL.snippet, [snip.replace("icon_pg.svg", "icon_xnew.svg")], { from: 1, to: 1, total: 1 }),
        null,
        POOL.snippetRef,
      ).items[0],
    ).toMatchObject({ type: "xnew", kind: "link", url: preview("9700000", "9700005") });
    expect(page(withPoolRows(POOL.snippet, [], null), null, POOL.snippetRef).items).toEqual([]);
  });

  it("handles paging links and fails closed on mismatches, broken markup, cycles, login and no-access", () => {
    const nav = `${I}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdNode=l6:q9&cmdClass=ilObjMediaPoolGUI&cmd=listMedia&ref_id=9600000&mepitem_id=9600005&mepfold_table_nav=:asc:3`;
    expect(
      page(withPoolRows(POOL.folder, poolRows(POOL.folder), { from: 1, to: 3, total: 5 }, nav), POOL.folderId).next,
    ).toBe(nav);
    expect(reason(withPoolRows(POOL.folder, poolRows(POOL.folder), { from: 1, to: 3, total: 5 }), POOL.folderId)).toBe(
      "unknown:pool=next",
    );
    expect(reason(POOL.folder)).toBe("unknown:mismatch=folder");
    expect(reason(asPoolFolder(POOL.folder, "9600006"), POOL.folderId)).toBe("unknown:mismatch=folder");
    expect(read(folder).kind).toBe("unknown");
    expect(reason(POOL.root.replace(/ilMepListRow/g, "ilMepRow"))).toBe("unknown:pool=rows");
    const self = poolRows(POOL.root)[0]?.replace(/9600005/g, POOL.folderId) ?? "";
    expect(reason(withPoolRows(POOL.folder, [self], { from: 1, to: 1, total: 1 }), POOL.folderId)).toBe(
      "unknown:pool=cycle",
    );
    expect([read(iliasLogin).kind, read(noAccess).kind]).toEqual(["login", "no-access"]);
  });
});
