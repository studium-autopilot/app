import { describe, expect, it } from "vitest";
import idpForm from "../../fixtures/ilias-login/idp-form.html?raw";
import samlForm from "../../fixtures/ilias-login/saml-post.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import { UniError } from "../errors";
import {
  decodeForm,
  fakeSession,
  html,
  redirect,
  routes,
  type FakeReply,
  type FakeServer,
  type SentRequest,
} from "../http/fakeTransport";
import { hostOf } from "../http/url";
import { shibbolethPasswordLogin } from "./shibboleth";
import type { Credentials } from "./types";

const I = "https://ovidius.uni-tuebingen.de";
const P = "https://idp.uni-tuebingen.de";
const SECRET = "Sentinel-Geheim-4711";
const USER = "abc12345";
const DASHBOARD =
  '<html><body><ul class="il-maincontrols-metabar"><li><a href="ilias.php?baseClass=ilDashboardGUI">Dashboard</a></li></ul></body></html>';
const SSO = "idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO";
const UNUSED: FakeReply = { status: 500, body: "unexpected request" };

type Table = Record<string, FakeReply | FakeServer>;
function baseRoutes(afterPassword: FakeReply | FakeServer): Table {
  return {
    "GET ovidius.uni-tuebingen.de/shib_login.php": redirect(
      `${P}/idp/profile/SAML2/Redirect/SSO?SAMLRequest=abc&RelayState=xyz`,
    ),
    [`GET ${SSO}`]: (r) =>
      /execution=/.test(r.url) ? html(idpForm) : redirect(`${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s1`),
    [`POST ${SSO}`]: afterPassword,
    "POST ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST": redirect(
      `${I}/ilias.php?baseClass=ilDashboardGUI&cmd=show`,
    ),
    "GET ovidius.uni-tuebingen.de/ilias.php": html(DASHBOARD),
  };
}

async function run(table: Table, credentials?: Credentials) {
  const { session, transport } = fakeSession(routes(table));
  let reads = 0;
  const outcome = await shibbolethPasswordLogin(
    credentials ?? { username: USER, readPassword: async () => (reads++, SECRET) },
  ).logIn(session, null);
  const withSecret = transport.sent.filter((r) => (r.body ?? "").includes(SECRET));
  return { outcome, sent: transport.sent, withSecret, reads: () => reads };
}
const hostOfRequest = (r: SentRequest) => hostOf(r.url);
const consentPage =
  '<html><body><form id="attributeRelease" action="/idp/x" method="post"><input type="radio" name="_shib_idp_consentOptions" value="x"></form></body></html>';

describe("shibbolethPasswordLogin safety", () => {
  it("sends the password only in one manual POST to the IdP and posts SAML back to ILIAS", async () => {
    const { outcome, sent, withSecret, reads } = await run(baseRoutes(html(samlForm)));
    expect(outcome).toEqual({ kind: "ok", passwordSent: true });
    expect(reads()).toBe(1);
    expect(withSecret.map((r) => [r.method, hostOfRequest(r), r.redirect])).toEqual([
      ["POST", "idp.uni-tuebingen.de", "manual"],
    ]);
    const body = decodeForm(withSecret[0]?.body ?? "");
    expect([body.get("j_username"), body.has("donotcache"), body.has("_shib_idp_revokeConsent")]).toEqual([
      USER,
      false,
      false,
    ]);
    const saml = decodeForm(
      sent.find((r) => r.method === "POST" && hostOfRequest(r) === "ovidius.uni-tuebingen.de")?.body ?? "",
    );
    expect([saml.get("SAMLResponse"), saml.has("j_password")]).toEqual([
      "VEVTVC1TQU1MLVBMQVRaSEFMVEVS+/dGVzdA==",
      false,
    ]);
  });

  it("follows 307/308 after password or SAML as GET without resending secrets, and blocks foreign redirects/forms", async () => {
    const table = baseRoutes(redirect("/idp/profile/SAML2/Redirect/SSO?execution=e1s2", 307));
    table[`GET ${SSO}`] = (r) =>
      /execution=e1s2/.test(r.url)
        ? html(samlForm)
        : /execution=/.test(r.url)
          ? html(idpForm)
          : redirect(`${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s1`);
    const res = await run(table);
    expect([res.outcome.kind, res.withSecret.length]).toEqual(["ok", 1]);
    expect(res.sent.filter((r) => r.url.includes("execution=e1s2")).map((r) => [r.method, r.body])).toEqual([
      ["GET", null],
    ]);

    const away = await run(baseRoutes(redirect("https://boese.example.org/sammeln", 307)));
    expect(away.outcome).toMatchObject({ kind: "unclear", passwordSent: true, step: "password" });
    expect(away.sent.filter((r) => hostOfRequest(r) === "boese.example.org")).toHaveLength(0);

    const foreignForm = baseRoutes(UNUSED);
    foreignForm[`GET ${SSO}`] = (r) =>
      /execution=/.test(r.url)
        ? html(
            idpForm.replace(
              'action="/idp/profile/SAML2/Redirect/SSO?execution=',
              'action="https://boese.example.org/x?execution=',
            ),
          )
        : redirect(`${P}/idp/profile/SAML2/Redirect/SSO?execution=e1s1`);
    const f = await run(foreignForm);
    expect([f.outcome.kind, f.reads(), f.sent.filter((r) => hostOfRequest(r) === "boese.example.org").length]).toEqual([
      "unclear",
      0,
      0,
    ]);
  });

  it("separates definite rejection from unclear errors, stops at consent/MFA without answering, and reuses active sessions", async () => {
    const rejected = await run(
      baseRoutes(html(idpForm.replace("<form", '<p class="form-error">Das Passwort ist falsch.</p><form'))),
    );
    expect(rejected.outcome).toEqual({ kind: "rejected" });
    expect(JSON.stringify(rejected.outcome)).not.toContain(SECRET);
    expect(
      (
        await run(
          baseRoutes(html(idpForm.replace("<form", '<p class="form-error">Ihre Sitzung ist abgelaufen.</p><form'))),
        )
      ).outcome,
    ).toMatchObject({ kind: "unclear", step: "password" });

    const consent = await run(baseRoutes(html(consentPage)));
    expect([consent.outcome, consent.sent.filter((r) => r.method === "POST").length]).toEqual([
      { kind: "interactive", reason: "consent" },
      1,
    ]);
    const mfa = await run(
      baseRoutes(html('<form id="fudiscr-form" method="post" action="/idp/x"><input name="fudis_otp_input"></form>')),
    );
    expect(mfa.outcome).toEqual({ kind: "interactive", reason: "mfa" });

    const active = baseRoutes(UNUSED);
    active["GET ovidius.uni-tuebingen.de/shib_login.php"] = redirect(
      `${I}/ilias.php?baseClass=ilDashboardGUI&cmd=show`,
    );
    active["GET ovidius.uni-tuebingen.de/ilias.php"] = html(course);
    expect((await run(active)).outcome).toEqual({ kind: "ok", passwordSent: false });
  });

  it("never posts empty credentials, handles unavailable/login-loop, and keeps trace value-free", async () => {
    const empty = await run(baseRoutes(html(samlForm)), { username: USER, readPassword: async () => "" });
    expect([empty.outcome, empty.sent.filter((r) => r.method === "POST").length]).toEqual([
      { kind: "missing-credentials" },
      0,
    ]);

    const slow = await run(
      baseRoutes(() => {
        throw new UniError("timeout", { host: "idp.uni-tuebingen.de" });
      }),
    );
    expect(slow.outcome).toMatchObject({ kind: "unavailable", step: "password", error: "timeout" });

    const loop = baseRoutes(html(samlForm));
    loop["GET ovidius.uni-tuebingen.de/ilias.php"] = html(iliasLogin);
    expect((await run(loop)).outcome).toMatchObject({ kind: "unclear", step: "check" });

    const unknown = await run(
      baseRoutes(
        html(
          '<form method="post" action="/idp/x"><input type="hidden" name="csrf_token" value="WERT-99"><button name="_eventId_proceed">Go</button></form>',
        ),
      ),
    );
    expect(unknown.outcome).toMatchObject({
      kind: "unclear",
      trace: "start 200 idp-login > password 200 unknown [csrf_token,_eventId_proceed]",
    });
    for (const secret of ["WERT-99", SECRET, USER]) expect(JSON.stringify(unknown.outcome)).not.toContain(secret);
  });
});
