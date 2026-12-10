import { describe, expect, it } from "vitest";
import idpForm from "../../fixtures/ilias-login/idp-form.html?raw";
import savedLogin from "../../fixtures/ilias-login/ilias-login.html?raw";
import samlForm from "../../fixtures/ilias-login/saml-post.html?raw";
import calendar from "../../fixtures/ilias-pages/calendar.html?raw";
import contentPage from "../../fixtures/ilias-pages/content-page.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import dashboard from "../../fixtures/ilias-pages/dashboard.html?raw";
import folder from "../../fixtures/ilias-pages/folder.html?raw";
import idpLogin from "../../fixtures/ilias-pages/idp-login.html?raw";
import idpRejected from "../../fixtures/ilias-pages/idp-rejected.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import memberships from "../../fixtures/ilias-pages/memberships.html?raw";
import noAccess from "../../fixtures/ilias-pages/no-access.html?raw";
import samlPost from "../../fixtures/ilias-pages/saml-post.html?raw";
import session from "../../fixtures/ilias-pages/session.html?raw";
import { parseHtml } from "../html/tree";
import { classifyIliasPage, pageMessages, pageSignature, permalinkOf } from "./pageKind";

const I = "https://ovidius.uni-tuebingen.de";
const kind = (html: string, url = `${I}/ilias.php`) => classifyIliasPage(parseHtml(html), url);

describe("classifyIliasPage", () => {
  it("classifies every fixture", () => {
    const expected: [string, string][] = [
      [course, "ilias"], [folder, "ilias"], [session, "ilias"], [memberships, "ilias"], [dashboard, "ilias"], [contentPage, "ilias"],
      [calendar, "ilias"], [iliasLogin, "ilias-login"], [savedLogin, "ilias-login"], [noAccess, "no-access"], [idpLogin, "idp-login"],
      [idpForm, "idp-login"], [idpRejected, "idp-rejected"], [samlPost, "saml-post"], [samlForm, "saml-post"],
    ];
    for (const [html, result] of expected) expect(kind(html)).toBe(result);
  });

  it("calls the IdP form rejected only for a wrong username or password, not for any other error", () => {
    const withError = (text: string) => idpRejected.replace("The password you entered was incorrect.", text);
    expect(["The username you entered cannot be identified.", "Das eingegebene Passwort ist nicht korrekt.", "Ungültige Anmeldedaten"]
      .map((text) => kind(withError(text)))).toEqual(["idp-rejected", "idp-rejected", "idp-rejected"]);
    expect(["Your session has expired.", "Stale request", "Ein Fehler ist aufgetreten."].map((text) => kind(withError(text))))
      .toEqual(["idp-login", "idp-login", "idp-login"]);
  });

  it("treats a login.php final URL as the login page", () => {
    expect(kind("<html><body></body></html>", `${I}/login.php?cmd=force_login`)).toBe("ilias-login");
  });

  it("tells the silent start page from no access", () => {
    const start = noAccess.replace(/<div class="alert alert-danger"[\s\S]*?zuzugreifen\.<\/div>/, "");
    expect(kind(start)).toBe("start-page");
    expect(kind("")).toBe("unknown");
  });

  it("recognises consent and MFA by their anchors", () => {
    expect(kind('<form method="post"><div id="attributeRelease"></div></form>')).toBe("consent");
    expect(kind('<form method="post"><input type="radio" name="_shib_idp_consentOptions" value="x"></form>')).toBe("consent");
    expect(kind('<form id="fudiscr-form" method="post"></form>')).toBe("mfa");
    expect(kind('<form method="post"><input name="fudis_otp_input"></form>')).toBe("mfa");
  });

  it("ignores login links outside the metabar and in scripts", () => {
    const loggedIn = `<ul class="il-maincontrols-metabar"><li><a href="logout.php?lang=de">Abmelden</a></li></ul>
      <p><a href="login.php">Hilfe zur Anmeldung im Kurstext</a></p><script>var l = '<a id="shib_login_link" href="login.php">';</script>`;
    expect(kind(loggedIn)).toBe("ilias");
    const guest = `<ul class="x il-maincontrols-metabar"><li><a href="${I}/login.php?target=crs_1&client_id=pr02&cmd=force_login">Anmelden</a></li></ul>`;
    expect(kind(guest)).toBe("ilias-login");
  });
});

describe("messages, permalink and signature", () => {
  it("reads messages without the hidden heading", () => {
    expect(pageMessages(parseHtml(noAccess))).toEqual([{ level: "error", text: "Sie haben keine Berechtigung, auf das Objekt zuzugreifen." }]);
    expect(pageMessages(parseHtml(dashboard))).toEqual([{ level: "info", text: "Sie haben aktuell noch keine Favoriten ausgewählt." }]);
  });

  it("reads the footer permalink", () => {
    expect(permalinkOf(parseHtml(course))).toEqual({ url: `${I}/goto.php/crs/2000001`, type: "crs", refId: "2000001" });
    expect(permalinkOf(parseHtml(noAccess))?.type).toBe("root");
    expect(permalinkOf(parseHtml(dashboard))).toBeNull();
  });

  it("describes structure without any content", () => {
    const signature = pageSignature(parseHtml(course), `${I}/ilias.php`);
    expect(signature).toMatch(/^kind=ilias;metabar=1;center=1;tab=active;permalink=crs;alerts=-;blocks=\d+;rows=\d+;/);
    for (const content of ["Skript", "2000001", "Vorlesung", "B110", "ovidius", "BEISPIELTOKEN"]) expect(signature).not.toContain(content);
  });
});
