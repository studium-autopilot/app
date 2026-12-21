/**
 * The Alma timetable feed link. The page "Stundenplan" already contains the hidden dialog "Daten für iCalendar (ics)
 * exportieren": the link is the text of the read-only textarea `…:ical:cal_add` and its `data-page-permalink`. Next to it is
 * "Sicherheitsmaßnahmen erneuern", which replaces the link's key; nothing on that page is ever submitted.
 */
import { ALMA_HOST, ALMA_PATHS } from "../config";
import { attr, findAll, textOf } from "../html/query";
import { readFailed, readOk, type Read } from "../html/read";
import type { ElementNode } from "../html/tree";
import { isAllowedUrl, parseUrl, queryParam } from "../http/url";
import { almaPageKind, almaSignature } from "./pages";

/** https on Alma (port empty or 443), the export path, user and hash present. */
export function isAlmaTimetableFeedUrl(url: string): boolean {
  const parsed = parseUrl(url);
  return (
    parsed !== null &&
    isAllowedUrl(url, [ALMA_HOST]) &&
    parsed.path === ALMA_PATHS.timetableFeed &&
    !!queryParam(url, "user") &&
    !!queryParam(url, "hash")
  );
}

/** Exactly one distinct valid link, else `unknown` (two different links: better none than the wrong one). */
export function readTimetableFeedLink(root: ElementNode): Read<string> {
  const signature = almaSignature(root);
  const kind = almaPageKind(root);
  if (kind === "login") return readFailed("login", signature);
  if (kind !== "logged-in") return readFailed("unknown", signature);
  const found = new Set<string>();
  for (const element of findAll(root, (e) => e.name === "textarea" || !!attr(e, "data-page-permalink"))) {
    for (const candidate of [
      element.name === "textarea" ? textOf(element) : "",
      attr(element, "data-page-permalink").trim(),
    ]) {
      if (isAlmaTimetableFeedUrl(candidate)) found.add(candidate);
    }
  }
  const [link] = found;
  return found.size === 1 && link ? readOk(link, signature) : readFailed("unknown", `${signature};links=${found.size}`);
}
