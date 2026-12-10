import { describe, expect, it } from "vitest";
import { UniError, shibbolethPasswordLogin } from "@studium-autopilot/uni";
import {
  IDP,
  IDP_FORM,
  IDP_REJECTED,
  ILIAS,
  PLACEHOLDER,
  SAML_FORM,
  SECRET,
  SSO,
  UNKNOWN_PAGE,
  html,
  post,
  redirect,
  rig,
  shibbolethRoutes,
  type Reply,
  type Rig,
} from "./testing/fakeUniversity";

const DAY = 24 * 60 * 60 * 1000;

/** The renderer's login, exactly as on the phone: packages/uni's flow; the renderer's "stored password" is what it reads. */
const logIn = (r: Rig, password = PLACEHOLDER) =>
  shibbolethPasswordLogin({ username: "abc12345", readPassword: async () => password }).logIn(r.renderer.session("ilias"), null);

const withSecret = (r: Rig) => r.hops.filter((hop) => `${hop.url} ${hop.body ?? ""}`.includes(SECRET));
const withPlaceholder = (r: Rig) => r.hops.filter((hop) => `${hop.url} ${hop.body ?? ""}`.includes(PLACEHOLDER));

async function kindOf(work: Promise<unknown>): Promise<string | null> {
  const error = await work.then(() => null, (caught: unknown) => caught);
  return error instanceof UniError ? error.kind : null;
}

describe("the stored password in the main process (AGENTS.md rule 10)", () => {
  it("goes out only inside the IdP's login POST, swapped in for the placeholder the renderer holds", async () => {
    const r = rig(shibbolethRoutes(html(SAML_FORM)));
    expect(await logIn(r)).toEqual({ kind: "ok", passwordSent: true });
    expect(withSecret(r).map((hop) => [hop.method, new URL(hop.url).host])).toEqual([["POST", "idp.uni-tuebingen.de"]]);
    expect(new URLSearchParams(withSecret(r)[0]?.body ?? "").get("j_password")).toBe(SECRET);
    expect(withPlaceholder(r)).toEqual([]);
    expect(r.saved().rejectedAt).toBeNull();
  });

  it("refuses the placeholder anywhere else, and a password field aimed anywhere but the login POST", async () => {
    const r = rig(shibbolethRoutes(html(SAML_FORM)));
    const cases = [
      post(`${ILIAS}/ilias.php`, `note=${PLACEHOLDER}`),
      post(`${SSO}?x=${PLACEHOLDER}`, "a=b"),
      post(SSO, `j_username=${PLACEHOLDER}&j_password=x`),
      post(SSO, `j_password=${PLACEHOLDER}`, "follow"),
      post(`${ILIAS}/ilias.php`, `j_password=${PLACEHOLDER}`),
      post(`${ILIAS}/ilias.php`, "j_password=getippt"),
      post("https://alma.uni-tuebingen.de/alma/pages/x.xhtml", `fdsa=${PLACEHOLDER}`),
      post("https://alma.uni-tuebingen.de/alma/rds?category=auth.login", `j_password=${PLACEHOLDER}`),
      post(SSO, `j_password=x${PLACEHOLDER}`),
      // The IdP's host, but not its login endpoint: the password POST goes to /idp/profile/… only, in plain segments.
      post(`${IDP}/idp/elsewhere`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/idp/profile`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/idp/profile/../../x`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/idp/profile/%2e%2e/%2e%2e/x`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/idp/profile/SAML2\\..\\..\\x`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/idp/profilex/SAML2/Redirect/SSO`, `j_password=${PLACEHOLDER}`),
      post(`${IDP}/x/idp/profile/SAML2/Redirect/SSO`, "j_password=getippt"),
    ];
    for (const request of cases) expect(await kindOf(r.gate.text(request, null)), request.url + request.body).toBe("blocked-host");
    expect(r.hops).toEqual([]);
  });

  it("lets a password the student just typed go to the same POST only (the check of a new login)", async () => {
    const r = rig(shibbolethRoutes(html(SAML_FORM)), null);
    expect(await logIn(r, "getippt-123")).toEqual({ kind: "ok", passwordSent: true });
    expect(r.hops.filter((hop) => (hop.body ?? "").includes("getippt-123")).map((hop) => new URL(hop.url).host)).toEqual(["idp.uni-tuebingen.de"]);
  });

  it("locks the stored password after a rejection until the student saves one again", async () => {
    const r = rig(shibbolethRoutes(html(IDP_REJECTED)));
    expect(await logIn(r)).toEqual({ kind: "rejected" });
    expect(r.saved().rejectedAt).not.toBeNull();
    // The renderer tries again regardless: the main process sends nothing with the password.
    expect((await logIn(r)).kind).toBe("unclear");
    expect(withSecret(r)).toHaveLength(1);
    await r.watch.reset();
    expect((await logIn(r)).kind).toBe("rejected");
    expect(withSecret(r)).toHaveLength(2);
  });

  it("judges the page the POST's redirect leads to", async () => {
    const routes = shibbolethRoutes(redirect(`${SSO}?execution=e1s2`, 303));
    routes["GET idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO"] = (hop) => html(hop.url.includes("e1s2") ? IDP_REJECTED : IDP_FORM);
    const r = rig(routes);
    expect(await logIn(r)).toEqual({ kind: "rejected" });
    expect(r.saved().rejectedAt).not.toBeNull();
  });

  it("pauses the stored password for 24 hours after an answer nobody knows", async () => {
    const r = rig(shibbolethRoutes(html(UNKNOWN_PAGE)));
    expect((await logIn(r)).kind).toBe("unclear");
    expect(r.saved().services.ilias.pausedUntil).toBe(r.clock.now() + DAY);
    await logIn(r);
    expect(withSecret(r)).toHaveLength(1);
    r.clock.advance(DAY + 1);
    await logIn(r);
    expect(withSecret(r)).toHaveLength(2);
  });

  it("after a consent page holds the stored password back however long and however often the student taps, until one is entered again", async () => {
    const consent: Reply = html('<html><body><form id="attributeRelease"><input name="_shib_idp_consentOptions"></form></body></html>');
    let confirmedInBrowser = false;
    const r = rig(shibbolethRoutes(() => (confirmedInBrowser ? html(SAML_FORM) : consent)));
    expect(await logIn(r)).toEqual({ kind: "interactive", reason: "consent" });
    // The student confirms in the browser; a week later the app still doesn't send the stored password, tap or not.
    confirmedInBrowser = true;
    r.clock.advance(7 * DAY);
    expect(await r.watch.mayUseStored("ilias")).toBe(false);
    expect((await logIn(r)).kind).toBe("unclear");
    expect(withSecret(r)).toHaveLength(1);
    // Never answered for the student: nothing but the one password POST went to the IdP.
    expect(r.hops.filter((hop) => hop.method === "POST" && hop.url.startsWith(IDP))).toHaveLength(1);
    // Entering the password again (the check sends the typed one, saving it starts the rules over) gets the stored one going.
    expect(await logIn(r, "neu-getippt")).toEqual({ kind: "ok", passwordSent: true });
    await r.watch.reset();
    expect(await logIn(r)).toEqual({ kind: "ok", passwordSent: true });
    expect(withSecret(r)).toHaveLength(2);
  });

  it("holds the stored password back after a consent page, and counts a POST whose answer never came as unclear", async () => {
    const consent: Reply = html('<html><body><form id="attributeRelease"><input name="_shib_idp_consentOptions"></form></body></html>');
    const r = rig(shibbolethRoutes(consent));
    expect(await logIn(r)).toEqual({ kind: "interactive", reason: "consent" });
    await logIn(r);
    expect(withSecret(r)).toHaveLength(1);

    const lost = rig(shibbolethRoutes(redirect(`${IDP}/idp/elsewhere`, 302)));
    await logIn(lost);
    expect(await lost.watch.mayUseStored("ilias")).toBe(false);
    expect(lost.saved().services.ilias.pausedUntil).not.toBeNull();
  });
});

