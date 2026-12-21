/**
 * Media pools (`mep`): the folder view of a pool's root and of each pool folder, measured on Ovidius (ILIAS 10, 12.11.2026,
 * `fixtures/ilias-pages/media-pool*.html`). The centre column holds one table `#mepfold<obj id>` with a `tr.ilMepListRow` per
 * entry: a pool folder links its page (`cmd=listMedia&mepitem_id=<id>`), a media object or content snippet opens a preview
 * (`il.MediaPool.preview('<id>')`). Nothing here downloads anything: an object is an item that opens its preview page in ILIAS
 * (`cmd=showPreview`), whose `deliver.php` link carries a token and is never requested or stored.
 *
 * It fails closed. "ok" needs the pool's own permalink, the requested folder (the breadcrumb's last entry; the root has none),
 * exactly one pool table whose every row came out as an item, and the footer "(1 - 40 von 203)" agreeing with the rows read.
 * When the footer says more rows exist, the page must offer the table's link to them (`…_table_nav=…:<offset>`); the rows-per-
 * page links (`…_trows=`) change the account's preference and are never followed. A table without rows is "ok" and empty only
 * when its body holds nothing but a message row.
 */
import { attr, byId, closest, findAll, findFirst, hasClass, textOf } from "../html/query";
import { readFailed, readOk, type Read } from "../html/read";
import type { ElementNode, HtmlNode } from "../html/tree";
import { originOf, queryParam, resolveUrl } from "../http/url";
import type { ContainerItem } from "./items";
import { pageSignature, permalinkOf, readIliasPage, type Permalink } from "./pageKind";
import { passwordFree } from "./passwords";

/** Key of a pool folder or object, unique across pools and never a ref id: `mep:<pool ref>:<item id>`. */
export function poolNodeId(poolRef: string, itemId: string): string {
  return `mep:${poolRef}:${itemId}`;
}

/** The pool ref and item id of a `poolNodeId`, else null. */
export function poolNodeOf(id: string): { poolRef: string; itemId: string } | null {
  const match = /^mep:(\d+):(\d+)$/.exec(id);
  return match ? { poolRef: match[1] ?? "", itemId: match[2] ?? "" } : null;
}

/** A pool folder's page (`listMedia`) or an object's preview (`showPreview`); both measured working without `cmdNode`. */
export function poolUrl(origin: string, cmd: "listMedia" | "showPreview", poolRef: string, itemId: string): string {
  if (!/^\d+$/.test(poolRef) || !/^\d+$/.test(itemId)) throw new Error("poolUrl: ids must be numeric");
  return `${origin}/ilias.php?baseClass=ilmediapoolpresentationgui&cmdClass=ilObjMediaPoolGUI&cmd=${cmd}&ref_id=${poolRef}&mepitem_id=${itemId}`;
}

export interface PoolRows {
  from: number;
  to: number;
  total: number;
}

export interface PoolPage {
  permalink: Permalink;
  /** Pool folders (`mepfold`, kind `folder`) and objects (`mob`, `pg`, any other icon's type; kind `link`), in table order. */
  items: ContainerItem[];
  /** The footer "(1 - 40 von 203)"; null for an empty table. */
  rows: PoolRows | null;
  /** The table's link to the next rows, when the footer says there are more. */
  next: string | null;
}

export interface PoolReadOptions {
  /** The pool's ref id. */
  refId: string;
  /** The pool folder asked for; null for the pool's root. */
  folderId: string | null;
}

const isPoolTable = (e: ElementNode) => e.name === "table" && /^mepfold\d+$/.test(attr(e, "id"));
const isPoolRow = (e: ElementNode) => e.name === "tr" && hasClass(e, "ilMepListRow");
const PREVIEW = /^\s*il\.MediaPool\.preview\('(\d+)'\)/;
const FOOTER = /^\((\d+)\s*-\s*(\d+)\s+(?:von|of)\s+(\d+)\)$/;
/** ILIAS shows every pool file as "(0 Bytes)", so the size says nothing; name and format are real (12.11.2026). */
const SIZE = /\s*\(\s*[\d.,]+\s*[KMGT]?i?B(?:ytes?)?\s*\)/g;
const LOCAL_FILE =
  /Lokale Datei:\s*(.+?)\s*\(\s*[\d.,]+\s*[KMGT]?i?B(?:ytes?)?\s*\)\s*,\s*Format:\s*([\w.+-]+\/[\w.+-]+)/;
const INFO_SCAN_MAX = 500;

const digits = (value: string | null) => (value !== null && /^\d+$/.test(value) ? value : null);

/** The folder a link opens (`cmd=listMedia&mepitem_id=<id>`), with the pool ref it names. */
function folderLink(link: ElementNode, pageUrl: string): { id: string; ref: string | null } | null {
  const href = attr(link, "href").trim();
  const url = href && !href.startsWith("#") ? resolveUrl(href, pageUrl) : null;
  if (!url || (queryParam(url, "cmd") ?? "").toLowerCase() !== "listmedia") return null;
  const id = digits(queryParam(url, "mepitem_id"));
  return id ? { id, ref: queryParam(url, "ref_id") } : null;
}

/** Item ids of the breadcrumb, pool first; null when an entry isn't a folder of this pool. */
function breadcrumbIds(center: ElementNode, pageUrl: string, refId: string): string[] | null {
  const trail = findFirst(center, (e) => e.name === "ol" && hasClass(e, "breadcrumb"));
  if (!trail) return [];
  const ids: string[] = [];
  for (const link of findAll(trail, (e) => e.name === "a")) {
    const folder = folderLink(link, pageUrl);
    if (!folder || folder.ref !== refId) return null;
    ids.push(folder.id);
  }
  return ids;
}

/** Text of `cell` outside `skip`, in document order (no recursion: hostile pages can be deep). */
function textBesides(cell: ElementNode, skip: readonly (ElementNode | null)[]): string {
  const parts: string[] = [];
  const pending: HtmlNode[] = [...cell.children].reverse();
  while (pending.length) {
    const node = pending.pop();
    if (!node) break;
    if (node.type === "text") {
      parts.push(node.text);
      continue;
    }
    if (skip.includes(node) || node.name === "script" || node.name === "style") continue;
    parts.push(" ");
    for (let i = node.children.length - 1; i >= 0; i--) pending.push(node.children[i] as HtmlNode);
  }
  return passwordFree(parts.join("").replace(/\s+/g, " ").trim());
}

const isElement = (node: HtmlNode, name: string): node is ElementNode => node.type === "element" && node.name === name;

/**
 * What ILIAS writes about a media object, one `il_info` per media item (standard view, full screen; ILIAS 10's
 * `tpl.media_info.html`). The purpose heading ("Standardansicht", "Vollbild") is ILIAS's label. The facts line "Lokale Datei: a.mp4
 * (0 Bytes), Format: video/mp4, Größe: 640x480" gives file name, format and any further fact as ILIAS writes it, without sizes in
 * bytes; another shape stays as written. Each note below it ("Beschriftung: …", "Schlagwörter: …", one `div` each) belongs to the
 * description: four of S100's videos carry a correction there (14.11.2026).
 */
function mediaInfo(infos: readonly ElementNode[]): { facts: string[]; notes: string[] } {
  const facts: string[] = [];
  const notes: string[] = [];
  for (const info of infos) {
    const parts = info.children.filter(
      (node): node is ElementNode => isElement(node, "div") || isElement(node, "strong"),
    );
    for (const div of parts) if (div.name === "div" && textOf(div)) notes.push(passwordFree(textOf(div)));
    const text = textBesides(info, parts).slice(0, INFO_SCAN_MAX);
    const local = LOCAL_FILE.exec(text);
    const more = local
      ? text
          .slice(local.index + local[0].length)
          .replace(/^\s*,\s*/, "")
          .replace(SIZE, "")
          .trim()
      : "";
    const written = local ? [local[1] ?? "", local[2] ?? "", more] : [text.replace(SIZE, "").trim()];
    facts.push(...written.filter((fact) => fact && !/deliver\.php/i.test(fact)));
  }
  return { facts: [...new Set(facts)], notes };
}

const bare = {
  refId: null,
  extension: null,
  size: null,
  modified: null,
  version: null,
  blockTitle: "",
  parentSessionRefId: null,
  session: null,
  member: null,
} as const;

/** One row as an item, or a reason it isn't one this reader knows. */
function readRow(row: ElementNode, pageUrl: string, refId: string): ContainerItem | "untitled" | "foreign" {
  const origin = originOf(pageUrl);
  for (const link of findAll(row, (e) => e.name === "a")) {
    const cell = closest(link, (e) => e.name === "td") ?? row;
    const title = passwordFree(textOf(link));
    const preview = PREVIEW.exec(attr(link, "onclick"))?.[1];
    if (preview) {
      const infos = findAll(cell, (e) => hasClass(e, "il_info"));
      const { facts, notes } = mediaInfo(infos);
      const type =
        /\/icon_([a-z0-9]+)\.svg/i
          .exec(
            attr(
              findFirst(row, (e) => e.name === "img"),
              "src",
            ),
          )?.[1]
          ?.toLowerCase() ?? "";
      return {
        ...bare,
        id: poolNodeId(refId, preview),
        type,
        kind: "link",
        title,
        url: poolUrl(origin, "showPreview", refId, preview),
        description: [textBesides(cell, [link, ...infos]), ...notes].filter(Boolean).join("\n"),
        properties: facts,
      };
    }
    const folder = folderLink(link, pageUrl);
    if (!folder) continue;
    if (folder.ref !== refId) return "foreign";
    return {
      ...bare,
      id: poolNodeId(refId, folder.id),
      type: "mepfold",
      kind: "folder",
      title,
      url: poolUrl(origin, "listMedia", refId, folder.id),
      description: textBesides(cell, [link]),
      properties: [],
    };
  }
  return "untitled";
}

/** The offset a table-navigation link asks for (`<prefix>_table_nav=<field>:<order>:<offset>`), else null. */
function tableNavOffset(url: string): number | null {
  const query = url.split("#")[0]?.split("?")[1] ?? "";
  for (const pair of query.split("&")) {
    const eq = pair.indexOf("=");
    if (eq < 0 || !/_table_nav$/i.test(pair.slice(0, eq))) continue;
    const offset = /:(\d+)$/.exec(pair.slice(eq + 1).replace(/%3A/gi, ":"))?.[1];
    return offset === undefined ? null : Number(offset);
  }
  return null;
}

/** The navigation link to the rows after `to`, never one that changes the rows per page. */
function nextRowsUrl(center: ElementNode, pageUrl: string, to: number): string | null {
  for (const nav of findAll(center, (e) => hasClass(e, "ilTableNav"))) {
    for (const link of findAll(nav, (e) => e.name === "a")) {
      const href = attr(link, "href").trim();
      const url = href && !href.startsWith("#") ? resolveUrl(href, pageUrl) : null;
      if (!url || /_trows=/i.test(url) || originOf(url) !== originOf(pageUrl)) continue;
      if (tableNavOffset(url) === to) return url;
    }
  }
  return null;
}

/**
 * The footers' row range; "none" without one, null when two disagree. Only a range counts: a table with more pages also shows its
 * disabled "zurück" as a footer (measured on a pool's "allMedia" table, 12.11.2026).
 */
function footerRows(center: ElementNode): PoolRows | "none" | null {
  const ranges = new Set(
    findAll(center, (e) => hasClass(e, "ilTableFootLight"))
      .map(textOf)
      .filter((text) => FOOTER.test(text)),
  );
  if (ranges.size === 0) return "none";
  const match = ranges.size === 1 ? FOOTER.exec([...ranges][0] ?? "") : null;
  return match ? { from: Number(match[1]), to: Number(match[2]), total: Number(match[3]) } : null;
}

/** A body row of an empty table: one cell with a message, no link. */
const isMessageRow = (row: ElementNode) =>
  row.children.filter((c) => c.type === "element" && (c.name === "td" || c.name === "th")).length === 1 &&
  !findFirst(row, (e) => e.name === "a");

export function readMediaPool(root: ElementNode, url: string, options: PoolReadOptions): Read<PoolPage> {
  const centerColumn = byId(root, "il_center_col");
  const tables = centerColumn ? findAll(centerColumn, isPoolTable) : [];
  const allRows = centerColumn ? findAll(centerColumn, isPoolRow) : [];
  const signature = `${pageSignature(root, url)};meptables=${tables.length};meprows=${allRows.length}`;
  const page = readIliasPage(root, url, signature);
  if (page.kind === "failed") return page.read;
  const unknown = (reason: string) => readFailed("unknown", `${signature};${reason}`);
  const permalink = permalinkOf(root);
  if (!permalink || permalink.type !== "mep" || permalink.refId !== options.refId) return unknown("mismatch=permalink");
  const tab = byId(root, "tab_view_content");
  if (tab && !hasClass(tab, "active")) return unknown("mismatch=tab");
  const trail = breadcrumbIds(page.center, url, options.refId);
  if (trail === null) return unknown("pool=breadcrumb");
  if ((trail.length > 1 ? (trail[trail.length - 1] ?? null) : null) !== options.folderId)
    return unknown("mismatch=folder");

  const table = tables.length === 1 ? tables[0] : undefined;
  if (!table) return unknown("pool=table");
  const bodyRows = findAll(table, (e) => e.name === "tr" && !closest(e, (p) => p.name === "thead"));
  const listed = bodyRows.filter(isPoolRow);
  if (listed.length !== allRows.length) return unknown("pool=rows");
  if (bodyRows.some((row) => !isPoolRow(row) && (listed.length > 0 || !isMessageRow(row)))) return unknown("pool=rows");

  const items: ContainerItem[] = [];
  const ancestors = new Set(trail);
  for (const row of listed) {
    const item = readRow(row, url, options.refId);
    if (typeof item === "string") return unknown(`pool=${item}`);
    // A folder that is this page or one above it would make the tree a cycle: ILIAS showed something else.
    if (item.type === "mepfold" && ancestors.has(item.id.slice(item.id.lastIndexOf(":") + 1)))
      return unknown("pool=cycle");
    if (items.some((known) => known.id === item.id)) return unknown("pool=duplicate");
    items.push(item);
  }

  const footer = footerRows(page.center);
  if (footer === null) return unknown("pool=footer");
  const rows = footer === "none" || footer.total === 0 ? null : footer;
  if (
    rows === null ? items.length > 0 : rows.from < 1 || rows.to > rows.total || rows.to - rows.from + 1 !== items.length
  ) {
    return unknown("pool=footer");
  }
  const next = rows && rows.to < rows.total ? nextRowsUrl(page.center, url, rows.to) : null;
  if (rows && rows.to < rows.total && !next) return unknown("pool=next");
  return readOk({ permalink, items, rows, next }, signature);
}
