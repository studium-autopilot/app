import { describe, expect, it } from "vitest";
import { UniError, shibbolethPasswordLogin } from "@studium-autopilot/uni";
import {
  IDP,
  IDP_REJECTED,
  ILIAS,
  PLACEHOLDER,
  SAML_FORM,
  SECRET,
  SSO,
  UNKNOWN_PAGE,
  html,
  post,
  rig,
  shibbolethRoutes,
  type Rig,
} from "./testing/fakeUniversity";
import { preparePasswordForm } from "./password";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const CONSENT_PAGE =
  '<html><body><form id="attributeRelease"><input name="_shib_idp_consentOptions"></form></body></html>';
const logIn = (r: Rig, password = PLACEHOLDER) =>
  shibbolethPasswordLogin({ username: "abc12345", readPassword: async () => password }).logIn(
    r.renderer.session("ilias"),
    null,
  );
const withSecret = (r: Rig) => r.hops.filter((h) => `${h.url} ${h.body ?? ""}`.includes(SECRET));
const kindOf = async (work: Promise<unknown>) => {
  const error = await work.then(
    () => null,
    (caught: unknown) => caught,
  );
  return error instanceof UniError ? error.kind : null;
};

describe("uni stored password and login safety (rule 10)", () => {
  it("injects the stored password only into the IdP login POST and refuses the placeholder anywhere else", async () => {
    const r = rig(shibbolethRoutes(html(SAML_FORM)));
    expect(await logIn(r)).toEqual({ kind: "ok", passwordSent: true });
    expect(withSecret(r).map((h) => [h.method, new URL(h.url).host])).toEqual([["POST", "idp.uni-tuebingen.de"]]);
    expect(new URLSearchParams(withSecret(r)[0]?.body ?? "").get("j_password")).toBe(SECRET);
    expect(r.hops.filter((h) => (h.body ?? "").includes(PLACEHOLDER))).toEqual([]);

    const check = rig(shibbolethRoutes(html(SAML_FORM)));
    for (const bad of [
      post(`${ILIAS}/ilias.php`, `j_password=${PLACEHOLDER}`),
      post(SSO, `j_username=${PLACEHOLDER}&j_password=x`),
      post(SSO, `j_password=${PLACEHOLDER}`, "follow"),
      post(`${IDP}/idp/elsewhere`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/idp/profile/../../x`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/idp/profile/%2e%2e/x`, `j_password=${PLACEHOLDER}`),
    ]) {
      expect(await kindOf(check.gate.text(bad, null)), bad.url + bad.body).toBe("blocked-host");
    }
    expect(check.hops).toEqual([]);
  });

  it("gives the stored password only to the user name it was stored with, and ends any other login without a trace", async () => {
    const claims = { taken: 0, released: 0 };
    const prepare = (service: "ilias" | "alma", url: string, form: readonly (readonly [string, string])[]) =>
      preparePasswordForm(
        { service, url, method: "POST", redirect: "manual", form },
        {
          placeholder: PLACEHOLDER,
          readStored: async (userName) => (userName === "abc12345" ? SECRET : null),
          claim: async () => (claims.taken++, { release: () => void claims.released++ }),
        },
      );
    const alma = "https://alma.uni-tuebingen.de/alma/rds?state=user&type=1&category=auth.login";
    const sent = await prepare("alma", alma, [
      ["asdf", "abc12345"],
      ["fdsa", PLACEHOLDER],
    ]);
    expect(sent).toEqual({
      form: [
        ["asdf", "abc12345"],
        ["fdsa", SECRET],
      ],
      usesStored: true,
    });
    expect(claims).toEqual({ taken: 1, released: 0 });
    for (const login of [
      prepare("alma", alma, [
        ["asdf", "xyz98765"],
        ["fdsa", PLACEHOLDER],
      ]),
      prepare("alma", alma, [["fdsa", PLACEHOLDER]]),
      prepare("ilias", SSO, [
        ["j_username", "xyz98765"],
        ["j_password", PLACEHOLDER],
      ]),
      prepare("ilias", SSO, [
        ["asdf", "abc12345"],
        ["j_username", "xyz98765"],
        ["j_password", PLACEHOLDER],
      ]),
    ])
      expect(await kindOf(login)).toBe("aborted");
    expect(claims).toEqual({ taken: 5, released: 4 });

    const gone = rig(shibbolethRoutes(html(SAML_FORM)), null);
    expect((await logIn(gone)).kind).toBe("unavailable");
    expect(gone.hops.filter((hop) => hop.method === "POST")).toEqual([]);
    expect(await gone.watch.mayUseStored("ilias")).toBe(true);
    expect(gone.saved().services.ilias.pausedUntil).toBeNull();
  });

  it("locks on rejection, pauses 24 h on unclear answer, never auto-consents, and sends at most one concurrent login", async () => {
    const rejected = rig(shibbolethRoutes(html(IDP_REJECTED)));
    expect(await logIn(rejected)).toEqual({ kind: "rejected" });
    expect((await logIn(rejected)).kind).toBe("unclear");
    expect(withSecret(rejected)).toHaveLength(1);
    await rejected.watch.reset();
    expect((await logIn(rejected)).kind).toBe("rejected");
    expect(withSecret(rejected)).toHaveLength(2);

    const unclear = rig(shibbolethRoutes(html(UNKNOWN_PAGE)));
    expect((await logIn(unclear)).kind).toBe("unclear");
    expect(unclear.saved().services.ilias.pausedUntil).toBe(unclear.clock.now() + DAY);
    await logIn(unclear);
    expect(withSecret(unclear)).toHaveLength(1);
    unclear.clock.advance(DAY + 1);
    await logIn(unclear);
    expect(withSecret(unclear)).toHaveLength(2);

    const consent = rig(shibbolethRoutes(html(CONSENT_PAGE)));
    expect(await logIn(consent)).toEqual({ kind: "interactive", reason: "consent" });
    expect(await consent.watch.mayUseStored("ilias")).toBe(false);
    expect(consent.hops.filter((h) => h.method === "POST" && h.url.startsWith(IDP))).toHaveLength(1);

    const race = rig(shibbolethRoutes(html(IDP_REJECTED)));
    const login = () => post(SSO, `j_username=abc12345&j_password=${PLACEHOLDER}`);
    const kinds = await Promise.all([kindOf(race.gate.text(login(), null)), kindOf(race.gate.text(login(), null))]);
    expect(withSecret(race)).toHaveLength(1);
    expect(kinds.sort()).toEqual(["blocked-host", null].sort());
  });

  it("lets exactly one login through after a real press once the university wanted a consent or answered unclearly", async () => {
    let answer = html(CONSENT_PAGE);
    const r = rig(shibbolethRoutes(() => answer));
    const sent = () => withSecret(r).length;
    r.watch.pressed();
    await logIn(r);
    // The press before the consent page is spent: its login was this one.
    await logIn(r);
    expect(sent()).toBe(1);

    r.watch.pressed();
    await logIn(r);
    expect(sent()).toBe(2);
    await logIn(r);
    await logIn(r);
    expect(sent()).toBe(2);

    // Many presses are still one login, and one pressed long ago is none.
    for (let i = 0; i < 5; i++) r.watch.pressed();
    await logIn(r);
    await logIn(r);
    expect(sent()).toBe(3);
    r.watch.pressed();
    r.clock.advance(2 * MINUTE + 1);
    await logIn(r);
    expect(sent()).toBe(3);

    answer = html(UNKNOWN_PAGE);
    r.watch.pressed();
    await logIn(r);
    await logIn(r);
    expect(sent()).toBe(4);
    expect(r.saved().services.ilias.pausedUntil).not.toBeNull();

    answer = html(SAML_FORM);
    r.watch.pressed();
    expect(await logIn(r)).toEqual({ kind: "ok", passwordSent: true });
    expect(r.saved().services.ilias).toEqual({ pausedUntil: null, interactive: null });
  });

  it("never lets a press past a rejected password or a login that is still unanswered", async () => {
    const rejected = rig(shibbolethRoutes(html(IDP_REJECTED)));
    await logIn(rejected);
    for (let i = 0; i < 5; i++) {
      rejected.watch.pressed();
      await logIn(rejected);
    }
    expect(withSecret(rejected)).toHaveLength(1);

    const held = rig(shibbolethRoutes(html(CONSENT_PAGE)));
    await logIn(held);
    held.watch.pressed();
    const login = () => held.gate.text(post(SSO, `j_username=abc12345&j_password=${PLACEHOLDER}`), null);
    await Promise.all([kindOf(login()), kindOf(login()), kindOf(login())]);
    expect(withSecret(held)).toHaveLength(2);

    expect(await held.watch.claim("ilias")).toBeNull();
    held.watch.pressed();
    const out = await held.watch.claim("ilias");
    for (let i = 0; i < 3; i++) {
      held.watch.pressed();
      expect(await held.watch.claim("ilias")).toBeNull();
    }
    out?.release();
    expect(await held.watch.claim("ilias")).not.toBeNull();
  });

  it("gives one press to one service, whichever asks first, and another service's own login doesn't spend it", async () => {
    const r = rig({});
    const consent = { kind: "interactive", reason: "consent" } as const;
    await (await r.watch.mailClaim())?.answered(consent);
    await r.watch.claim("ilias");
    await r.watch.answered("ilias", SSO, { url: SSO, status: 200, headers: {}, body: CONSENT_PAGE } as never, true);
    r.watch.pressed();
    (await r.watch.claim("alma"))?.release();
    expect(await r.watch.mailClaim()).not.toBeNull();
    expect(await r.watch.claim("ilias")).toBeNull();
  });
});
