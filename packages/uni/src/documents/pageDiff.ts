/**
 * Which pages of a new version changed. A page is unchanged when its normalised text occurs in the acknowledged version, at any
 * position, so an inserted slide marks only itself. Normalising drops what changes on every page without changing its content:
 * dates, "12 / 40", "Seite 3 von 20" and "Folie 7" in the page's header and footer (its first and last `EDGE_LINES` lines), the
 * page's own number at its start or end, hyphenated line breaks and case. A date in the body is content: a slide whose only
 * change is the exam's new date has changed.
 * Only a hash per page is stored (`PageKeysRow`), never the text.
 *
 * Image-only pages have no text: they all look alike, so a changed picture goes unnoticed. That needs a render hash from the
 * native module, which v1 doesn't have.
 */
import { fnv1a32 } from "@studium-autopilot/core";
import type { PageRange } from "./types";

const MONTHS_DE = "jan|feb|mär|mae|mrz|apr|mai|jun|jul|aug|sep|okt|nov|dez";
const MONTHS_EN = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
const NOISE: readonly RegExp[] = [
  /\b\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}\b/g,
  /\b\d{4}-\d{2}-\d{2}\b/g,
  new RegExp(`\\b\\d{1,2}\\.?\\s+(?:${MONTHS_DE}|${MONTHS_EN})[a-zä]*\\.?\\s+\\d{4}\\b`, "g"),
  new RegExp(`\\b(?:${MONTHS_EN})[a-z]*\\.?\\s+\\d{1,2},?\\s+\\d{4}\\b`, "g"),
  /\b\d{1,4}\s*(?:\/|von|of|aus)\s*\d{1,4}\b/g,
  /\b(?:folie|seite|slide|page|s\.)\s*\d{1,4}\b/g,
];

/** Lines at each end of a page that count as its header or footer. */
const EDGE_LINES = 2;

export function normalizePageText(text: string, pageNumber: number): string {
  // Join "Verfah-\nren" before folding case: a capital after the break ("Ost-\nWest") marks a real hyphen.
  const joined = text
    .replace(/­/g, "")
    .replace(/(\p{Ll})-[ \t]*\r?\n\s*(\p{Ll})/gu, "$1$2")
    .toLowerCase();
  const lines = joined.split(/\r?\n/).filter((line) => line.trim() !== "");
  const value = lines
    .map((line, index) => {
      if (index >= EDGE_LINES && index < lines.length - EDGE_LINES) return line;
      let edge = line;
      for (const pattern of NOISE) edge = edge.replace(pattern, " ");
      return edge;
    })
    .join("\n");
  const tokens = value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const own = String(pageNumber);
  if (tokens[0] === own) tokens.shift();
  if (tokens[tokens.length - 1] === own) tokens.pop();
  return tokens.join(" ");
}

/** One hash per page, in page order. */
export function pageKeys(texts: readonly string[]): number[] {
  return texts.map((text, index) => fnv1a32(normalizePageText(text, index + 1)));
}

/**
 * Pages of `after` (1-based) whose text `before` doesn't have, matched as a multiset; `removed` counts unmatched old pages beyond
 * those, which are taken as the changed pages' former selves.
 */
export function changedPages(
  before: readonly number[],
  after: readonly number[],
): { changed: number[]; removed: number } {
  const remaining = new Map<number, number>();
  for (const key of before) remaining.set(key, (remaining.get(key) ?? 0) + 1);
  const changed: number[] = [];
  after.forEach((key, index) => {
    const left = remaining.get(key) ?? 0;
    if (left > 0) remaining.set(key, left - 1);
    else changed.push(index + 1);
  });
  let unmatched = 0;
  for (const left of remaining.values()) unmatched += left;
  return { changed, removed: Math.max(0, unmatched - changed.length) };
}

/** [5, 6, 7, 9] → 5–7, 9. */
export function changedPageRanges(pages: readonly number[]): PageRange[] {
  const ranges: PageRange[] = [];
  for (const page of [...new Set(pages)].sort((a, b) => a - b)) {
    const last = ranges[ranges.length - 1];
    if (last && page === last.to + 1) last.to = page;
    else ranges.push({ from: page, to: page });
  }
  return ranges;
}
