/**
 * Container reader for the crawl: the items of a course, folder, session info page, group or content page and the page text above
 * them (`coursePage.ts`), or a failure kind.
 *
 * It fails closed. "ok" needs a recognised logged-in ILIAS page of the requested object (its permalink matches when it has one,
 * the content tab is active when there are tabs) where every repository object linked in the centre column, outside page-editor
 * text, came out as an item or is the page itself, and every list row has a title the reader knows. If ILIAS renames a class,
 * items vanish from the parse but their links and rows stay, so the reader says `unknown` instead of "this folder is empty" or
 * "these two files are all", and the crawl keeps what it knew. An empty list is therefore only "ok" for a centre column without
 * any object link or list row.
 */
import type { IsoDate } from "@studium-autopilot/core";
import { attr, byId, closest, findAll, findFirst, hasClass, textOf } from "../html/query";
import { readFailed, readOk, type Read } from "../html/read";
import type { ElementNode } from "../html/tree";
import { queryParam, resolveUrl } from "../http/url";
import { readItems, untitledRows, type ContainerItem } from "./items";
import { readCoursePage, type PageBlock } from "./coursePage";
import { refIdOf } from "./objectType";
import { passwordFree } from "./passwords";
import { classifyIliasPage, isObjectLink, pageSignature, permalinkOf, readIliasPage, type Permalink } from "./pageKind";

export interface ContainerListing {
  /** The page's own permalink, when it shows one. */
  permalink: Permalink | null;
  items: ContainerItem[];
  /**
   * The page's own description under its title (the page header's `ilHeaderDesc`), password cut out; "" when it shows none. The
   * parent's list shows only ILIAS's shortened list text of it (about 125 characters, cut with "…").
   */
  description: string;
  /** What the teacher wrote with the page editor above the items (the course page), passwords cut out. */
  page: PageBlock[];
}

export interface ContainerReadOptions {
  /** Berlin date for "Heute/Gestern" in properties and session titles. */
  today: IsoDate;
  /** Ref id the caller asked for; a page about another object is `unknown`, the repository root is `not-found`. */
  refId?: string;
}

/** Page-editor content (class tokens "ilc_…"): teachers link anything there, so those links don't have to be items. */
const inPageText = (element: ElementNode) =>
  !hasClass(element, "ilc_flist_a_FileListItemLink") &&
  closest(element, (e) => /(^|\s)ilc_/.test(attr(e, "class"))) !== null;

/** The description in the page header next to the title, never one in page-editor text or in the item list. */
export function headerDescription(root: ElementNode): string {
  const header = findFirst(root, (e) => hasClass(e, "il_HeaderInner"));
  const description = header ? findFirst(header, (e) => e.name === "div" && hasClass(e, "ilHeaderDesc")) : null;
  return passwordFree(textOf(description));
}

/** Object links in the centre column that no item accounts for. */
function unaccountedLinks(center: ElementNode, url: string, items: ContainerItem[], ownRefs: Set<string>): number {
  const known = new Set(items.flatMap((item) => [item.id, item.refId ?? ""]));
  let count = 0;
  for (const link of findAll(center, (e) => e.name === "a" && isObjectLink(attr(e, "href"), url))) {
    if (inPageText(link)) continue;
    const target = resolveUrl(attr(link, "href"), url) ?? "";
    const fileId = queryParam(target, "file_id");
    const key = fileId ? `f${/(\d+)$/.exec(fileId)?.[1] ?? fileId}` : refIdOf(target);
    if (key === null || ownRefs.has(key) || known.has(key)) continue;
    count++;
  }
  return count;
}

export function readContainer(root: ElementNode, url: string, options: ContainerReadOptions): Read<ContainerListing> {
  const signature = pageSignature(root, url);
  const page = readIliasPage(root, url, signature);
  if (page.kind === "failed") return page.read;
  const permalink = permalinkOf(root);
  if (classifyIliasPage(root, url) === "start-page" && options.refId !== "1") return readFailed("not-found", signature);
  if (permalink?.refId && options.refId && permalink.refId !== options.refId)
    return readFailed("unknown", `${signature};mismatch=permalink`);
  const tab = byId(root, "tab_view_content");
  if (tab && !hasClass(tab, "active")) return readFailed("unknown", `${signature};mismatch=tab`);

  const items = readItems(page.center, url, options.today);
  const ownRefs = new Set([permalink?.refId ?? "", options.refId ?? ""].filter(Boolean));
  const missing = unaccountedLinks(page.center, url, items, ownRefs) + untitledRows(page.center);
  if (missing > 0) return readFailed("unknown", `${signature};unparsed=${missing}`);
  // Measured on Ovidius: every listed file shows its type as the first property. None at all means the property markup changed;
  // files with properties but no type ILIAS knows (a "Makefile") are just that.
  const listedFiles = items.filter((item) => item.kind === "file" && item.refId !== null);
  if (listedFiles.length > 0 && listedFiles.every((item) => item.extension === null && item.properties.length === 0)) {
    return readFailed("unknown", `${signature};unparsed=properties`);
  }
  return readOk(
    { permalink, items, description: headerDescription(root), page: readCoursePage(page.center, url) },
    signature,
  );
}
