import { bundledCatalog } from "@studium-autopilot/core";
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

describe("readMemberships", () => {
  it("lists courses and groups with module codes, cuts passwords and fails closed on unknown markup", () => {
    const withPw = memberships.replace(">Ringvorlesung ohne Modulcode<", ">Ringvorlesung (Passwort: Igel42)<");
    const result = readMemberships(parseHtml(withPw), MEMBERSHIPS_URL);
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.value.courses.map((c) => [c.refId, c.moduleCode, c.title])).toEqual([
      ["2000001", "B110", "B110 Beispielkurs Betriebswirtschaft"],
      ["2000002", "S100", "S100 Beispielkurs Mathematik Zwischentests"],
      ["2000003", null, "Ringvorlesung"],
    ]);
    expect(result.value.groups.map((g) => g.refId)).toEqual(["2000044", "2000045"]);
    expect(JSON.stringify(result.value)).not.toContain("Igel42");

    expect(readMemberships(parseHtml(memberships.split("il-item-title").join("c-title")), MEMBERSHIPS_URL).kind).toBe(
      "unknown",
    );
    expect(readMemberships(parseHtml(iliasLogin), MEMBERSHIPS_URL).kind).toBe("login");
    expect(readMemberships(parseHtml(dashboard), MEMBERSHIPS_URL)).toMatchObject({
      kind: "ok",
      value: { courses: [], groups: [] },
    });
  });

  it("keeps the lines of a description, and its text in one line", () => {
    const box = '<div class="il-item-description">';
    const html = memberships.split(box).join(`${box}Dienstag 10 - 12 Uhr<br>Abgabe:\n  montags <p>HS 11</p>`);
    expect(html).not.toBe(memberships);
    const result = readMemberships(parseHtml(html), MEMBERSHIPS_URL);
    if (result.kind !== "ok") throw new Error(result.kind);
    const described = result.value.groups.find((group) => group.descriptionLines);
    expect(described?.descriptionLines).toMatch(/^Dienstag 10 - 12 Uhr\nAbgabe:\nmontags\nHS 11/);
    expect(described?.description).toMatch(/^Dienstag 10 - 12 Uhr Abgabe: montags HS 11/);
  });

  it("resolves generic catalog module codes when a catalog is passed and stays backward-compatible without one", () => {
    const withGeneric = memberships
      .replace(">B110 Beispielkurs Betriebswirtschaft<", ">OC1 Organische Chemie I<")
      .replace(">S100 Beispielkurs Mathematik Zwischentests<", ">Übung zu AC1 Anorganische Chemie<");
    const withoutCatalog = readMemberships(parseHtml(withGeneric), MEMBERSHIPS_URL);
    if (withoutCatalog.kind !== "ok") throw new Error(withoutCatalog.kind);
    expect(withoutCatalog.value.courses.map((c) => [c.refId, c.moduleCode])).toEqual([
      ["2000001", null],
      ["2000002", null],
      ["2000003", null],
    ]);

    const chemie = bundledCatalog("bsc-chemie-po2025");
    const withCatalog = readMemberships(parseHtml(withGeneric), MEMBERSHIPS_URL, chemie);
    if (withCatalog.kind !== "ok") throw new Error(withCatalog.kind);
    expect(withCatalog.value.courses.map((c) => [c.refId, c.moduleCode])).toEqual([
      ["2000001", "OC1"],
      ["2000002", "AC1"],
      ["2000003", null],
    ]);
  });
});

describe("navigation and file names", () => {
  it("reads content tab, download URLs, same-origin metabar logout link and object types", () => {
    const info = course.replace('<li id="tab_view_content" class="active"', '<li id="tab_view_content" class=""');
    expect(nextPageUrl(parseHtml(info), COURSE_URL)).toContain("cmd=view&ref_id=2000001");
    expect(nextPageUrl(parseHtml(course), COURSE_URL)).toBeNull();

    const read = readContainer(parseHtml(folder), `${I}/ilias.php`, { today: "2026-10-16" });
    const files = read.kind === "ok" ? read.value.items : [];
    expect(downloadUrl(files[1] as ContainerItem)).toBe(files[1]?.url);
    expect(downloadUrl(files[0] as ContainerItem)).toBeNull();

    expect(logoutUrl(parseHtml(otherAccount), `${I}/ilias.php`)).toContain("cmd=doLogout");
    expect(logoutUrl(parseHtml(calendar), `${I}/ilias.php`)).toBe(`${I}/logout.php?lang=de`);
    expect(
      logoutUrl(
        parseHtml(
          '<ul class="il-maincontrols-metabar"><li><a href="https://example.org/ilias.php?cmd=doLogout">x</a></li></ul>',
        ),
        `${I}/ilias.php`,
      ),
    ).toBeNull();
    expect(iliasTypeOf(`${I}/goto.php/fold/1`, "", "")).toBe("fold");
    expect(iliasTypeOf("ilias.php?baseClass=ilObjPluginDispatchGUI&cmd=forward&ref_id=3", "x/icon_xvid.svg", "")).toBe(
      "xvid",
    );
  });

  it("sanitizes reserved/invisible characters, Windows device names and length limits", () => {
    expect(safeFileName('a*b?c"d<e>f|g\\h', "txt", "ILIAS 7")).toBe("a-b-c-d-e-f-g-h.txt");
    expect(safeFileName("CON", "txt", "ILIAS 7")).toBe("_CON.txt");
    expect(safeFileName("con.notes", "pdf", "ILIAS 7")).toBe("_con.notes.pdf");
    expect(safeFileName("", "pdf", "ILIAS 7")).toBe("ILIAS 7.pdf");
    const long = safeFileName("Sehr lange Überschrift ".repeat(20), "pdf", "ILIAS 7");
    expect(long.length <= 120 && long.endsWith(".pdf")).toBe(true);
  });
});
