/**
 * A page's sections, so a long course page can be read as one line per section and a change found by its section. A section
 * starts at a heading the teacher set, and at what reads as one where teachers don't use headings: on the S100 course page
 * (11/2026) the parts start with a short line such as "Ablauf der Vorlesung:" over a table; on another, "Tests" stands over its
 * table. A box that begins with a heading is a section of its own. The text before the first section has no title.
 */
import { collapseWhitespace } from "@studium-autopilot/core";
import type { PageBlock, PageLines } from "../ilias/coursePage";

export interface PageSection {
  /** As the teacher wrote it, a trailing ":" dropped; null for the text before the first heading. */
  title: string | null;
  /** The section's blocks, its heading included. */
  blocks: readonly PageBlock[];
}

/** A line over a list or table is a title only when it is short. */
const TITLE_MAX = 60;

export const linesText = (lines: PageLines): string =>
  collapseWhitespace(lines.filter((line): line is string => line !== null).join(" "));

/** The title a block gives its section, or null when it doesn't start one. `next` is the block after it. */
export function sectionTitle(block: PageBlock, next: PageBlock | undefined): string | null {
  if (block.kind === "heading") return linesText(block.lines) || null;
  if (block.kind === "box") {
    const first = block.blocks[0];
    return first?.kind === "heading" ? linesText(first.lines) || null : null;
  }
  if (block.kind !== "paragraph" || block.lines.length !== 1) return null;
  const text = linesText(block.lines);
  if (!text || text.length > TITLE_MAX) return null;
  if (text.endsWith(":")) return text.slice(0, -1).trim() || null;
  return !/[.!?]$/.test(text) && (next?.kind === "list" || next?.kind === "table") ? text : null;
}

export function pageSections(blocks: readonly PageBlock[]): PageSection[] {
  const sections: { title: string | null; blocks: PageBlock[] }[] = [];
  blocks.forEach((block, index) => {
    const title = sectionTitle(block, blocks[index + 1]);
    const current = sections[sections.length - 1];
    if (title !== null || !current) sections.push({ title, blocks: [block] });
    else current.blocks.push(block);
  });
  return sections;
}
