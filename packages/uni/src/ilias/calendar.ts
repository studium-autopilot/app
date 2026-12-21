/**
 * The ILIAS calendar subscription links, read through the logged-in session once, then fetched anonymously by the ICS layer.
 *
 * The calendar page loads the "Kalender abonnieren" modal on demand; its address sits in the page script as `ajaxRenderUrl`
 * with `cmdClass=ilcalendarsubscriptiongui&cmd=getModalForSubscription`. The modal holds two links with the same token:
 * `limited=0` (everything) and `limited=1` (without events older than 30 days). ILIAS creates the token the first time the
 * modal opens and keeps it afterwards.
 */
import { ILIAS_HOST, ILIAS_PATHS } from "../config";
import { attr, findAll, rawText } from "../html/query";
import { readFailed, readOk, type Read } from "../html/read";
import type { ElementNode } from "../html/tree";
import { isAllowedUrl, originOf, parseUrl, queryParam, resolveUrl } from "../http/url";
import { classifyIliasPage, pageSignature } from "./pageKind";

/** Address of the subscription modal from the calendar page's scripts. */
export function readSubscriptionModalUrl(root: ElementNode, url: string): Read<string> {
  const signature = pageSignature(root, url);
  const kind = classifyIliasPage(root, url);
  if (kind !== "ilias")
    return readFailed(kind === "ilias-login" ? "login" : kind === "no-access" ? "no-access" : "unknown", signature);
  const scripts = findAll(root, (e) => e.name === "script")
    .map(rawText)
    .join("\n");
  const pattern = /"ajaxRenderUrl"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  for (let match = pattern.exec(scripts); match; match = pattern.exec(scripts)) {
    let value = match[1] ?? "";
    try {
      value = JSON.parse(`"${value}"`) as string;
    } catch {
      value = value.replace(/\\\//g, "/");
    }
    value = value.replace(/&amp;/g, "&");
    if (
      !/[?&]cmdClass=ilcalendarsubscriptiongui(&|$)/i.test(value) ||
      !/[?&]cmd=getModalForSubscription(&|$)/i.test(value)
    )
      continue;
    const modal = resolveUrl(value, url);
    if (modal && originOf(modal) === originOf(url)) return readOk(modal, signature);
  }
  return readFailed("unknown", `${signature};missing=subscription`);
}

/** A subscription link as ILIAS issues it: https on the ILIAS host, /calendar.php with client_id and token. */
export function isIliasCalendarFeedUrl(url: string): boolean {
  return (
    isAllowedUrl(url, [ILIAS_HOST]) &&
    parseUrl(url)?.path === ILIAS_PATHS.calendarFeed &&
    !!queryParam(url, "client_id") &&
    !!queryParam(url, "token")
  );
}

/**
 * The link to store, from the subscription modal (label link and read-only field): `limited=1` when offered, because it leaves
 * out events older than 30 days and so keeps the feed small (ILIAS is said to cut feeds off at 1 MB).
 */
export function readCalendarFeedLink(root: ElementNode, url: string): Read<string> {
  const signature = pageSignature(root, url);
  if (classifyIliasPage(root, url) === "ilias-login") return readFailed("login", signature);
  const links = new Set<string>();
  for (const element of findAll(
    root,
    (e) => (e.name === "input" && !!attr(e, "value")) || (e.name === "a" && !!attr(e, "href")),
  )) {
    const candidate = (element.name === "input" ? attr(element, "value") : attr(element, "href")).trim();
    if (isIliasCalendarFeedUrl(candidate)) links.add(candidate);
  }
  const chosen = [...links].find((link) => queryParam(link, "limited") === "1") ?? [...links][0];
  return chosen ? readOk(chosen, signature) : readFailed("unknown", `${signature};missing=feed-links`);
}
