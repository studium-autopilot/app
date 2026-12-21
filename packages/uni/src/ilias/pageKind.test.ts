import { describe, expect, it } from "vitest";
import idpForm from "../../fixtures/ilias-login/idp-form.html?raw";
import samlForm from "../../fixtures/ilias-login/saml-post.html?raw";
import calendar from "../../fixtures/ilias-pages/calendar.html?raw";
import contentPage from "../../fixtures/ilias-pages/content-page.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import dashboard from "../../fixtures/ilias-pages/dashboard.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import idpRejected from "../../fixtures/ilias-pages/idp-rejected.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import memberships from "../../fixtures/ilias-pages/memberships.html?raw";
import noAccess from "../../fixtures/ilias-pages/no-access.html?raw";
import session from "../../fixtures/ilias-pages/session.html?raw";
import { parseHtml } from "../html/tree";
import { classifyIliasPage, pageMessages, pageSignature, permalinkOf } from "./pageKind";

const I = "https://ovidius.uni-tuebingen.de";
const kind = (html: string, url = `${I}/ilias.php`) => classifyIliasPage(parseHtml(html), url);

describe("classifyIliasPage and metadata", () => {
  it("classifies every fixture, consent/MFA anchors and metabar-only login links", () => {
    const expected: [string, string][] = [
      [course, "ilias"],
      [folder, "ilias"],
      [session, "ilias"],
      [memberships, "ilias"],
      [dashboard, "ilias"],
      [contentPage, "ilias"],
      [calendar, "ilias"],
      [iliasLogin, "ilias-login"],
      [noAccess, "no-access"],
      [idpForm, "idp-login"],
      [idpRejected, "idp-rejected"],
      [samlForm, "saml-post"],
    ];
    for (const [html, result] of expected) expect(kind(html)).toBe(result);

    expect(kind(idpRejected.replace("The password you entered was incorrect.", "Your session has expired."))).toBe(
      "idp-login",
    );
    expect(kind('<form method="post"><div id="attributeRelease"></div></form>')).toBe("consent");
    expect(kind('<form id="fudiscr-form" method="post"></form>')).toBe("mfa");
    expect(
      kind(
        '<ul class="il-maincontrols-metabar"><li><a href="logout.php">Abmelden</a></li></ul><p><a href="login.php">Hilfe</a></p>',
      ),
    ).toBe("ilias");
    expect(kind("<html></html>", `${I}/login.php?cmd=force_login`)).toBe("ilias-login");
  });

  it("reads messages, permalink and a value-free page signature", () => {
    expect(pageMessages(parseHtml(noAccess))).toEqual([
      { level: "error", text: "Sie haben keine Berechtigung, auf das Objekt zuzugreifen." },
    ]);
    expect(permalinkOf(parseHtml(course))).toEqual({ url: `${I}/goto.php/crs/2000001`, type: "crs", refId: "2000001" });
    const sig = pageSignature(parseHtml(course), `${I}/ilias.php`);
    expect(sig).toMatch(/^kind=ilias;metabar=1;center=1;tab=active;permalink=crs;/);
    for (const content of ["Skript", "2000001", "B110", "ovidius"]) expect(sig).not.toContain(content);
  });
});
