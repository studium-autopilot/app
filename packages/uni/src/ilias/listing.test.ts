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

const read = (html: string, url = `${I}/ilias.php`, refId?: string) => readContainer(parseHtml(html), url, { today: TODAY, refId });
function items(html: string, url?: string, refId?: string): ContainerItem[] {
  const result = read(html, url, refId);
  if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}: ${result.signature}`);
  return (result.value as ContainerListing).items;
}
const byTitle = (list: ContainerItem[], title: string) => list.find((item) => item.title === title);

describe("readContainer on fixtures", () => {
  it("reads a course page: kinds, block titles, sessions, expanded items, page video", () => {
    const list = items(course, COURSE_URL, "2000001");
    expect(list.map((item) => `${item.kind}:${item.type}`)).toEqual(["folder:fold", "file:file", "link:webr", "video:xvid", "session:sess",
      "session:sess", "file:file", "forum:frm", "test:tst", "other:lti", "folder:mep", "folder:grp", "folder:grp", "video:mob", "link:mob"]);
    const script = byTitle(list, "Skript Kapitel 1");
    expect(script).toMatchObject({
      refId: "2000012", id: "2000012", extension: "pdf", size: 1_110_000, modified: { date: "2026-10-12", minute: 571 },
      properties: ["pdf", "1.11 MB", "12. Okt 2026, 09:31", "Anzahl Seiten: 15"], blockTitle: "00 - Vorlesung", parentSessionRefId: null,
      url: `${I}/ilias.php?baseClass=ilrepositorygui&cmdNode=yt:oa&cmdClass=ilObjFileGUI&cmd=sendfile&ref_id=2000012`,
    });
    expect(byTitle(list, "Vorlesungsfolien")?.description).toBe("Folien zu jeder Vorlesung");
    expect(byTitle(list, "Videoaufzeichnungen")?.url).toBe(`${I}/ilias.php?baseClass=ilLinkResourceHandlerGUI&ref_id=2000013&cmd=calldirectlink`);
    const first = list.find((item) => item.refId === "2000030");
    expect([first?.blockTitle, first?.session?.stableTitle, first?.properties]).toEqual(["", "2026-10-12, 10:15 - 11:45: Vorlesung 1",
      ["Materialien zur Sitzung: 2"]]);
    expect(list.find((item) => item.refId === "2000031")?.session?.stableTitle).toBe("2026-10-16, 14:15 - 15:45: Übung 1");
    const expanded = byTitle(list, "Übungsblatt 1");
    expect(expanded).toMatchObject({ parentSessionRefId: "2000031", modified: { date: "2026-10-15", minute: 707 },
      properties: ["pdf", "252.23 KB", "Gestern, 11:47", "Neu"] });
    expect(byTitle(list, "Quiz 1")?.refId).toBe("2000041");
    // Listed without a link (sign-up not open yet): kept, so the student sees it, and never visited.
    expect(byTitle(list, "Tutorium 2 (Anmeldung noch nicht offen)")).toMatchObject({
      id: "2000045", refId: "2000045", type: "grp", url: null, member: false, properties: ["Anmeldungsbeginn: 20. Okt 2026, 12:00"],
    });
    // A page video on another host is never downloaded: it is a link with its https address.
    expect(list.filter((item) => item.type === "mob").map((item) => [item.kind, item.title, item.extension, item.id]))
      .toEqual([["video", "Begrüßung zur Vorlesung", "mp4", "mob:video0000000001.mp4"], ["link", "Fremdes Video", null, "mob:fremd.mp4"]]);
    expect(byTitle(list, "Fremdes Video")?.url).toBe("https://videos.example.org/fremd.mp4");
    expect(list.some((item) => item.title === "kein Eintrag")).toBe(false);
  });

  it("cuts course join passwords from item titles, block titles and descriptions", () => {
    const html = course
      .replace(">00 - Vorlesung</h2>", ">00 - Vorlesung (PW: Igel42)</h2>")
      .replace(">Skript Kapitel 1<", ">Skript Kapitel 1 (Passwort: Hallo99Welt)<")
      .replace(">Folien zu jeder Vorlesung<", ">Folien zu jeder Vorlesung, Kennwort: Fuchs7Bau<");
    const list = items(html, COURSE_URL, "2000001");
    expect(list.find((item) => item.refId === "2000012")).toMatchObject({ title: "Skript Kapitel 1", blockTitle: "00 - Vorlesung" });
    expect(byTitle(list, "Vorlesungsfolien")?.description).toBe("Folien zu jeder Vorlesung");
    for (const secret of ["Igel42", "Hallo99Welt", "Fuchs7Bau"]) expect(JSON.stringify(list)).not.toContain(secret);
  });

  it("reads the version ILIAS shows after a file was replaced", () => {
    const list = items(folder, `${I}/ilias.php`, "2000100");
    expect(list.map((item) => item.version)).toEqual([null, null, 2, null, null, null]);
  });

  it("reads a folder: extensions, sizes, relative dates, the video plugin", () => {
    expect(items(folder, `${I}/ilias.php`, "2000100").map((item) => [item.kind, item.refId, item.extension, item.size, item.modified])).toEqual([
      ["folder", "2000101", null, null, null],
      ["file", "2000102", "pdf", 116_630, { date: "2026-10-16", minute: 615 }],
      ["file", "2000103", "pdf", 2_500_000, { date: "2026-10-15", minute: 1082 }],
      ["file", "2000104", "mp4", 38_010_000, { date: "2026-09-15", minute: 652 }],
      ["file", "2000105", "zip", 345, { date: "2026-03-01", minute: 480 }],
      ["video", "2000106", null, null, null],
    ]);
    expect(byTitle(items(folder), "Daten & Code (R)")).toBeDefined();
  });

  it("reads a session info page and a content page with its file list", () => {
    expect(items(session, `${I}/ilias.php`, "2000030").map((item) => [item.kind, item.refId, item.title, item.size])).toEqual([
      ["file", "2000201", "Folien Vorlesung 1", 4_300_000], ["file", "2000202", "Folien Vorlesung 1 (beschriftet)", 3_460_000],
    ]);
    expect(items(contentPage, `${I}/ilias.php`, "2000900").map((item) => [item.id, item.title, item.extension, item.size])).toEqual([
      ["f2000901", "Hinweise zur Klausur.pdf", "pdf", 12_300], ["f2000902", "Literaturliste.docx", "docx", 1_200_000],
    ]);
  });

  it("reads group membership from the item menu", () => {
    const list = items(groupFolder, COURSE_URL);
    expect(list.map((item) => [item.type, item.kind, item.refId, item.member])).toEqual([["grp", "folder", "3000021", false],
      ["grp", "folder", "3000024", true], ["grp", "folder", "3000025", null]]);
    expect(list[1]?.description).toBe("Gruppe 4 - Mi. 8:00 - 10:00 - Hörsaal 1 (Beispielhaus 2)");
  });
});

describe("readContainer: the page's own description", () => {
  const description = (html: string) => {
    const result = read(html, `${I}/ilias.php`, "2000100");
    if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}`);
    return result.value.description;
  };
  const full = "Die Anmeldung zu den Tutorien läuft über die Gruppen unten, Plätze werden nach Eingang vergeben &amp; bestätigt. "
    + "Wer keinen Platz bekommt, meldet sich in der ersten Woche im Sekretariat.";

  it("reads the full description under the page title, password cut out", () => {
    expect(description(withPageHeader(folder, full))).toBe(full.replace("&amp;", "&"));
    const secret = description(withPageHeader(folder, "Tutorien zur Vorlesung (Passwort: Igel42)"));
    expect(secret).toBe("Tutorien zur Vorlesung");
  });

  it("is empty when the page shows no header, an empty one, or a description only in page text or the list", () => {
    expect(description(folder)).toBe("");
    expect(description(withPageHeader(folder, ""))).toBe("");
    const inText = `<div class="ilc_Paragraph ilc_text_block_Standard"><div class="ilHeaderDesc">Nur im Seitentext</div></div>`;
    expect(description(folder.replace('<div  id="bl_cntr_1"', `${inText}<div  id="bl_cntr_1"`))).toBe("");
  });
});

describe("readContainer fails closed", () => {
  it("maps login, no access and the silent start page", () => {
    expect(read(iliasLogin).kind).toBe("login");
    expect(read(noAccess, `${I}/ilias.php`, "2000100").kind).toBe("no-access");
    const start = noAccess.replace(/<div class="alert alert-danger"[\s\S]*?zuzugreifen\.<\/div>/, "");
    expect(read(start, `${I}/goto.php/root/1`, "2000100").kind).toBe("not-found");
    expect(read(start, `${I}/goto.php/root/1`, "1").kind).toBe("ok");
  });

  it("accepts an empty list only for a recognised page without object links", () => {
    const empty = folder.replace(/<div {2}id="bl_cntr_1"[\s\S]*?<\/ul>\s*<\/div>/, "");
    const result = read(empty, `${I}/ilias.php`, "2000100");
    expect(result.kind).toBe("ok");
    expect(result.kind === "ok" ? result.value.items : null).toEqual([]);
  });

  it("returns unknown, never an empty list, when the markup changed", () => {
    const mutations: [string, string][] = [
      [folder.split("il_ContainerItemTitle").join("il-item-title-renamed"), "title class renamed"],
      [course.split("il_ContainerItemTitle").join("c-item__title"), "course title class renamed"],
      [folder.split('class="il_ItemProperty"').join('class="il-property"'), "property class renamed"],
      [folder.replace('id="il_center_col"', 'id="center"'), "centre column renamed"],
      [folder.replace(/<ul class="il-maincontrols-metabar"[\s\S]*?<\/ul>/, ""), "metabar gone"],
      [session.split("ilContainerListItemOuter").join("x").split("il_ContainerItemTitle").join("y"), "session list renamed"],
    ];
    for (const [html, label] of mutations) {
      const result = read(html, `${I}/ilias.php`);
      expect(result.kind, label).toBe("unknown");
      expect(result.signature, label).toMatch(/^kind=/);
    }
  });

  it("keeps two page videos of the same file name apart; the first keeps its id", () => {
    const figure = (src: string, caption: string) =>
      `<figure class="ilc_media_cont_MediaContainer"><video><source type="video/mp4" src="${src}" /></video><figcaption>${caption}</figcaption></figure>`;
    const videos = [
      figure(`${I}/deliver.php/TOKEN1/-/video.mp4`, "Teil 1"), figure(`${I}/deliver.php/TOKEN2/-/video.mp4`, "Teil 2"),
      figure(`${I}/deliver.php/TOKEN1/-/video.mp4`, "Teil 1 nochmal"), figure(`${I}/data/client/mobs/mm_77/video.mp4`, "Teil 3"),
    ].join("");
    const list = items(course.replace("<figure ", `${videos}<figure `), COURSE_URL, "2000001").filter((item) => item.type === "mob");
    expect(list.map((item) => [item.id, item.title])).toEqual([
      ["mob:video.mp4", "Teil 1"], ["mob:2/video.mp4", "Teil 2"], ["mob:mm_77/video.mp4", "Teil 3"],
      ["mob:video0000000001.mp4", "Begrüßung zur Vorlesung"], ["mob:fremd.mp4", "Fremdes Video"],
    ]);
  });

  it("reads a folder whose files all have properties but no type ILIAS names, and refuses one whose files have none", () => {
    const untyped = folder.replace(/(<span class="il_ItemProperty">\s*)(pdf|zip)&nbsp;/g, "$1Datei ohne Typ&nbsp;");
    expect(read(untyped, `${I}/ilias.php`, "2000100").kind).toBe("ok");
    const bare = folder.replace(/<span class="il_ItemProperty">[\s\S]*?<\/span>/g, "");
    expect(read(bare, `${I}/ilias.php`, "2000100")).toMatchObject({ kind: "unknown", signature: expect.stringContaining("unparsed=properties") });
  });

  it("catches a single unparsed item, linked or not, but tolerates links in page-editor text", () => {
    // The row and its link both count.
    const partial = folder.replace(/<div class="il_ContainerItemTitle form-inline"><h3 class="il_ContainerItemTitle">(\s*<a [^>]*ref_id=2000103" )class="il_ContainerItemTitle"/,
      '<div class="renamed"><h3 class="renamed">$1class="renamed"');
    expect(read(partial, `${I}/ilias.php`, "2000100")).toMatchObject({ kind: "unknown", signature: expect.stringContaining("unparsed=2") });
    const unlinked = course.replace('<div class="il_ContainerItemTitle form-inline"><h3 class="il_ContainerItemTitle">Tutorium 2',
      '<div class="renamed"><h3 class="renamed">Tutorium 2');
    expect(read(unlinked, COURSE_URL, "2000001")).toMatchObject({ kind: "unknown", signature: expect.stringContaining("unparsed=1") });
    const text = `<div class="ilc_Paragraph ilc_text_block_Standard"><a class="ilc_link_IntLink" href="${I}/goto.php/crs/2999999">Kurs</a></div>`;
    expect(read(folder.replace('<div  id="bl_cntr_1"', `${text}<div  id="bl_cntr_1"`), `${I}/ilias.php`, "2000100").kind).toBe("ok");
  });

  it("rejects a page about another object and an inactive content tab", () => {
    expect(read(folder, `${I}/ilias.php`, "2000999")).toMatchObject({ kind: "unknown", signature: expect.stringContaining("mismatch=permalink") });
    const info = course.replace('<li id="tab_view_content" class="active"', '<li id="tab_view_content" class=""');
    expect(read(info, COURSE_URL, "2000001")).toMatchObject({ kind: "unknown", signature: expect.stringContaining("mismatch=tab") });
  });
});
