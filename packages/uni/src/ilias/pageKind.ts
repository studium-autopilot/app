/**
 * The one page classifier for ILIAS and its IdP, plus the value-free page signature. Every reader and the login flow ask this
 * file what a page is; the markup anchors are listed in `fixtures/ilias-markup.md`.
 */
import { attr, byId, findAll, findFirst, hasClass, rawText, textOf } from "../html/query";
import { readFailed, type ReadFailed } from "../html/read";
import type { ElementNode } from "../html/tree";
import { parseUrl, queryParam, resolveUrl } from "../http/url";

export type IliasPageKind =
  /** A logged-in ILIAS page. */
  | "ilias"
  /** The ILIAS login page: no session, or it expired. */
  | "ilias-login"
  | "no-access"
  | "not-found"
  /** The repository root without an error message; ILIAS sends unknown objects there silently. */
  | "start-page"
  | "idp-login"
  /** The IdP form again, with an error message: the password was rejected. */
  | "idp-rejected"
  /** The auto-submit form carrying the SAMLResponse. */
  | "saml-post"
  /** The IdP asks to release attributes to ILIAS. Never answered by the app. */
  | "consent"
  /** A second factor is required. */
  | "mfa"
  | "unknown";

export type MessageLevel = "error" | "info" | "success" | "warning";

export interface PageMessage {
  level: MessageLevel;
  text: string;
}

export interface Permalink {
  url: string;
  type: string;
  refId: string;
}

const NO_ACCESS =
  /keine Berechtigung|kein Zugriff|nicht berechtigt|no permission|permission denied|not permitted|access denied/i;
const NOT_FOUND = /nicht gefunden|existiert nicht|gelöscht|not found|does not exist|deleted/i;
const MFA_FIELDS = new Set(["fudis_otp_input", "j_tokenNumber", "otp"]);
const LEVELS: readonly (readonly [string, MessageLevel])[] = [
  ["alert-danger", "error"],
  ["alert-info", "info"],
  ["alert-success", "success"],
  ["alert-warning", "warning"],
];

const control = (root: ElementNode, name: string) =>
  findFirst(
    root,
    (e) => (e.name === "input" || e.name === "button" || e.name === "select") && attr(e, "name") === name,
  );

export const metabarOf = (root: ElementNode) => findFirst(root, (e) => hasClass(e, "il-maincontrols-metabar"));

/** ILIAS shows "Anmelden" for guests as a login.php link in the metabar. */
function isIliasLogin(root: ElementNode, url: string): boolean {
  if (/\/login\.php$/i.test(parseUrl(url)?.path ?? "")) return true;
  if (byId(root, "shib_login_link") || byId(root, "button_shib_login")) return true;
  if (findFirst(root, (e) => e.name === "form" && attr(e, "name") === "formlogin")) return true;
  const metabar = metabarOf(root);
  return (
    !!metabar &&
    !!findFirst(metabar, (e) => e.name === "a" && /(^|\/)(shib_)?login\.php([?#]|$)/i.test(attr(e, "href")))
  );
}

/** ILIAS status messages (div.alert.alert-*), without the hidden screen-reader heading. */
export function pageMessages(root: ElementNode): PageMessage[] {
  const messages: PageMessage[] = [];
  for (const box of findAll(root, (e) => hasClass(e, "alert"))) {
    const level = LEVELS.find(([className]) => hasClass(box, className))?.[1];
    if (!level) continue;
    const heading = textOf(findFirst(box, (e) => hasClass(e, "ilAccHeadingHidden")));
    let text = textOf(box);
    if (heading && text.startsWith(heading)) text = text.slice(heading.length).trim();
    if (text) messages.push({ level, text });
  }
  return messages;
}

/** The page's own permalink from the footer script `il.Footer.permalink.copyText("…/goto.php/<type>/<ref>")`. */
export function permalinkOf(root: ElementNode): Permalink | null {
  for (const script of findAll(root, (e) => e.name === "script")) {
    const match = /il\.Footer\.permalink\.copyText\("([^"]+)"\)/.exec(rawText(script));
    if (!match) continue;
    const url = (match[1] ?? "").replace(/\\\//g, "/");
    const target = /goto\.php\/([a-z]+)\/(\d+)/.exec(url) ?? /[?&]target=([a-z]+)_(\d+)/.exec(url);
    return { url, type: target?.[1] ?? "", refId: target?.[2] ?? "" };
  }
  return null;
}

/**
 * The IdP's own words for a wrong username or password (Shibboleth's English and German messages, and the usual variants). Any
 * other error on the form (an expired flow, a server fault) is no verdict on the password: it must not lock the student out.
 */
const IDP_REJECTION = new RegExp(
  [
    "password you entered was incorrect",
    "username you entered cannot be identified",
    "invalid (?:username|password|credentials|login)",
    "passwor[dt]\\b.{0,60}\\b(?:falsch|nicht korrekt|nicht richtig|ungültig|incorrect|wrong)",
    "benutzer(?:name|kennung)\\b.{0,60}\\b(?:nicht (?:gefunden|bekannt|identifiziert|erkannt)|falsch|ungültig)",
    "(?:ungültige|falsche) (?:anmelde|zugangs)daten",
    "(?:anmelde|zugangs)daten.{0,30}\\b(?:falsch|ungültig)",
  ].join("|"),
  "i",
);

export function classifyIliasPage(root: ElementNode, url: string): IliasPageKind {
  if (findFirst(root, (e) => attr(e, "id").startsWith("attributeRelease")) || control(root, "_shib_idp_consentOptions"))
    return "consent";
  if (byId(root, "fudiscr-form") || findFirst(root, (e) => e.name === "input" && MFA_FIELDS.has(attr(e, "name"))))
    return "mfa";
  if (control(root, "SAMLResponse")) return "saml-post";
  if (control(root, "j_username")) {
    const errors = findAll(root, (e) => /error/i.test(attr(e, "class")));
    return errors.some((e) => IDP_REJECTION.test(textOf(e))) ? "idp-rejected" : "idp-login";
  }
  if (isIliasLogin(root, url)) return "ilias-login";
  const errors = pageMessages(root).filter((message) => message.level === "error");
  if (errors.some((message) => NO_ACCESS.test(message.text))) return "no-access";
  if (errors.some((message) => NOT_FOUND.test(message.text))) return "not-found";
  if (permalinkOf(root)?.type === "root") return errors.length ? "no-access" : "start-page";
  return metabarOf(root) ? "ilias" : "unknown";
}

/** Shared page checks of the readers: login, access, recognised ILIAS page, the centre column. */
export function readIliasPage(
  root: ElementNode,
  url: string,
  signature: string,
): { kind: "page"; center: ElementNode } | { kind: "failed"; read: ReadFailed } {
  const kind = classifyIliasPage(root, url);
  if (kind === "ilias-login" || kind === "idp-login" || kind === "idp-rejected" || kind === "saml-post") {
    return { kind: "failed", read: readFailed("login", signature) };
  }
  if (kind === "no-access" || kind === "not-found") return { kind: "failed", read: readFailed(kind, signature) };
  if (kind !== "ilias" && kind !== "start-page") return { kind: "failed", read: readFailed("unknown", signature) };
  const center = byId(root, "il_center_col");
  return center ? { kind: "page", center } : { kind: "failed", read: readFailed("unknown", signature) };
}

/** True for a link to a repository object on the ILIAS host of `pageUrl` (used by the empty-state rule). */
export function isObjectLink(href: string, pageUrl: string): boolean {
  const url = href.trim() && !href.startsWith("#") ? resolveUrl(href, pageUrl) : null;
  if (!url || parseUrl(url)?.host !== parseUrl(pageUrl)?.host) return false;
  if (/\/goto\.php\/(?!root\/)[a-z]+\/\d+/.test(url) || /[?&]target=(?!root_)[a-z]+_\d+/.test(url)) return true;
  return queryParam(url, "ref_id") !== null || queryParam(url, "file_id") !== null || /[?&]cmd=sendfile\b/i.test(url);
}

/**
 * Structure without content: which anchors exist and how many list rows, titles, properties, forms and object links the page
 * has. Never text, ids, URLs or values.
 */
export function pageSignature(root: ElementNode, url: string): string {
  const count = (test: (e: ElementNode) => boolean) => findAll(root, test).length;
  const tab = byId(root, "tab_view_content");
  const center = byId(root, "il_center_col");
  const levels =
    pageMessages(root)
      .map((message) => message.level)
      .sort()
      .join("+") || "-";
  const objectLinks = center ? findAll(center, (e) => e.name === "a" && isObjectLink(attr(e, "href"), url)).length : 0;
  return [
    `kind=${classifyIliasPage(root, url)}`,
    `metabar=${metabarOf(root) ? 1 : 0}`,
    `center=${center ? 1 : 0}`,
    `tab=${tab ? (hasClass(tab, "active") ? "active" : "inactive") : "-"}`,
    `permalink=${permalinkOf(root)?.type || "-"}`,
    `alerts=${levels}`,
    `blocks=${count((e) => hasClass(e, "ilContainerBlock"))}`,
    `rows=${count((e) => hasClass(e, "ilContainerListItemOuter"))}`,
    `titles=${count((e) => e.name === "a" && hasClass(e, "il_ContainerItemTitle"))}`,
    `props=${count((e) => hasClass(e, "il_ItemProperty"))}`,
    `std=${count((e) => hasClass(e, "il-std-item"))}`,
    `files=${count((e) => hasClass(e, "ilc_flist_a_FileListItemLink"))}`,
    `forms=${count((e) => e.name === "form")}`,
    `objlinks=${objectLinks}`,
  ].join(";");
}
