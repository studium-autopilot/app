/**
 * What teachers write with the page editor on a course or group start page, above the items: the week plan as a table ("Woche |
 * Datum | Thema"), room changes in a box, how the exam works. Measured on Ovidius (09.11.2026): the centre column holds paragraphs
 * and headings (class "ilc_Paragraph"), lists inside a paragraph ("ilc_list_…"), tables whose cells hold paragraphs
 * ("ilc_table_…"), sections around other blocks ("ilCOPageSection") and accordions whose heads ("ilc_va_ihead_…") become
 * headings above their sections. Only text inside those counts; media, the item blocks,
 * forms, dialogs and the "Vertiefungswissen" toggle are skipped. A link keeps its text in the line and its target beside it
 * (`pageLinks.ts`), placed by where its text stands in the cleaned line.
 *
 * Course passwords are cut out here, so they never leave the reader. Teachers write the password after the marker, on the next
 * line, or in the cells of a "Passwort" column, so a marker drops the rest of its paragraph, list item or cell, and a marker in a
 * table's first row drops that column.
 *
 * The readers recurse, so they stop `MAX_DEPTH` elements down: a page nested deeper (hostile, never the editor's) can't exhaust
 * the stack; what lies below that depth isn't read.
 */
import { cleanLine, mayContainPassword, withoutPassword } from "@studium-autopilot/core";
import { attr, hasAttr, hasClass } from "../html/query";
import type { ElementNode, HtmlNode } from "../html/tree";
import { linkTarget, type PageLink } from "./pageLinks";

/** The lines of one paragraph, list item or table cell; a `null` line stands where a course password was cut out. */
export type PageLines = readonly (string | null)[];

/** The links of one heading, paragraph, list item or table cell, in reading order. */
export type UnitLinks = readonly PageLink[];

/**
 * `links` stands beside the text, shaped as it is (by item, by row and cell), and only when the block has a link: pages read
 * before links were kept have none.
 */
export type PageBlock =
  | { kind: "heading"; level: 1 | 2 | 3; lines: PageLines; links?: UnitLinks }
  | { kind: "paragraph"; lines: PageLines; links?: UnitLinks }
  | { kind: "list"; items: readonly PageLines[]; links?: readonly UnitLinks[] }
  /** The first row is the head as the teacher wrote it; a cell spanning columns is followed by empty cells. */
  | { kind: "table"; rows: readonly (readonly PageLines[])[]; links?: readonly (readonly UnitLinks[])[] }
  /** A highlighted section of the editor ("Information", "Merksatz"). */
  | { kind: "box"; blocks: readonly PageBlock[] };

const SKIPPED = new Set([
  "script",
  "style",
  "template",
  "noscript",
  "figure",
  "img",
  "svg",
  "video",
  "audio",
  "iframe",
  "dialog",
  "form",
  "button",
  "select",
  "textarea",
  "nav",
]);
const LINE_BREAKING = new Set(["p", "div", "li", "tr", "td", "th", "h1", "h2", "h3", "h4", "h5", "h6"]);
/** Colspan is copied into empty cells; a hostile value must not blow up the row. */
const MAX_SPAN = 20;
/** Elements below the centre column the readers descend at most; the editor's deepest blocks are a few dozen down. */
const MAX_DEPTH = 200;

const classes = (element: ElementNode) => attr(element, "class");
const isElement = (node: HtmlNode): node is ElementNode => node.type === "element";
const isList = (element: ElementNode) =>
  (element.name === "ul" || element.name === "ol") && /(^|\s)ilc_list_/.test(classes(element));
const isTable = (element: ElementNode) => element.name === "table" && /(^|\s)ilc_table_/.test(classes(element));

function skipped(element: ElementNode): boolean {
  return (
    SKIPPED.has(element.name) ||
    attr(element, "id") === "ilPageShowAdvContent" ||
    hasClass(element, "ilContainerBlock") ||
    hasClass(element, "ilc_media_cont_MediaContainer") ||
    /(^|\s)ilc_flist_/.test(classes(element))
  );
}

/** A paragraph, list item or cell as read: its lines and the links in them. */
interface Unit {
  lines: PageLines;
  links: UnitLinks;
}

const NO_UNIT: Unit = { lines: [], links: [] };

/** A link's raw text in the line being read: from where to where, and its `href`. */
interface Piece {
  href: string;
  from: number;
  to: number;
}

/**
 * Text lines of an element and their links: <br> and block elements break lines. `nested` receives lists and tables instead of
 * their text. A link's place is found again in the cleaned line, after the cleaned text before it. `outer` is the `href` of a
 * link around the whole element (a section the teacher made a link): all its text is that link's text.
 */
function textLines(
  element: ElementNode,
  pageUrl: string,
  nested: ((element: ElementNode, depth: number) => void) | null,
  outer: string | null,
  depth: number,
): { lines: string[]; links: PageLink[] } {
  const lines: string[] = [];
  const links: PageLink[] = [];
  let line = "";
  let pieces: Piece[] = [];
  let open: { href: string; from: number } | null = outer === null ? null : { href: outer, from: 0 };
  const end = () => {
    // A link across a line break is a link on each of its lines.
    if (open) pieces.push({ href: open.href, from: open.from, to: line.length });
    if (open) open = { href: open.href, from: 0 };
    const clean = cleanLine(line);
    let at = 0;
    for (const piece of clean ? pieces : []) {
      // Cleaning only drops characters, so the link starts no earlier than the cleaned text before it ends.
      const text = cleanLine(line.slice(piece.from, piece.to));
      const start = text ? clean.indexOf(text, Math.max(at, cleanLine(line.slice(0, piece.from)).length)) : -1;
      if (start < 0) continue;
      at = start + text.length;
      const target = linkTarget(piece.href, pageUrl);
      if (target) links.push({ line: lines.length, start, end: at, target });
    }
    if (clean) lines.push(clean);
    line = "";
    pieces = [];
  };
  const visit = (node: HtmlNode, at: number): void => {
    if (node.type === "text") {
      line += node.text;
      return;
    }
    if (skipped(node) || at > MAX_DEPTH) return;
    if (node.name === "br") return end();
    if (nested && (node.name === "ul" || node.name === "ol" || node.name === "table")) return nested(node, at);
    const breaks = LINE_BREAKING.has(node.name);
    if (breaks) end();
    // A link inside a link is part of the outer one, as browsers make it.
    const starts = node.name === "a" && open === null && hasAttr(node, "href");
    if (starts) open = { href: attr(node, "href"), from: line.length };
    for (const child of node.children) visit(child, at + 1);
    const closing: { href: string; from: number } | null = starts ? open : null;
    if (closing) pieces.push({ href: closing.href, from: closing.from, to: line.length });
    if (closing) open = null;
    if (breaks) end();
  };
  for (const child of element.children) visit(child, depth + 1);
  end();
  return { lines, links };
}

/**
 * Keeps the text before the first password marker of a unit and drops the rest, with the links in what is dropped. A link on
 * the marker's line stays only where its text still stands in the kept part.
 */
function withoutPasswords({ lines, links }: { lines: readonly string[]; links: readonly PageLink[] }): Unit {
  const kept: (string | null)[] = [];
  for (const [index, line] of lines.entries()) {
    if (!mayContainPassword(line)) {
      kept.push(line);
      continue;
    }
    const before = withoutPassword(line);
    if (before) kept.push(before);
    kept.push(null);
    const keep = (link: PageLink) =>
      link.line < index ||
      (link.line === index &&
        link.end <= before.length &&
        before.slice(link.start, link.end) === line.slice(link.start, link.end));
    return { lines: kept, links: links.filter(keep) };
  }
  return { lines: kept, links };
}

const hasPassword = (lines: PageLines) => lines.includes(null);
const hasLinks = (units: readonly Unit[]) => units.some((unit) => unit.links.length > 0);

function listItems(list: ElementNode, pageUrl: string, outer: string | null, depth: number): Unit[] {
  const items: Unit[] = [];
  if (depth > MAX_DEPTH) return items;
  for (const item of list.children.filter(isElement)) {
    if (item.name !== "li") continue;
    const sublists: [ElementNode, number][] = [];
    const unit = withoutPasswords(
      textLines(item, pageUrl, (inner, at) => sublists.push([inner, at]), outer, depth + 1),
    );
    if (unit.lines.length > 0) items.push(unit);
    for (const [sublist, at] of sublists)
      if (sublist.name !== "table") items.push(...listItems(sublist, pageUrl, outer, at));
  }
  return items;
}

/** Rows of this table, not of a table nested in a cell. */
function tableRows(table: ElementNode, depth: number): ElementNode[] {
  const rows: ElementNode[] = [];
  const visit = (element: ElementNode, at: number) => {
    if (at > MAX_DEPTH) return;
    for (const child of element.children.filter(isElement)) {
      if (child.name === "tr") rows.push(child);
      else if (child.name !== "table") visit(child, at + 1);
    }
  };
  visit(table, depth);
  return rows;
}

function tableBlock(table: ElementNode, pageUrl: string, outer: string | null, depth: number): PageBlock | null {
  const rows = tableRows(table, depth)
    .map((row) =>
      row.children
        .filter(isElement)
        .filter((cell) => cell.name === "td" || cell.name === "th")
        .flatMap((cell) => {
          const span = Math.min(MAX_SPAN, Math.max(1, Number.parseInt(attr(cell, "colspan"), 10) || 1));
          return [
            withoutPasswords(textLines(cell, pageUrl, null, outer, depth + 2)),
            ...Array.from({ length: span - 1 }, () => NO_UNIT),
          ];
        }),
    )
    .filter((row) => row.length > 0);
  const passwordColumns = new Set((rows[0] ?? []).flatMap((cell, column) => (hasPassword(cell.lines) ? [column] : [])));
  const cleaned = rows.map((row, index) =>
    index === 0
      ? row
      : row.map((cell, column): Unit =>
          passwordColumns.has(column) && cell.lines.length > 0 && !hasPassword(cell.lines)
            ? { lines: [null], links: [] }
            : cell,
        ),
  );
  if (!cleaned.some((row) => row.some((cell) => cell.lines.length > 0))) return null;
  const text = cleaned.map((row) => row.map((cell) => cell.lines));
  return cleaned.some(hasLinks)
    ? { kind: "table", rows: text, links: cleaned.map((row) => row.map((cell) => cell.links)) }
    : { kind: "table", rows: text };
}

function nestedBlock(
  element: ElementNode,
  pageUrl: string,
  outer: string | null,
  out: PageBlock[],
  depth: number,
): void {
  if (element.name === "table") {
    const table = tableBlock(element, pageUrl, outer, depth);
    if (table) out.push(table);
    return;
  }
  const items = listItems(element, pageUrl, outer, depth);
  if (items.length === 0) return;
  const lines = items.map((item) => item.lines);
  out.push(
    hasLinks(items)
      ? { kind: "list", items: lines, links: items.map((item) => item.links) }
      : { kind: "list", items: lines },
  );
}

/** A heading or paragraph, its links beside its lines when it has some. */
function textBlock(kind: "heading" | "paragraph", level: 1 | 2 | 3, { lines, links }: Unit): PageBlock {
  const linked = links.length > 0 ? { links } : {};
  return kind === "heading" ? { kind, level, lines, ...linked } : { kind, lines, ...linked };
}

/**
 * `outer` is the `href` of a link around these blocks. ILIAS makes a section the teacher gave a link one `<a>` around its blocks
 * (`a.ilCOPageSection`), so every line in it is that link's text; an outer link wins over one inside it, as in `textLines`.
 */
function collect(element: ElementNode, pageUrl: string, outer: string | null, out: PageBlock[], depth: number): void {
  if (depth > MAX_DEPTH) return;
  for (const child of element.children.filter(isElement)) {
    if (skipped(child)) continue;
    const link = outer ?? (child.name === "a" && hasAttr(child, "href") ? attr(child, "href") : null);
    if (isTable(child) || isList(child)) {
      nestedBlock(child, pageUrl, link, out, depth + 1);
    } else if (hasClass(child, "ilCOPageSection")) {
      const blocks: PageBlock[] = [];
      collect(child, pageUrl, link, blocks, depth + 1);
      if (blocks.length > 0) out.push({ kind: "box", blocks });
    } else if (/(^|\s)ilc_va_ihead_/.test(classes(child))) {
      // An accordion's head, the line a student taps to open the section below it.
      const unit = withoutPasswords(textLines(child, pageUrl, null, link, depth + 1));
      if (unit.lines.length > 0) out.push(textBlock("heading", 3, unit));
    } else if (hasClass(child, "ilc_Paragraph")) {
      const nested: PageBlock[] = [];
      const unit = withoutPasswords(
        textLines(child, pageUrl, (inner, at) => nestedBlock(inner, pageUrl, link, nested, at), link, depth + 1),
      );
      const level = /(^|\s)ilc_heading([1-3])_/.exec(classes(child))?.[2];
      if (unit.lines.length > 0)
        out.push(textBlock(level ? "heading" : "paragraph", (Number(level) || 1) as 1 | 2 | 3, unit));
      out.push(...nested);
    } else if (child.name !== "table" && child.name !== "ul" && child.name !== "ol") {
      // Wrappers without a class of the editor; tables and lists outside the editor are layout.
      collect(child, pageUrl, link, out, depth + 1);
    }
  }
}

/**
 * The page-editor blocks in a page's centre column, in page order; empty when the teacher wrote nothing. `pageUrl` is the
 * address the page was read from, which relative links resolve against.
 */
export function readCoursePage(center: ElementNode, pageUrl: string): PageBlock[] {
  const blocks: PageBlock[] = [];
  collect(center, pageUrl, null, blocks, 0);
  return blocks;
}
