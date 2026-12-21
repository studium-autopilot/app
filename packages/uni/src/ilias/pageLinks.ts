/**
 * Links in what teachers write with the page editor: where each one leads and where its text stands in its line, so the app can
 * make that text tappable. Teachers link lecture recordings, the textbook, evaluations and the VPN from the week plan (S100's
 * course page had 17 TIMMS links in one table, 11/2026), so the target is kept with the text.
 *
 * A target is resolved against the page's address and kept as http or https, or as the address of a `mailto:` link (only the
 * address: a subject or text the link presets is the teacher's to write, not the page's to send). A link that may carry a
 * password (a Zoom link's `pwd=`, user and password before the host) keeps its text and loses its target, as the text around a
 * password does. Any other scheme (`javascript:`, `webcal:`, `tel:`) is kept as `other` with its scheme only: its text still
 * shows, and the canary reports schemes the app doesn't expect. Nothing here fetches a target or sends a mail.
 */
import { mayContainPassword } from "@studium-autopilot/core";
import { originOf, parseUrl, resolveUrl } from "../http/url";
import type { PageBlock } from "./coursePage";
import { refIdOf } from "./objectType";

export type LinkTarget =
  /** An http or https address on another host. */
  | { kind: "web"; url: string }
  /** A page of the same ILIAS, with the object's ref id when the address names one, so the app can show its own screen. */
  | { kind: "ilias"; url: string; refId: string | null }
  /** A `mailto:` link's addresses ("tutorium@example.org", several joined by ", "), without subject, text or copies. */
  | { kind: "mail"; address: string }
  /** Not an address the app opens: its text stays, the scheme is all that is kept ("" when the address doesn't resolve). */
  | { kind: "other"; scheme: string };

export interface PageLink {
  /** The line of its paragraph, list item or table cell (an index into its `PageLines`). */
  line: number;
  /** Where the link's text starts and ends in that line, in UTF-16 code units. */
  start: number;
  end: number;
  target: LinkTarget;
}

/** A piece of a line: plain text, or a link's text with a target the app opens. */
export interface LineRun {
  text: string;
  target: Extract<LinkTarget, { kind: "web" | "ilias" | "mail" }> | null;
}

const SCHEME = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;
/** One address as a mail program takes it: no spaces, brackets, quotes or separators, one "@" between two filled parts. */
const MAIL_ADDRESS = /^[^\s@,;:<>()[\]"\\]+@[^\s@,;:<>()[\]"\\]+\.[^\s@,;:<>()[\]"\\]+$/;

/** The addresses of a `mailto:` link (RFC 6068: before the "?", comma-separated, percent-encoded); null when one isn't one. */
function mailTarget(reference: string): LinkTarget | null {
  let to: string;
  try {
    to = decodeURIComponent(reference.slice("mailto:".length).split("?")[0] ?? "");
  } catch {
    return null;
  }
  const addresses = to
    .split(",")
    .map((one) => one.trim())
    .filter(Boolean);
  return addresses.length && addresses.every((one) => MAIL_ADDRESS.test(one))
    ? { kind: "mail", address: addresses.join(", ") }
    : null;
}

/**
 * Where an `href` leads, resolved against the page; null for no link at all: an in-page anchor, an empty `href`, or an
 * address that may carry a password.
 */
export function linkTarget(href: string, pageUrl: string): LinkTarget | null {
  // Browsers drop tabs and line breaks inside an address, and the spaces at its ends.
  const reference = href.replace(/[\t\n\r]/g, "").trim();
  if (!reference || reference.startsWith("#")) return null;
  const scheme = SCHEME.exec(reference)?.[1]?.toLowerCase() ?? null;
  if (scheme === "mailto") return mailTarget(reference) ?? { kind: "other", scheme };
  if (scheme !== null && scheme !== "http" && scheme !== "https") return { kind: "other", scheme };
  const absolute = resolveUrl(reference, pageUrl);
  const parsed = absolute === null ? null : parseUrl(absolute);
  if (absolute === null || !parsed || (parsed.scheme !== "http" && parsed.scheme !== "https") || !parsed.host) {
    return { kind: "other", scheme: scheme ?? "" };
  }
  if (parsed.authority.includes("@") || mayContainPassword(absolute)) return null;
  const url = absolute.replace(/ /g, "%20");
  return originOf(url) === originOf(pageUrl) ? { kind: "ilias", url, refId: refIdOf(url) } : { kind: "web", url };
}

/**
 * Line `index` of a unit cut at its links, in order. Only targets the app opens become link runs; a link of another scheme, or
 * one whose place doesn't fit the line, reads as plain text.
 */
export function lineRuns(line: string, index: number, links: readonly PageLink[] | undefined): LineRun[] {
  const runs: LineRun[] = [];
  let at = 0;
  for (const link of links ?? []) {
    const { target } = link;
    if (
      link.line !== index ||
      target.kind === "other" ||
      link.start < at ||
      link.end <= link.start ||
      link.end > line.length
    )
      continue;
    if (link.start > at) runs.push({ text: line.slice(at, link.start), target: null });
    runs.push({ text: line.slice(link.start, link.end), target });
    at = link.end;
  }
  if (at < line.length || runs.length === 0) runs.push({ text: line.slice(at), target: null });
  return runs;
}

/** Every link of a page in reading order, boxes included. */
export function pageLinks(blocks: readonly PageBlock[]): PageLink[] {
  return blocks.flatMap((block): PageLink[] => {
    switch (block.kind) {
      case "heading":
      case "paragraph":
        return [...(block.links ?? [])];
      case "list":
        return (block.links ?? []).flat();
      case "table":
        return (block.links ?? []).flat(2);
      case "box":
        return pageLinks(block.blocks);
    }
  });
}
