/**
 * Alma (HISinOne) pages, as measured on 18.10.2026 (see `fixtures/ilias-markup.md`):
 * - The login form is #mobileLoginForm, posting to https://alma.uni-tuebingen.de:443/alma/rds?…category=auth.login with the
 *   hidden fields userInfo and ajax-token; username "asdf", password "fdsa".
 * - Every logged-in page also carries the hidden #sessionTimeoutLoginForm with asdf/fdsa, so a password field alone means
 *   nothing; logged in shows only as a link with category=auth.logout.
 * - A rejected login shows the form again under .error_infobox with "Ihre Anmeldung war leider nicht erfolgreich …" (seen with
 *   an invented username; a real account with a wrong password is assumed to look the same).
 */
import { ALMA_HOST, ALMA_PATHS } from "../config";
import { readForms } from "../html/forms";
import { attr, findAll, findFirst, hasClass, textOf } from "../html/query";
import type { ElementNode } from "../html/tree";
import { isAllowedUrl, parseUrl, queryParam, type FormField } from "../http/url";

export type AlmaPageKind = "logged-in" | "login" | "unknown";

export type AlmaLoginFailure = "rejected" | "unclear" | "mfa" | "consent" | "maintenance" | "unknown";

export interface AlmaLoginForm {
  /** Normalised (":443" dropped), checked: https, Alma host, /alma/rds, category=auth.login. */
  action: string;
  /** The form's own fields without username and password; those are added when sending. */
  fields: FormField[];
}

const REJECTED = ["Ihre Anmeldung war leider nicht erfolgreich"];
const LOGOUT_LINK = /[?&]category=auth\.logout(&|$)/;

const hasLogoutLink = (root: ElementNode) =>
  !!findFirst(root, (e) => e.name === "a" && LOGOUT_LINK.test(attr(e, "href")));

/** Forms with the password field, except the hidden one on every logged-in page. */
function loginForms(root: ElementNode): ElementNode[] {
  return findAll(
    root,
    (e) =>
      e.name === "form" &&
      attr(e, "id") !== "sessionTimeoutLoginForm" &&
      !!findFirst(e, (x) => x.name === "input" && attr(x, "name") === "fdsa"),
  );
}

export function almaPageKind(root: ElementNode): AlmaPageKind {
  if (hasLogoutLink(root)) return "logged-in";
  return loginForms(root).length ? "login" : "unknown";
}

function normaliseAction(action: string): string | null {
  const parsed = parseUrl(action);
  if (!parsed || !isAllowedUrl(action, [ALMA_HOST])) return null;
  if (parsed.path !== ALMA_PATHS.loginAction || queryParam(action, "category") !== "auth.login") return null;
  return `https://${ALMA_HOST}${parsed.path}${parsed.query}`;
}

/** The login form of the start page, or null when there is none or it doesn't point exactly at Alma's login. */
export function readAlmaLoginForm(root: ElementNode, url: string): AlmaLoginForm | null {
  const candidates = loginForms(root);
  const element = candidates.find((form) => attr(form, "id") === "mobileLoginForm") ?? candidates[0];
  if (!element || !findFirst(element, (e) => e.name === "input" && attr(e, "name") === "asdf")) return null;
  // By its own fields too: two forms without id and name can't be told apart by those alone.
  const form = readForms(root, url).find(
    (candidate) =>
      candidate.id === attr(element, "id") &&
      candidate.name === attr(element, "name") &&
      candidate.names.includes("asdf") &&
      candidate.names.includes("fdsa"),
  );
  if (!form || form.method !== "POST") return null;
  const action = normaliseAction(form.action);
  return action ? { action, fields: form.fields.filter(([name]) => name !== "asdf" && name !== "fdsa") } : null;
}

function errorMessages(root: ElementNode): string[] {
  const boxes = findAll(
    root,
    (e) => hasClass(e, "error_infobox") || attr(e, "data-infobox-type").toLowerCase() === "error",
  );
  return boxes.flatMap((box) => findAll(box, (e) => e.name === "li").map(textOf)).filter(Boolean);
}

/** Why the page after the login POST is not logged in. Only the known rejection message counts as "rejected". */
export function classifyAlmaLoginFailure(root: ElementNode): AlmaLoginFailure {
  if (almaPageKind(root) === "login") {
    return errorMessages(root).some((message) => REJECTED.some((start) => message.startsWith(start)))
      ? "rejected"
      : "unclear";
  }
  const visible = findAll(
    root,
    (e) => e.name === "input" && ["text", "number", "tel", ""].includes(attr(e, "type").toLowerCase()),
  );
  if (
    visible.some((e) =>
      /otp|totp|einmal|zwei|second|mfa|2fa|\btan\b/i.test(
        `${attr(e, "name")} ${attr(e, "id")} ${attr(e, "autocomplete")}`,
      ),
    )
  ) {
    return "mfa";
  }
  const text = textOf(root).toLowerCase();
  if (
    findFirst(root, (e) => e.name === "form") &&
    /zustimm|einverstanden|nutzungsbedingungen|akzeptier|consent|terms of use|i agree/.test(text)
  ) {
    return "consent";
  }
  if (/wartung|maintenance|nicht erreichbar|nicht verfügbar|temporarily unavailable/.test(text)) return "maintenance";
  return "unknown";
}

/** Structure of an Alma page without its content, for unclear outcomes and the canary. */
export function almaSignature(root: ElementNode): string {
  const count = (test: (e: ElementNode) => boolean) => findAll(root, test).length;
  return [
    `kind=${almaPageKind(root)}`,
    `forms=${count((e) => e.name === "form")}`,
    `loginForms=${loginForms(root).length}`,
    `errors=${errorMessages(root).length}`,
    `textareas=${count((e) => e.name === "textarea")}`,
    `permalinks=${count((e) => !!attr(e, "data-page-permalink"))}`,
  ].join(";");
}
