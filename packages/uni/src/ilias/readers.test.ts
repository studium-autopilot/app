import { describe, expect, it } from "vitest";
import calendar from "../../fixtures/ilias-pages/calendar.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import dashboard from "../../fixtures/ilias-pages/dashboard.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import memberships from "../../fixtures/ilias-pages/memberships.html?raw";
import otherAccount from "../../fixtures/ilias-pages/other-account.html?raw";
import { parseHtml } from "../html/tree";
import { safeFileName } from "./fileName";
import type { ContainerItem } from "./items";
import { readContainer } from "./listing";
import { readMemberships } from "./memberships";
import { downloadUrl, logoutUrl, nextPageUrl } from "./navigation";
import { iliasTypeOf } from "./objectType";

const I = "https://ovidius.uni-tuebingen.de";
const COURSE_URL = `${I}/ilias.php?baseClass=ilrepositorygui&ref_id=2000001`;
const MEMBERSHIPS_URL = `${I}/ilias.php?baseClass=ilmembershipoverviewgui`;
const listing = (html: string, url = `${I}/ilias.php`): ContainerItem[] => {
  const result = readContainer(parseHtml(html), url, { today: "2026-10-16" });
  return result.kind === "ok" ? result.value.items : [];
};

describe("readMemberships", () => {
  it("lists courses and groups once, with module codes", () => {
    const result = readMemberships(parseHtml(memberships), MEMBERSHIPS_URL);
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.value.courses.map((c) => [c.refId, c.moduleCode, c.type])).toEqual([["2000001", "B110", "crs"], ["2000002", "S100", "crs"],
      ["2000003", null, "crs"]]);
    expect(result.value.courses[0]?.url).toBe(`${I}/goto.php/crs/2000001`);
    expect(result.value.groups.map((g) => g.refId)).toEqual(["2000044", "2000045"]);
    expect(result.value.groups[1]?.description).toBe("Gruppe 4 - Mi. 8:00 - 10:00 - Hörsaal 1 (Beispielhaus 2)");
    expect(result.value.courses.map((c) => c.heading)).toEqual(["Wintersemester 2026/27", "Wintersemester 2026/27", "Wintersemester 2026/27"]);
  });

  it("reads the course period where ILIAS lists one", () => {
    const html = memberships.replace(
      '<span class="il-item-property-name"></span><span class="il-item-property-value"></span>',
      '<span class="il-item-property-name">Veranstaltungszeitraum</span><span class="il-item-property-value">12. Okt 2026 - 7. Feb 2027</span>',
    );
    const result = readMemberships(parseHtml(html), MEMBERSHIPS_URL);
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.value.courses.map((c) => c.period)).toEqual([{ start: "2026-10-12", end: "2027-02-07" }, null, null]);
  });

  it("cuts course join passwords from titles, descriptions and headings", () => {
    const html = memberships
      .replace(">Ringvorlesung ohne Modulcode<", ">Ringvorlesung (Passwort: Igel42)<")
      .replace(">Gruppe 4 - Mi. 8:00", ">Gruppe 4 (Kennwort: Hallo99Welt) - Mi. 8:00")
      .replace("<h2>Wintersemester 2026/27</h2>", "<h2>Wintersemester 2026/27 - Beitrittspasswort: Fuchs7Bau</h2>");
    const result = readMemberships(parseHtml(html), MEMBERSHIPS_URL);
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.value.courses.map((c) => [c.title, c.heading])[2]).toEqual(["Ringvorlesung", "Wintersemester 2026/27"]);
    expect(result.value.groups[1]?.description).toBe("Gruppe 4");
    for (const secret of ["Igel42", "Hallo99Welt", "Fuchs7Bau"]) expect(JSON.stringify(result.value)).not.toContain(secret);
  });

  it("fails closed when the list markup changed, accepts a page without any course link as empty", () => {
    const renamed = readMemberships(parseHtml(memberships.split("il-item-title").join("c-title")), MEMBERSHIPS_URL);
    expect(renamed.kind).toBe("unknown");
    expect(readMemberships(parseHtml(iliasLogin), MEMBERSHIPS_URL).kind).toBe("login");
    expect(readMemberships(parseHtml(dashboard), MEMBERSHIPS_URL)).toMatchObject({ kind: "ok", value: { courses: [], groups: [] } });
  });
});

describe("navigation", () => {
  it("follows the content tab when another tab is active, and collapsed sessions", () => {
    expect(nextPageUrl(parseHtml(course), COURSE_URL)).toBeNull();
    const info = course.replace('<li id="tab_view_content" class="active"', '<li id="tab_view_content" class=""');
    const tab = `${I}/ilias.php?baseClass=ilrepositorygui&cmdNode=yt:ni&cmdClass=ilObjCourseGUI&cmd=view&ref_id=2000001`;
    expect(nextPageUrl(parseHtml(info), COURSE_URL)).toBe(tab);
    const more = '<div><a href="ilias.php?baseClass=ilrepositorygui&amp;ref_id=2000001&amp;crs_next_sess=1">Weitere</a></div>';
    expect(nextPageUrl(parseHtml(more), COURSE_URL)).toBe(`${I}/ilias.php?baseClass=ilrepositorygui&ref_id=2000001&crs_next_sess=1`);
  });

  it("builds download URLs only for files", () => {
    const files = listing(folder);
    expect(downloadUrl(files[1] as ContainerItem)).toBe(files[1]?.url);
    expect(downloadUrl({ ...(files[1] as ContainerItem), url: `${I}/goto.php/file/2000102` })).toBe(`${I}/goto.php/file/2000102/download`);
    expect(downloadUrl(files[0] as ContainerItem)).toBeNull();
    expect(downloadUrl(files[5] as ContainerItem)).toBeNull();
    const video = listing(course, COURSE_URL).find((item) => item.type === "mob");
    expect(downloadUrl(video as ContainerItem)).toBe(`${I}/deliver.php/BEISPIELTOKEN0001/-/video0000000001.mp4`);
  });

  it("reads the logout link from the metabar only, on the page's own origin", () => {
    expect(logoutUrl(parseHtml(otherAccount), `${I}/ilias.php`))
      .toBe(`${I}/ilias.php?baseClass=ilstartupgui&cmd=doLogout&rtoken=0erfunden0token0fuer0tests0000000&lang=de`);
    expect(logoutUrl(parseHtml(calendar), `${I}/ilias.php`)).toBe(`${I}/logout.php?lang=de`);
    expect(logoutUrl(parseHtml(dashboard), `${I}/ilias.php`)).toBeNull();
    const foreign = '<ul class="il-maincontrols-metabar"><li><a href="https://example.org/ilias.php?cmd=doLogout">x</a></li></ul>';
    expect(logoutUrl(parseHtml(foreign), `${I}/ilias.php`)).toBeNull();
    expect(logoutUrl(parseHtml('<ul class="il-maincontrols-metabar"><li><a href="ilias.php?cmd=doLogoutAll">x</a></li></ul>'), `${I}/ilias.php`)).toBeNull();
  });

  it("detects object types from URL and icon", () => {
    const cases: [string, string, string, string][] = [
      [`${I}/goto.php/fold/1`, "", "", "fold"],
      [`${I}/goto.php?target=exc_5&client_id=x`, "", "", "exc"],
      ["ilias.php?baseClass=ilrepositorygui&cmdNode=yt:oa&cmdClass=ilObjFileGUI&cmd=sendfile&ref_id=3", "", "", "file"],
      ["ilias.php?baseClass=ilLinkResourceHandlerGUI&ref_id=3&cmd=calldirectlink", "", "", "webr"],
      ["ilias.php?baseClass=ilObjPluginDispatchGUI&cmd=forward&ref_id=3", "x/templates/images/icon_xvid.svg", "", "xvid"],
      ["ilias.php?baseClass=ilrepositorygui&cmd=infoScreen&ref_id=3", "x/images/standard/icon_sess.svg", "Sitzung", "sess"],
      ["ilias.php?baseClass=ilrepositorygui&cmd=infoScreen&ref_id=3", "", "Sitzung", "sess"],
      ["ilias.php?baseClass=ilMediaPoolPresentationGUI&ref_id=3&cmd=", "", "", "mep"],
      ["ilias.php?baseClass=ilrepositorygui&ref_id=3", "", "", ""],
    ];
    for (const [url, src, alt, type] of cases) expect(iliasTypeOf(url, src, alt), url).toBe(type);
  });
});

describe("file names", () => {
  const file = (title: string, extension: string) => safeFileName(title, extension, "ILIAS 7");
  it("removes reserved and invisible characters and keeps limits", () => {
    expect(file('a*b?c"d<e>f|g\\h', "txt")).toBe("a-b-c-d-e-f-g-h.txt");
    expect(file("Ende mit Punkt...", "pdf")).toBe("Ende mit Punkt.pdf");
    expect(file("CON", "txt")).toBe("_CON.txt");
    expect(file("", "pdf")).toBe("ILIAS 7.pdf");
    const invisible = `Null${String.fromCodePoint(0)}Breite${String.fromCodePoint(0x200b)}Richtung${String.fromCodePoint(0x202e)}`;
    expect(file(invisible, "pdf")).toBe("NullBreiteRichtung.pdf");
    expect(file(`Cafe${String.fromCodePoint(0x301)}`, "pdf")).toBe(`Caf${String.fromCodePoint(0xe9)}.pdf`);
    const long = file("Sehr lange Überschrift ".repeat(20), "pdf");
    expect(long.length <= 120 && long.endsWith(".pdf") && !long.endsWith(" .pdf")).toBe(true);
    const wide = file(String.fromCodePoint(0x1f600).repeat(100), "pdf");
    expect(encodeURIComponent(wide).replace(/%[0-9A-F]{2}/g, "_").length).toBeLessThanOrEqual(240);
    expect(safeFileName("Kurs", null, "x", { maxChars: 3, maxBytes: 240 })).toBe("Kur");
  });

  it("prefixes device names before the first dot and checks what the cut left", () => {
    expect([file("con.notes", "pdf"), file("nul.v1", "pdf"), file("Aux .x", "txt"), file("Console", "pdf")])
      .toEqual(["_con.notes.pdf", "_nul.v1.pdf", "_Aux .x.txt", "Console.pdf"]);
    // A cut that ends in dots is trimmed before the fallback: never "Kurs..pdf" or an empty name.
    expect(safeFileName("Kurs...Teil", "pdf", "x", { maxChars: 10, maxBytes: 240 })).toBe("Kurs.pdf");
    expect(safeFileName("...", "pdf", "y", { maxChars: 10, maxBytes: 240 })).toBe("y.pdf");
    // A cut that leaves a device name gets the prefix and stays within the room.
    expect(safeFileName("COM1 Skript", null, "x", { maxChars: 4, maxBytes: 240 })).toBe("_COM");
    expect(safeFileName("nul", "pdf", "x", { maxChars: 7, maxBytes: 240 })).toBe("_nu.pdf");
    // An extension longer than the room still leaves a name.
    expect(safeFileName("Kurs", "pdf", "x", { maxChars: 3, maxBytes: 240 })).toBe("Ku.pdf");
  });
});
