/**
 * A page a teacher wrote (course page, folder or content page), laid out by need: a short page reads in full; a long one with at
 * least two titled sections as one row per section (`pageSections`) with its first line, opened in place, the text before the
 * first title (often the newest notice) open. A long page without titles has nothing to fold by and reads in full. A section
 * with an edit the student hasn't seen stays closed and marked with the edit's first line until it is expanded, which counts
 * as seen (Philip, 11.11.: "bis man ausklappt").
 */
import { pageSections, type PageBlock, type UnitChange } from "@studium-autopilot/uni";
import { cellText } from "./courseWeek";
import { joinParts } from "../../ui/text";

export interface SectionView {
  /** Its index in `pageSections`, which a change names. */
  index: number;
  /** As the teacher wrote it; null for the text before the first heading. */
  title: string | null;
  /**
   * What shows when open: the section without the block that gave its title (a box keeps its frame without its heading); a title
   * with a link stays as a line of text, so the link is there once the title is the row.
   */
  body: readonly PageBlock[];
  /** The first line of its text, for the row while it is closed. */
  preview: string;
  /** The edits in this section the student hasn't seen. */
  changes: readonly UnitChange[];
  /** Open from the start: on a page read in full and the untitled lead, unless an edit waits there to be expanded. */
  open: boolean;
}

export interface PageLayout {
  sections: SectionView[];
  /** Long and titled enough to read as rows; otherwise every section is open and without rows. */
  folded: boolean;
}

/** About eight lines of body text on a phone: shorter pages read at a glance. */
const SHORT_PAGE = 600;

function blockText(block: PageBlock): string[] {
  switch (block.kind) {
    case "heading":
    case "paragraph":
      return [cellText(block.lines)];
    case "list":
      return block.items.map(cellText);
    case "table":
      return block.rows.map((row) => joinParts(...row.map(cellText)));
    case "box":
      return block.blocks.flatMap(blockText);
  }
}

/** The block that gave a section its title as a line of the section, when it holds a link; else nothing. */
const linkedTitle = (block: PageBlock | undefined): PageBlock[] =>
  block && (block.kind === "heading" || block.kind === "paragraph") && block.links?.length
    ? [{ kind: "paragraph", lines: block.lines, links: block.links }]
    : [];

function withoutTitle(blocks: readonly PageBlock[], titled: boolean, keepLinks: boolean): PageBlock[] {
  const [first, ...rest] = blocks;
  if (!titled || !first) return [...blocks];
  const kept = (block: PageBlock | undefined) => (keepLinks ? linkedTitle(block) : []);
  if (first.kind !== "box") return [...kept(first), ...rest];
  const inner = [...kept(first.blocks[0]), ...first.blocks.slice(1)];
  return inner.length > 0 ? [{ kind: "box", blocks: inner }, ...rest] : rest;
}

export function pageLayout(blocks: readonly PageBlock[], changes: readonly UnitChange[]): PageLayout {
  const parts = pageSections(blocks);
  const long = blocks.flatMap(blockText).reduce((sum, text) => sum + text.length, 0) > SHORT_PAGE;
  const folded = long && parts.filter((part) => part.title !== null).length >= 2;
  const sections = parts.map(({ title, blocks: own }, index): SectionView => {
    const body = withoutTitle(own, title !== null, true);
    const mine = changes.filter((change) => change.section === index);
    // The row's first line is the text under the title, not the title again.
    const preview =
      withoutTitle(own, title !== null, false)
        .flatMap(blockText)
        .find((text) => text.trim() !== "") ?? "";
    return { index, title, body, preview, changes: mine, open: (!folded || title === null) && mine.length === 0 };
  });
  return { sections, folded };
}

/** The page's edit counts as seen once every section holding part of it was expanded (Philip, 11.11.: "bis man ausklappt"). */
export function editSeen(layout: PageLayout, expanded: ReadonlySet<number>): boolean {
  const edited = layout.sections.filter((section) => section.changes.length > 0);
  return edited.length > 0 && edited.every((section) => expanded.has(section.index));
}
