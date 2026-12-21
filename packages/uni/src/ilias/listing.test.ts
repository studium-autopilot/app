import { describe, expect, it } from "vitest";
import contentPage from "../../fixtures/ilias-pages/content-page.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import groupFolder from "../../fixtures/ilias-pages/group-folder.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import noAccess from "../../fixtures/ilias-pages/no-access.html?raw";
import session from "../../fixtures/ilias-pages/session.html?raw";
import { parseHtml } from "../html/tree";
import type { ContainerItem } from "./items";
import { readContainer, type ContainerListing } from "./listing";
import { withPageHeader } from "./testing";

const I = "https://ovidius.uni-tuebingen.de";
const TODAY = "2026-10-16";
const COURSE_URL = `${I}/ilias.php?baseClass=ilrepositorygui&ref_id=2000001`;

const read = (html: string, url = `${I}/ilias.php`, refId?: string) =>
  readContainer(parseHtml(html), url, { today: TODAY, ...(refId !== undefined ? { refId } : {}) });
function items(html: string, url?: string, refId?: string): ContainerItem[] {
  const result = read(html, url, refId);
  if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}: ${result.signature}`);
  return (result.value as ContainerListing).items;
}
const byTitle = (list: ContainerItem[], title: string) => list.find((item) => item.title === title);

describe("readContainer on fixtures", () => {
  it("reads course, folder, session, content page and group folder items with metadata and password stripping", () => {
    const list = items(course, COURSE_URL, "2000001");
    expect(list.map((item) => `${item.kind}:${item.type}`)).toEqual([
      "folder:fold",
      "file:file",
      "link:webr",
      "video:xvid",
      "session:sess",
      "session:sess",
      "file:file",
      "forum:frm",
      "test:tst",
      "other:lti",
      "folder:mep",
      "folder:grp",
      "folder:grp",
      "video:mob",
      "link:mob",
    ]);
    expect(byTitle(list, "Skript Kapitel 1")).toMatchObject({
      refId: "2000012",
      extension: "pdf",
      size: 1_110_000,
      modified: { date: "2026-10-12", minute: 571 },
      blockTitle: "00 - Vorlesung",
    });
    expect(byTitle(list, "Tutorium 2 (Anmeldung noch nicht offen)")).toMatchObject({
      refId: "2000045",
      type: "grp",
      url: null,
      member: false,
    });
    expect(byTitle(list, "Fremdes Video")).toMatchObject({ kind: "link", url: "https://videos.example.org/fremd.mp4" });
    expect(list.some((item) => item.title === "kein Eintrag")).toBe(false);

    const withPw = course
      .replace(">00 - Vorlesung</h2>", ">00 - Vorlesung (PW: Igel42)</h2>")
      .replace(">Skript Kapitel 1<", ">Skript Kapitel 1 (Passwort: Hallo99Welt)<");
    expect(JSON.stringify(items(withPw, COURSE_URL, "2000001"))).not.toMatch(/Igel42|Hallo99Welt/);

    expect(items(folder, `${I}/ilias.php`, "2000100").map((i) => [i.kind, i.refId, i.extension, i.version])).toEqual([
      ["folder", "2000101", null, null],
      ["file", "2000102", "pdf", null],
      ["file", "2000103", "pdf", 2],
      ["file", "2000104", "mp4", null],
      ["file", "2000105", "zip", null],
      ["video", "2000106", null, null],
    ]);
    expect(items(session, `${I}/ilias.php`, "2000030")).toHaveLength(2);
    expect(items(contentPage, `${I}/ilias.php`, "2000900").map((i) => i.id)).toEqual(["f2000901", "f2000902"]);
    expect(items(groupFolder, COURSE_URL).map((i) => [i.refId, i.member])).toEqual([
      ["3000021", false],
      ["3000024", true],
      ["3000025", null],
    ]);

    const descRead = read(withPageHeader(folder, "Tutorien (Passwort: Igel42)"), `${I}/ilias.php`, "2000100");
    expect(descRead.kind === "ok" && descRead.value.description).toBe("Tutorien");
  });
});

describe("readContainer fails closed", () => {
  it("maps login/no-access/not-found, rejects broken markup or unparsed items, and checks permalink/tab", () => {
    expect(read(iliasLogin).kind).toBe("login");
    expect(read(noAccess, `${I}/ilias.php`, "2000100").kind).toBe("no-access");
    const start = noAccess.replace(/<div class="alert alert-danger"[\s\S]*?zuzugreifen\.<\/div>/, "");
    expect(read(start, `${I}/goto.php/root/1`, "2000100").kind).toBe("not-found");

    const empty = folder.replace(/<div {2}id="bl_cntr_1"[\s\S]*?<\/ul>\s*<\/div>/, "");
    expect(read(empty, `${I}/ilias.php`, "2000100")).toMatchObject({ kind: "ok", value: { items: [] } });

    for (const mutated of [
      folder.split("il_ContainerItemTitle").join("renamed"),
      folder.split('class="il_ItemProperty"').join('class="il-property"'),
      folder.replace('id="il_center_col"', 'id="center"'),
      course.replace(
        '<div class="il_ContainerItemTitle form-inline"><h3 class="il_ContainerItemTitle">Tutorium 2',
        '<div class="x"><h3 class="x">Tutorium 2',
      ),
    ]) {
      expect(read(mutated, `${I}/ilias.php`).kind).toBe("unknown");
    }

    expect(read(folder, `${I}/ilias.php`, "2000999")).toMatchObject({
      kind: "unknown",
      signature: expect.stringContaining("mismatch=permalink"),
    });
    const info = course.replace('<li id="tab_view_content" class="active"', '<li id="tab_view_content" class=""');
    expect(read(info, COURSE_URL, "2000001")).toMatchObject({
      kind: "unknown",
      signature: expect.stringContaining("mismatch=tab"),
    });
  });
});
