/**
 * The stored password never leaves the main process except inside the login form POST (AGENTS.md › Promises). The renderer reads a
 * placeholder instead (`secrets.ts`); this guard swaps it for the password, read from the vault right before the request, and
 * only where the login flows of packages/uni put it: the field `j_password` of a POST to the IdP (ILIAS) and the field `fdsa` of
 * a POST to Alma's `/alma/rds`, each with `redirect: "manual"` so a 307/308 can't carry it on. Anything else that holds the
 * placeholder, or a password field aimed elsewhere, is refused before it is sent. A password the student just typed (the check of
 * a new login) passes the same target check; it was in the renderer anyway.
 *
 * The stored password goes only with the user name it was stored with. A login begun before another account was stored gets none:
 * it ends as given up (`aborted`), before anything is sent and without a word to the login rules.
 */
import { ALMA_HOST, ALMA_PATHS, IDP_HOST, UniError, hostOf, parseUrl, type FormField } from "@studium-autopilot/uni";
import type { DesktopService } from "./services";

/** Where a password may go: the service, the field, and the request it must be. */
interface PasswordTarget {
  service: DesktopService;
  field: string;
  /** The field of the same form with the user name. */
  nameField: string;
  host: string;
  /** The path the POST must have (query ignored): exactly, or matching the pattern. */
  path: string | RegExp;
}

/**
 * The IdP's login form posts to its profile endpoint, `/idp/profile/SAML2/Redirect/SSO` (the flow's state is in the query), as
 * `packages/uni`'s Shibboleth login reads it from the form. Plain segments only: no dot segment or escape that a URL parser would
 * resolve to another path.
 */
const IDP_LOGIN_PATH = /^\/idp\/profile(?:\/[A-Za-z0-9_-]+)+$/;

const TARGETS: readonly PasswordTarget[] = [
  { service: "ilias", field: "j_password", nameField: "j_username", host: IDP_HOST, path: IDP_LOGIN_PATH },
  { service: "alma", field: "fdsa", nameField: "asdf", host: ALMA_HOST, path: ALMA_PATHS.loginAction },
];
const PASSWORD_FIELDS = new Set(TARGETS.map((target) => target.field));

export interface OutgoingRequest {
  service: DesktopService;
  url: string;
  method: "GET" | "POST";
  redirect: "follow" | "manual";
  form: readonly FormField[] | null;
}

export interface PasswordGuardDeps {
  /** What the renderer reads in place of the stored password: random per run, so a page can't know it. */
  placeholder: string;
  /** The stored password, decrypted now; null when none is stored with this user name. */
  readStored(userName: string): Promise<string | null>;
  /**
   * The login rules' claim on the stored password for this service (`loginWatch.ts`), taken before the vault is read: null when it
   * may not go now, so two POSTs at once can't both pass the rules.
   */
  claim(service: DesktopService): Promise<{ release(): void } | null>;
}

/** The form to send, and whether it carries the stored password (its answer then goes to the login rules). */
export interface PreparedForm {
  form: readonly FormField[] | null;
  usesStored: boolean;
}

const refused = (url: string) => new UniError("blocked-host", { host: hostOf(url) });

function isTarget(request: OutgoingRequest, field: string): boolean {
  const target = TARGETS.find((candidate) => candidate.field === field);
  const parsed = parseUrl(request.url);
  return (
    target !== undefined &&
    parsed !== null &&
    request.service === target.service &&
    request.method === "POST" &&
    request.redirect === "manual" &&
    parsed.host === target.host &&
    (typeof target.path === "string" ? parsed.path === target.path : target.path.test(parsed.path))
  );
}

/**
 * The form to send: unchanged, or with the placeholder replaced by the stored password. Throws `blocked-host` (nothing sent) for a
 * placeholder outside a password field, a password field outside its login POST, or the stored password while the login rules
 * hold it back.
 */
export async function preparePasswordForm(request: OutgoingRequest, deps: PasswordGuardDeps): Promise<PreparedForm> {
  if (request.url.includes(deps.placeholder)) throw refused(request.url);
  if (!request.form) return { form: null, usesStored: false };
  let usesStored = false;
  for (const [name, value] of request.form) {
    if (name.includes(deps.placeholder)) throw refused(request.url);
    const passwordField = PASSWORD_FIELDS.has(name);
    if (passwordField && !isTarget(request, name)) throw refused(request.url);
    if (!value.includes(deps.placeholder)) continue;
    if (!passwordField || value !== deps.placeholder) throw refused(request.url);
    usesStored = true;
  }
  if (!usesStored) return { form: request.form, usesStored: false };
  const claim = await deps.claim(request.service);
  if (!claim) throw refused(request.url);
  const nameField = TARGETS.find((target) => target.service === request.service)?.nameField;
  const userName = request.form.find(([name]) => name === nameField)?.[1] ?? "";
  const password = await deps.readStored(userName).catch((error: unknown) => {
    claim.release();
    throw error;
  });
  if (!password) {
    claim.release();
    throw new UniError("aborted", { host: hostOf(request.url) });
  }
  return {
    form: request.form.map(([name, value]): FormField => [name, value === deps.placeholder ? password : value]),
    usesStored: true,
  };
}
