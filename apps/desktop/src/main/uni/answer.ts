/**
 * What the page after a login POST with the stored password says about that password, read with packages/uni's own page
 * classifiers, as its login flows read it (`login/shibboleth.ts`, `alma/session.ts`): accepted, rejected, a page for the student
 * (consent, second factor), the server unable to answer, or a page nobody knows. Only the kind matters to the login rules.
 */
import {
  ALMA_BRAKES,
  almaPageKind,
  classifyAlmaLoginFailure,
  classifyIliasPage,
  parseHtml,
  unavailableStatus,
  type LoginOutcome,
  type Page,
} from "@studium-autopilot/uni";

const unavailable = (status: number): LoginOutcome => ({
  kind: "unavailable",
  passwordSent: true,
  step: "password",
  status,
  error: null,
  trace: "desktop",
});
const unclear: LoginOutcome = { kind: "unclear", passwordSent: true, step: "password", trace: "desktop" };

function iliasAnswer(page: Page): LoginOutcome {
  if (unavailableStatus(page.status, page.headers, [429])) return unavailable(page.status);
  const kind = classifyIliasPage(parseHtml(page.body), page.url);
  // The SAML form comes only after the IdP accepted the password; what follows it no longer concerns the password.
  if (kind === "ilias" || kind === "saml-post") return { kind: "ok", passwordSent: true };
  if (kind === "idp-rejected") return { kind: "rejected" };
  if (kind === "consent" || kind === "mfa") return { kind: "interactive", reason: kind };
  return unclear;
}

function almaAnswer(page: Page): LoginOutcome {
  if (unavailableStatus(page.status, page.headers, ALMA_BRAKES)) return unavailable(page.status);
  const root = parseHtml(page.body);
  if (almaPageKind(root) === "logged-in") return { kind: "ok", passwordSent: true };
  const failure = classifyAlmaLoginFailure(root);
  if (failure === "rejected") return { kind: "rejected" };
  if (failure === "mfa" || failure === "consent") return { kind: "interactive", reason: failure };
  if (failure === "maintenance") return unavailable(page.status);
  return unclear;
}

export function passwordAnswer(service: "ilias" | "alma", page: Page): LoginOutcome {
  return service === "ilias" ? iliasAnswer(page) : almaAnswer(page);
}

export const UNANSWERED: LoginOutcome = unclear;
