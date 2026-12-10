import { describe, expect, it } from "vitest";
import idpForm from "../../fixtures/ilias-login/idp-form.html?raw";
import iliasLogin from "../../fixtures/ilias-login/ilias-login.html?raw";
import samlForm from "../../fixtures/ilias-login/saml-post.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import { UniError } from "../errors";
import { decodeForm, fakeSession, html, redirect, routes, type FakeReply, type FakeServer, type SentRequest } from "../http/fakeTransport";
import { hostOf } from "../http/url";
import { shibbolethPasswordLogin } from "./shibboleth";
import type { Credentials } from "./types";

const I = "https://ovidius.uni-tuebingen.de";
const P = "https://idp.uni-tuebingen.de";
const SECRET = "Sentinel-Geheim-4711";
const USER = "abc12345";
const DASHBOARD = '<html><body><ul class="il-maincontrols-metabar"><li><a href="ilias.php?baseClass=ilDashboardGUI">Dashboard</a></li></ul></body></html>';
const SSO = "idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO";

/** The password POST of tests that never reach it. */
const UNUSED: FakeReply = { status: 500, body: "unexpected request" };

type Table = Record<string, FakeReply | FakeServer>;
function baseRoutes(afterPassword: FakeReply | FakeServer): Table {
  return {
    "GET ovidius.uni-tuebingen.de/shib_login.php": redirect(`${P}/idp/profile/SAML2/Redirect/SSO?SAMLRequest=abc%2Bdef&RelayState=xyz`),
    [`GET ${SSO}`]: (r) => (/execution=/.test(r.url) ? html(idpForm) : redirect(`${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s1`)),
    [`POST ${SSO}`]: afterPassword,
    "POST ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST": redirect(`${I}/ilias.php?baseClass=ilDashboardGUI&cmd=show`),
    "GET ovidius.uni-tuebingen.de/ilias.php": html(DASHBOARD),
  };
}

async function run(table: Table, credentials?: Credentials) {
  const { session, transport } = fakeSession(routes(table));
  let reads = 0;
  const outcome = await shibbolethPasswordLogin(credentials ?? { username: USER, readPassword: async () => (reads++, SECRET) })
    .logIn(session, null);
  const withSecret = transport.sent.filter((r) => (r.body ?? "").includes(SECRET));
  return { outcome, sent: transport.sent, withSecret, reads: () => reads };
}
const hostOfRequest = (r: SentRequest) => hostOf(r.url);
const consentPage = '<html><body><form id="attributeRelease" action="/idp/x" method="post">' +
  '<input type="radio" name="_shib_idp_consentOptions" value="x"><input type="submit" name="_eventId_proceed" value="Accept"></form></body></html>';

describe("shibbolethPasswordLogin", () => {
  it("logs in: password only in one manual POST to the IdP, SAML back to ILIAS", async () => {
    const { outcome, sent, withSecret, reads } = await run(baseRoutes(html(samlForm)));
    expect(outcome).toEqual({ kind: "ok", passwordSent: true });
    expect(reads()).toBe(1);
    expect(withSecret.map((r) => [r.method, hostOfRequest(r), r.redirect])).toEqual([["POST", "idp.uni-tuebingen.de", "manual"]]);
    const body = decodeForm(withSecret[0]?.body ?? "");
    expect([body.get("j_username"), body.get("_eventId_proceed"), body.has("donotcache"), body.has("_shib_idp_revokeConsent")])
      .toEqual([USER, "", false, false]);
    const saml = decodeForm(sent.find((r) => r.method === "POST" && hostOfRequest(r) === "ovidius.uni-tuebingen.de")?.body ?? "");
    expect([saml.get("SAMLResponse"), saml.get("RelayState"), saml.has("j_password")]).toEqual(["VEVTVC1TQU1MLVBMQVRaSEFMVEVS+/dGVzdA==",
      "cookie:1700000000_TEST", false]);
    expect(sent.filter((r) => r.url.includes("/ilias.php"))).toHaveLength(1);
  });

  it("follows the redirect after the password as a GET without body, also for 307/308", async () => {
    for (const status of [302, 303, 307, 308]) {
      const table = baseRoutes(redirect("/idp/profile/SAML2/Redirect/SSO?execution=e1s2", status));
      table[`GET ${SSO}`] = (r) => (/execution=e1s2/.test(r.url) ? html(samlForm) : /execution=/.test(r.url) ? html(idpForm)
        : redirect(`${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s1`));
      const { outcome, sent, withSecret } = await run(table);
      expect(outcome.kind, String(status)).toBe("ok");
      expect(withSecret).toHaveLength(1);
      expect(sent.filter((r) => r.url.includes("execution=e1s2")).map((r) => [r.method, r.body])).toEqual([["GET", null]]);
    }
  });

  it("never follows the password POST to a foreign host", async () => {
    const { outcome, sent } = await run(baseRoutes(redirect("https://boese.example.org/sammeln", 307)));
    expect(outcome).toMatchObject({ kind: "unclear", passwordSent: true, step: "password" });
    expect(outcome.kind === "unclear" && outcome.trace.endsWith("[blocked-host]")).toBe(true);
    expect(sent.filter((r) => hostOfRequest(r) === "boese.example.org")).toHaveLength(0);
  });

  it("checks the dashboard when the flow doesn't end on an ILIAS page", async () => {
    const table = baseRoutes(html(samlForm));
    table["POST ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST"] = html("<html><body>Weiter …</body></html>");
    const { outcome, sent } = await run(table);
    expect(outcome).toEqual({ kind: "ok", passwordSent: true });
    expect(sent.filter((r) => r.url.includes("/ilias.php"))).toHaveLength(1);
  });

  it("reports a definite rejection only with the IdP's error message", async () => {
    const rejected = await run(baseRoutes(html(idpForm.replace("<form", '<p class="form-error">Das Passwort ist falsch.</p><form'))));
    expect(rejected.outcome).toEqual({ kind: "rejected" });
    expect(JSON.stringify(rejected.outcome)).not.toContain(SECRET);
    const again = await run(baseRoutes(html(idpForm)));
    expect(again.outcome).toMatchObject({ kind: "unclear", step: "password" });
  });

  it("reads another error on the IdP form (an expired flow, a fault) as unclear, never as a rejected password", async () => {
    for (const message of ["Ihre Sitzung ist abgelaufen. Bitte versuchen Sie es erneut.", "An error occurred while processing your request.", "Falsch"]) {
      const outcome = (await run(baseRoutes(html(idpForm.replace("<form", `<p class="form-error">${message}</p><form`))))).outcome;
      expect(outcome, message).toMatchObject({ kind: "unclear", step: "password" });
    }
  });

  it("stops at consent and MFA without answering them", async () => {
    const consent = await run(baseRoutes(html(consentPage)));
    expect(consent.outcome).toEqual({ kind: "interactive", reason: "consent" });
    expect(consent.sent.filter((r) => r.method === "POST")).toHaveLength(1);
    const mfa = await run(baseRoutes(html('<form id="fudiscr-form" method="post" action="/idp/x"><input name="fudis_otp_input"></form>')));
    expect(mfa.outcome).toEqual({ kind: "interactive", reason: "mfa" });
    const early = baseRoutes(UNUSED);
    early[`GET ${SSO}`] = html(consentPage);
    const atStart = await run(early);
    expect([atStart.outcome, atStart.reads(), atStart.sent.filter((r) => r.method === "POST").length])
      .toEqual([{ kind: "interactive", reason: "consent" }, 0, 0]);
  });

  it("logs in without the password while a session is still valid", async () => {
    const idpSession = baseRoutes(UNUSED);
    idpSession[`GET ${SSO}`] = html(samlForm);
    const viaSaml = await run(idpSession);
    expect([viaSaml.outcome, viaSaml.reads()]).toEqual([{ kind: "ok", passwordSent: false }, 0]);
    const iliasSession = baseRoutes(UNUSED);
    iliasSession["GET ovidius.uni-tuebingen.de/shib_login.php"] = redirect(`${I}/ilias.php?baseClass=ilDashboardGUI&cmd=show`);
    iliasSession["GET ovidius.uni-tuebingen.de/ilias.php"] = html(course);
    expect((await run(iliasSession)).outcome).toEqual({ kind: "ok", passwordSent: false });
  });

  it("sends nothing to forms or redirects that point elsewhere", async () => {
    const saml = await run(baseRoutes(html(samlForm.replace("ovidius.uni-tuebingen.de", "boese.example.org"))));
    expect(saml.outcome).toMatchObject({ kind: "unclear", step: "password" });
    expect(saml.sent.filter((r) => hostOfRequest(r) === "boese.example.org")).toHaveLength(0);
    const foreignForm = baseRoutes(UNUSED);
    foreignForm[`GET ${SSO}`] = (r) => (/execution=/.test(r.url)
      ? html(idpForm.replace('action="/idp/profile/SAML2/Redirect/SSO?execution=', 'action="https://boese.example.org/sammeln?execution='))
      : redirect(`${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s1`));
    const form = await run(foreignForm);
    expect([form.outcome.kind, form.reads(), form.sent.filter((r) => hostOfRequest(r) === "boese.example.org").length]).toEqual(["unclear", 0, 0]);
    const getForm = baseRoutes(UNUSED);
    getForm[`GET ${SSO}`] = html(idpForm.replace('method="post"', 'method="get"'));
    expect((await run(getForm)).reads()).toBe(0);
  });

  it("posts the SAML assertion without following a redirect: a 307/308 is followed as a GET, never resends it", async () => {
    for (const status of [307, 308]) {
      const table = baseRoutes(html(samlForm));
      table["POST ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST"] = redirect(`${I}/ilias.php?baseClass=ilDashboardGUI`, status);
      const { outcome, sent } = await run(table);
      expect(outcome).toEqual({ kind: "ok", passwordSent: true });
      const withAssertion = sent.filter((r) => (r.body ?? "").includes("SAMLResponse"));
      expect(withAssertion.map((r) => [r.method, hostOfRequest(r), r.redirect])).toEqual([["POST", "ovidius.uni-tuebingen.de", "manual"]]);
    }
    const away = baseRoutes(html(samlForm));
    away["POST ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST"] = redirect("https://boese.example.org/acs", 307);
    const result = await run(away);
    expect(result.outcome).toMatchObject({ kind: "unclear", step: "saml" });
    expect(result.sent.filter((r) => hostOfRequest(r) === "boese.example.org")).toHaveLength(0);
  });

  it("reports network and server errors as unavailable, with the step", async () => {
    const down = baseRoutes(UNUSED);
    down["GET ovidius.uni-tuebingen.de/shib_login.php"] = () => { throw new Error("ECONNRESET"); };
    expect((await run(down)).outcome).toMatchObject({ kind: "unavailable", step: "start", error: "network" });
    const maintenance = baseRoutes(UNUSED);
    maintenance["GET ovidius.uni-tuebingen.de/shib_login.php"] = { status: 503, body: "weg" };
    expect((await run(maintenance)).outcome).toMatchObject({ kind: "unavailable", step: "start", status: 503 });
    const slow = await run(baseRoutes(() => { throw new UniError("timeout", { host: "idp.uni-tuebingen.de" }); }));
    expect(slow.outcome).toMatchObject({ kind: "unavailable", step: "password", error: "timeout", passwordSent: true });
  });

  it("is unclear when ILIAS still shows its login page after SAML", async () => {
    const table = baseRoutes(html(samlForm));
    table["GET ovidius.uni-tuebingen.de/ilias.php"] = html(iliasLogin);
    expect((await run(table)).outcome).toMatchObject({ kind: "unclear", step: "check" });
  });

  it("separates missing credentials from a wrong password and never posts an empty password", async () => {
    const noUser = await run(baseRoutes(html(samlForm)), { username: " ", readPassword: async () => SECRET });
    expect([noUser.outcome, noUser.sent.length]).toEqual([{ kind: "missing-credentials" }, 0]);
    for (const empty of [null, ""]) {
      const noPassword = await run(baseRoutes(html(samlForm)), { username: USER, readPassword: async () => empty });
      expect(noPassword.outcome).toEqual({ kind: "missing-credentials" });
      expect(noPassword.sent.filter((r) => r.method === "POST")).toHaveLength(0);
    }
  });

  it("traces an unknown page by step, status, kind and field names only", async () => {
    const unknown = '<html><head><title>Hinweis für ABC12345</title></head><body><form method="post" action="/idp/x">' +
      '<input type="hidden" name="csrf_token" value="WERT-99"><button name="_eventId_proceed">Weiter</button></form></body></html>';
    const { outcome } = await run(baseRoutes(html(unknown)));
    expect(outcome).toMatchObject({ kind: "unclear", passwordSent: true, step: "password" });
    const trace = outcome.kind === "unclear" ? outcome.trace : "";
    expect(trace).toBe("start 200 idp-login > password 200 unknown [csrf_token,_eventId_proceed]");
    for (const never of ["WERT-99", SECRET, USER, "ABC12345", "execution=", "Hinweis"]) expect(JSON.stringify(outcome)).not.toContain(never);
  });
});
