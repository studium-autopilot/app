/**
 * Items of a container page (course, folder, session info page, group, content page), in page order. Item anchors after PFERD
 * (github.com/Garmelon/PFERD, MIT): titles `.il_ContainerItemTitle` inside `.ilContainerListItemOuter`, properties
 * `.il_ItemProperty`, content-page file lists `a.ilc_flist_a_FileListItemLink`, page videos in `figure.ilc_media_cont_*`. Titles,
 * descriptions and block titles come without a course join password (`passwordFree`).
 *
 * The title is usually a link. ILIAS lists some objects without one (closed groups: `div > h3.il_ContainerItemTitle`, 22 of
 * them on 09.11.2026); they are items too, with `url: null`, so nothing a student sees in ILIAS goes missing.
 */
import type { IsoDate } from "@studium-autopilot/core";
import { attr, closest, findAll, findFirst, hasClass, previousElementSibling, textOf } from "../html/query";
import type { ElementNode } from "../html/tree";
import { originOf, queryParam, resolveUrl } from "../http/url";
import { iliasTypeOf, itemKindOf, refIdOf, type ItemKind } from "./objectType";
import { passwordFree } from "./passwords";
import { parseIliasDate, parseIliasSize, parseSessionTitle, type IliasDateTime, type SessionTitle } from "./values";

export interface ContainerItem {
  /**
   * Stable key: the ref id; "f<file id>" for files listed inside a content page; "mob:<file name>" for page videos (with their
   * media object's folder where two share a name: `pageVideos`);
   * "mep:<pool ref>:<item id>" for a media pool's folders and objects (`mediaPool.ts`).
   */
  id: string;
  refId: string | null;
  /** ILIAS short type ("file", "fold", "grp", "sess", "copa", "webr", "xvid", "mob", …), "" if unknown. */
  type: string;
  kind: ItemKind;
  title: string;
  /**
   * Absolute link from the listing, null when ILIAS lists the object without one. For page videos it carries a short-lived
   * token: read it right before downloading.
   */
  url: string | null;
  description: string;
  /** Properties as shown, including alerts such as "Neu". */
  properties: string[];
  /** Files: the first property ("pdf"), lower case. */
  extension: string | null;
  /** Files: bytes. */
  size: number | null;
  /** Files: last change, Berlin wall time. */
  modified: IliasDateTime | null;
  /** Files: the "Version: N" property ILIAS shows once a file was replaced, else null. */
  version: number | null;
  /** Title of the object-group block or accordion the item sits in, "" if none; several levels joined with "/". */
  blockTitle: string;
  /** Ref id of the session this item is shown expanded under (course pages), else null. */
  parentSessionRefId: string | null;
  session: SessionTitle | null;
  /** Groups: true if the item menu offers "leave", false if it offers "join" or the group has no link, null if neither. */
  member: boolean | null;
}

const TITLE = "il_ContainerItemTitle";
const isOuter = (element: ElementNode) => hasClass(element, "ilContainerListItemOuter");
/** The innermost element with the title class: the link, or the heading of an object listed without one. */
const isTitle = (element: ElementNode) =>
  hasClass(element, TITLE) && findFirst(element, (e) => hasClass(e, TITLE)) === null;

/** Parts below `box` that belong to this item, not to an item expanded inside it. */
function ownParts(
  outer: ElementNode | null,
  box: ElementNode | null,
  test: (e: ElementNode) => boolean,
): ElementNode[] {
  if (!box) return [];
  return findAll(box, test).filter((element) => !outer || closest(element, isOuter) === outer);
}

function absolute(href: string, base: string): string | null {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("#") || /^(javascript|mailto|data):/i.test(trimmed)) return null;
  return resolveUrl(trimmed, base);
}

function headOf(outer: ElementNode | null, link: ElementNode, url: string): { type: string; refId: string | null } {
  const iconBox = ownParts(outer, outer, (e) => hasClass(e, "ilContainerListItemIcon"))[0] ?? null;
  const icon =
    (iconBox && findFirst(iconBox, (e) => e.name === "img")) ??
    ownParts(outer, outer, (e) => e.name === "img" && (hasClass(e, "ilListItemIcon") || hasClass(e, "icon")))[0] ??
    null;
  // <li id="item_row_<block>-<ref>">: block is the type for type-sorted blocks ("sess", "cat"), "_other" or an object group id.
  const row = closest(outer ?? link, (e) => e.name === "li" && attr(e, "id").startsWith("item_row_"));
  const rowMatch = row ? /^item_row_([A-Za-z0-9_]+)-(\d+)$/.exec(attr(row, "id")) : null;
  const rowType = rowMatch && /^[a-z]+$/.test(rowMatch[1] ?? "") ? (rowMatch[1] ?? "") : "";
  const type = rowType || iliasTypeOf(url, attr(icon, "src"), attr(icon, "alt"));
  const listId = /lg_div_(\d+)_pref_/.exec(attr(outer, "data-list-item-id") || attr(outer, "id"));
  return { type, refId: refIdOf(url) ?? rowMatch?.[2] ?? listId?.[1] ?? null };
}

/** Object-group blocks and accordions above an element, outermost first (PFERD `_find_upwards_folder_hierarchy`). */
function blockTitleOf(element: ElementNode): string {
  const titles: string[] = [];
  for (let node = element.parent; node && node.name !== "#document"; node = node.parent) {
    if (hasClass(node, "ilContainerItemsContainer")) {
      const store = attr(node.parent, "data-store-url").toLowerCase();
      const ownBlock = store.includes("ilcontainerblockpropertiesstoragegui") && store.includes("cont_block_id=");
      const header = previousElementSibling(node);
      if ((ownBlock || hasClass(node, "ilNoDisplay")) && header && hasClass(header, "ilContainerBlockHeader")) {
        const text = textOf(
          findFirst(header, (e) => e.name === "h3") ?? findFirst(header, (e) => e.name === "h2") ?? header,
        );
        if (text) titles.unshift(text);
      }
    }
    if (hasClass(node, "il_VAccordionContentDef") && node.parent) {
      const head = findFirst(
        node.parent,
        (e) => hasClass(e, "ilc_va_ihead_VAccordIHead") || hasClass(e, "ilc_va_ihead_AccordIHead"),
      );
      const text = textOf(head);
      if (text) titles.unshift(text);
    }
  }
  return passwordFree(titles.join("/"));
}

/** Group membership from the item menu: cmd=leave → member, cmd=join → not. */
function membershipOf(parts: ElementNode[], refId: string | null): boolean | null {
  if (!refId) return null;
  let member: boolean | null = null;
  for (const part of parts) {
    const target = `${attr(part, "data-action")} ${attr(part, "href")}`.replace(/&amp;/g, "&");
    const match = /[?&]cmd=(leave|join)&(?:[^"\s]*&)?ref_id=(\d+)/.exec(target);
    if (!match || match[2] !== refId) continue;
    if (match[1] === "leave") return true;
    member = false;
  }
  return member;
}

/** "Version: 2" (measured on Ovidius, 10/2026); ILIAS shows it only after a file was replaced. */
function versionOf(properties: readonly string[]): number | null {
  for (const property of properties) {
    const match = /^Version:\s*(\d{1,6})$/.exec(property);
    if (match) return Number(match[1]);
  }
  return null;
}

/** The title's link: the title itself, or a link inside a title element that isn't one. */
function linkOf(title: ElementNode, pageUrl: string): string | null {
  const link = title.name === "a" ? title : findFirst(title, (e) => e.name === "a");
  return link ? absolute(attr(link, "href"), pageUrl) : null;
}

function listedItem(titleElement: ElementNode, pageUrl: string, today: IsoDate): ContainerItem {
  const url = linkOf(titleElement, pageUrl);
  const outer = closest(titleElement, isOuter);
  const block = closest(titleElement, (e) => hasClass(e, "il_ContainerListItem")) ?? outer;
  const { type, refId } = headOf(outer, titleElement, url ?? "");
  const own = (test: (e: ElementNode) => boolean) => ownParts(outer, block, test);
  const propertyBox = own((e) => hasClass(e, "il_ItemProperties"))[0] ?? null;
  const shown = propertyBox
    ? findAll(propertyBox, (e) => hasClass(e, "il_ItemProperty"))
        .map(textOf)
        .filter(Boolean)
    : [];
  const alerts = own((e) => hasClass(e, "il_ItemAlertProperty"))
    .map(textOf)
    .filter(Boolean);
  const title = passwordFree(textOf(titleElement));
  const isFile = type === "file";
  const first = shown[0] ?? "";
  let parentSessionRefId: string | null = null;
  const parentOuter = outer ? closest(outer, isOuter) : null;
  const parentTitle = parentOuter ? (ownParts(parentOuter, parentOuter, isTitle)[0] ?? null) : null;
  if (parentOuter && parentTitle) {
    const parent = headOf(parentOuter, parentTitle, linkOf(parentTitle, pageUrl) ?? "");
    if (parent.type === "sess") parentSessionRefId = parent.refId ?? "?";
  }
  return {
    id: refId ?? url ?? `title:${title}`,
    refId,
    type,
    kind: itemKindOf(type),
    title,
    url,
    description: passwordFree(textOf(own((e) => hasClass(e, "il_Description"))[0] ?? null)),
    properties: [...shown, ...alerts],
    extension: isFile && /^[A-Za-z0-9]{1,10}$/.test(first) ? first.toLowerCase() : null,
    // Only files: on groups the first date is a registration deadline, not a change.
    size: isFile ? (shown.map(parseIliasSize).find((size) => size !== null) ?? null) : null,
    modified: isFile ? (shown.map((p) => parseIliasDate(p, today)).find((date) => date !== null) ?? null) : null,
    version: isFile ? versionOf(shown) : null,
    blockTitle: blockTitleOf(titleElement),
    parentSessionRefId,
    session: type === "sess" ? parseSessionTitle(title, today) : null,
    // ILIAS links every group its members can open; one without a link is closed to this student.
    member: type === "grp" ? (url === null ? false : membershipOf(block ? own(() => true) : [], refId)) : null,
  };
}

/** List rows without a title this reader knows: ILIAS changed its item markup, so the listing can't be trusted. */
export function untitledRows(scope: ElementNode): number {
  return findAll(scope, isOuter).filter(
    (outer) => findFirst(outer, (e) => isTitle(e) && closest(e, isOuter) === outer) === null,
  ).length;
}

const bare = (
  fields: Pick<ContainerItem, "id" | "type" | "kind" | "title" | "url" | "extension" | "size" | "blockTitle">,
): ContainerItem => ({
  refId: null,
  description: "",
  properties: [],
  modified: null,
  version: null,
  parentSessionRefId: null,
  session: null,
  member: null,
  ...fields,
  title: passwordFree(fields.title),
});

interface PageVideo {
  figure: ElementNode;
  url: string;
  name: string;
  id: string;
}

/**
 * The page's videos with their ids: "mob:<file name>" for the first with a name. ILIAS names many "video.mp4": a later video of
 * the same name at another address is another video, "mob:<media object>/<file name>" with the `mm_<id>` folder of its address,
 * or its place among the page's videos of that name where the address has none (`deliver.php` addresses carry only a
 * short-lived token), so it isn't taken for the first and dropped. The first keeps the id it always had.
 */
function pageVideos(scope: ElementNode, pageUrl: string): PageVideo[] {
  const found: Omit<PageVideo, "id">[] = [];
  for (const figure of findAll(
    scope,
    (e) =>
      e.name === "figure" &&
      (hasClass(e, "ilc_media_cont_MediaContainer") || hasClass(e, "ilc_media_cont_MediaContainerHighlighted")),
  )) {
    const video = findFirst(figure, (e) => e.name === "video");
    if (!video) continue;
    const source =
      findFirst(video, (e) => e.name === "source" && attr(e, "type") === "video/mp4") ??
      findFirst(video, (e) => e.name === "source");
    const url = absolute(attr(source, "src") || attr(video, "src"), pageUrl);
    if (!url) continue;
    const fileName = /\/([^/?#]+)(?:[?#]|$)/.exec(url)?.[1] ?? "";
    let name = fileName;
    try {
      name = decodeURIComponent(fileName);
    } catch {
      // keep the encoded name
    }
    found.push({ figure, url, name });
  }
  const urls = new Map<string, string[]>();
  return found.map((video) => {
    const seen = urls.get(video.name) ?? [];
    urls.set(video.name, seen.includes(video.url) ? seen : [...seen, video.url]);
    const place = seen.includes(video.url) ? seen.indexOf(video.url) : seen.length;
    if (place === 0) return { ...video, id: `mob:${video.name}` };
    const folder = /\/(mm_\d+)\//.exec(video.url)?.[1] ?? String(place + 1);
    return { ...video, id: `mob:${folder}/${video.name}` };
  });
}

/** Items in `scope`, also those ILIAS lists without a link. */
export function readItems(scope: ElementNode, pageUrl: string, today: IsoDate): ContainerItem[] {
  const items: ContainerItem[] = [];
  const seen = new Set<string>();
  for (const title of findAll(scope, isTitle)) {
    const item = listedItem(title, pageUrl, today);
    const key = `${item.id}|${item.parentSessionRefId ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  for (const link of findAll(scope, (e) => e.name === "a" && hasClass(e, "ilc_flist_a_FileListItemLink"))) {
    const url = absolute(attr(link, "href"), pageUrl);
    const fileId = url ? queryParam(url, "file_id") : null;
    if (!url || !fileId) continue;
    const id = `f${/(\d+)$/.exec(fileId)?.[1] ?? fileId}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const label = textOf(link);
    const size = /\(([\d.,]+\s*[KMG]?B)\)/.exec(label)?.[1];
    const title = label.replace(/\([\d.,]+\s*[KMG]?B\)/, "").trim();
    const extension = /\.([A-Za-z0-9]{1,10})$/.exec(title)?.[1]?.toLowerCase() ?? null;
    items.push(
      bare({
        id,
        type: "file",
        kind: "file",
        title,
        url,
        extension,
        size: size ? parseIliasSize(size) : null,
        blockTitle: blockTitleOf(link),
      }),
    );
  }
  const origin = originOf(pageUrl);
  const videos = pageVideos(scope, pageUrl);
  for (const { figure, url, name, id } of videos) {
    // A video on another host is never downloaded (the host allowlist stays); it is an item that opens its https address.
    const elsewhere = originOf(url) !== origin;
    if (seen.has(id)) continue;
    seen.add(id);
    const title = textOf(findFirst(figure, (e) => e.name === "figcaption")) || name.replace(/\.[A-Za-z0-9]{1,6}$/, "");
    const extension = /\.([A-Za-z0-9]{1,6})$/.exec(name)?.[1]?.toLowerCase() ?? "mp4";
    const blockTitle = blockTitleOf(figure);
    items.push(
      elsewhere
        ? bare({
            id,
            type: "mob",
            kind: "link",
            title,
            url: url.startsWith("https://") ? url : null,
            extension: null,
            size: null,
            blockTitle,
          })
        : bare({ id, type: "mob", kind: "video", title, url, extension, size: null, blockTitle }),
    );
  }
  return items;
}
