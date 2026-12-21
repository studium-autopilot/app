/**
 * ILIAS login over Shibboleth with username and password (the flow PFERD uses, github.com/Garmelon/PFERD, MIT):
 * 1. GET /shib_login.php: redirects to the IdP form, or straight to the SAML form or ILIAS while the IdP session is valid.
 * 2. IdP form (field j_username): the form's own hidden fields plus j_username, j_password, _eventId_proceed; the boxes
 *    "don't remember" and "revoke consent" stay unchecked, as in a browser. Posted with `redirect: "manual"` to the IdP host
 *    only; the Location is checked and followed as a GET, so a 307/308 can't resend the password anywhere.
 * 3. SAMLResponse (+ RelayState) posted back to ILIAS, at most three rounds, also with `redirect: "manual"`: a redirect is
 *    followed as a GET on an allowed host only, so a 307/308 can't forward the assertion.
 * 4. Logged in when the final page is a logged-in ILIAS page, else the dashboard is checked once.
 * Consent and MFA pages end the flow as `interactive`; the flow never submits them.
 */
import { ILIAS_HOST, ILIAS_ORIGIN, ILIAS_PATHS, IDP_HOST, LIMITS } from "../config";
import { isUniError } from "../errors";
import { fieldValue, formWithControl, readForms } from "../html/forms";
import { parseHtml, type ElementNode } from "../html/tree";
import type { Page, PageRequest, Session } from "../http/session";
import type { AbortSignalLike } from "../http/transport";
import { isAllowedUrl, resolveUrl, type FormField } from "../http/url";
import { classifyIliasPage, type IliasPageKind } from "../ilias/pageKind";
import { createLoginTrace, type Credentials, type Login, type LoginOutcome, type LoginStep } from "./types";

const UNCHECKED_BOXES = new Set(["donotcache", "_shib_idp_revokeConsent", "j_password", "_eventId_proceed"]);
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export function shibbolethPasswordLogin(credentials: Credentials): Login {
  return { service: "ilias", logIn: (session, signal) => logInWithPassword(session, credentials, signal) };
}

interface Fetched {
  page: Page;
  root: ElementNode;
  kind: IliasPageKind;
}

/** Control names of the page's forms (chosen by the server, never user values), for the trace of an unknown page. */
function formNames(fetched: Fetched): string {
  const names = readForms(fetched.root, fetched.page.url)
    .flatMap((form) => form.names)
    .filter((name) => /^[\w.:[\]-]{1,32}$/.test(name));
  return Array.from(new Set(names)).slice(0, 8).join(",");
}

async function logInWithPassword(
  session: Session,
  credentials: Credentials,
  signal: AbortSignalLike | null,
): Promise<LoginOutcome> {
  const username = credentials.username.trim();
  if (!username) return { kind: "missing-credentials" };
  const trace = createLoginTrace();
  let step: LoginStep = "start";
  let passwordSent = false;

  const load = async (at: LoginStep, request: PageRequest): Promise<Fetched> => {
    step = at;
    const page = await session.fetchPage({ ...request, signal });
    const root = parseHtml(page.body);
    const kind = classifyIliasPage(root, page.url);
    trace.add(at, page.status, kind);
    return { page, root, kind };
  };
  /** Posts `fields` without following a redirect, then follows one as a GET, only to an allowed host. */
  const postThenGet = async (at: LoginStep, url: string, fields: FormField[]): Promise<Fetched | "blocked-host"> => {
    const answer = await load(at, { url, form: fields, redirect: "manual" });
    const location = answer.page.headers.location;
    if (!REDIRECTS.has(answer.page.status) || !location) return answer;
    const next = resolveUrl(location, answer.page.url);
    if (!next || !session.isAllowed(next)) return "blocked-host";
    return load(at, { url: next });
  };
  const unclear = (detail: string): LoginOutcome => ({
    kind: "unclear",
    passwordSent,
    step,
    trace: `${trace.toString()} [${detail}]`,
  });
  const serverError = (fetched: Fetched): LoginOutcome | null =>
    fetched.page.status >= 500 || fetched.page.status === 429
      ? { kind: "unavailable", passwordSent, step, status: fetched.page.status, error: null, trace: trace.toString() }
      : null;
  const interactive = (kind: IliasPageKind): LoginOutcome | null =>
    kind === "consent"
      ? { kind: "interactive", reason: "consent" }
      : kind === "mfa"
        ? { kind: "interactive", reason: "mfa" }
        : null;

  try {
    let current = await load("start", { url: ILIAS_ORIGIN + ILIAS_PATHS.shibbolethLogin });
    const startProblem = serverError(current) ?? interactive(current.kind);
    if (startProblem) return startProblem;

    if (current.kind === "idp-login" || current.kind === "idp-rejected") {
      const form = formWithControl(readForms(current.root, current.page.url), "j_username");
      if (!form || form.method !== "POST" || !isAllowedUrl(form.action, [IDP_HOST])) return unclear("idp-form-target");
      const password = await credentials.readPassword();
      if (!password) return { kind: "missing-credentials" };
      const fields: FormField[] = form.fields.filter(([name]) => !UNCHECKED_BOXES.has(name) && name !== "j_username");
      fields.push(["j_username", username], ["j_password", password], ["_eventId_proceed", ""]);
      passwordSent = true;
      const answer = await postThenGet("password", form.action, fields);
      if (answer === "blocked-host") return unclear("blocked-host");
      const problem = serverError(answer) ?? interactive(answer.kind);
      if (problem) return problem;
      if (answer.kind === "ilias") return { kind: "ok", passwordSent };
      if (answer.kind === "idp-rejected") return { kind: "rejected" };
      if (answer.kind === "idp-login") return unclear("form-again");
      if (answer.kind !== "saml-post") return unclear(formNames(answer) || "no-forms");
      current = answer;
    }

    for (let round = 0; round < LIMITS.samlRounds && current.kind === "saml-post"; round++) {
      const form = formWithControl(readForms(current.root, current.page.url), "SAMLResponse");
      if (!form || !isAllowedUrl(form.action, [ILIAS_HOST])) return unclear("saml-target");
      const relayState = fieldValue(form, "RelayState");
      const fields: FormField[] = [["SAMLResponse", fieldValue(form, "SAMLResponse") ?? ""]];
      if (relayState !== null) fields.push(["RelayState", relayState]);
      const answer = await postThenGet("saml", form.action, fields);
      if (answer === "blocked-host") return unclear("blocked-host");
      current = answer;
      const problem = serverError(current) ?? interactive(current.kind);
      if (problem) return problem;
    }

    if (current.kind === "ilias") return { kind: "ok", passwordSent };
    const dashboard = await load("check", { url: ILIAS_ORIGIN + ILIAS_PATHS.dashboard });
    return dashboard.kind === "ilias"
      ? { kind: "ok", passwordSent }
      : (serverError(dashboard) ?? unclear("not-logged-in"));
  } catch (error) {
    if (!isUniError(error)) throw error;
    if (error.kind === "blocked-host") return unclear("blocked-host");
    return {
      kind: "unavailable",
      passwordSent,
      step,
      status: error.status,
      error: error.kind,
      trace: trace.toString(),
    };
  }
}
