/**
 * What changed in a text ILIAS shows: a course or folder page (`PageBlock[]`) or a description. A page is compared unit by unit
 * (heading, paragraph, list item, table row, in reading order, boxes flattened), so an edited sentence marks its paragraph and
 * not the page; inside an edited unit the words are compared, so the app can mark the new words and strike the old ones. Both
 * use the longest common subsequence; a cancelled date ("entfällt") or a new room is a few words in one unit. Each change names
 * its section in the new text (`pageSections.ts`), so the app can open that section.
 */
import { collapseWhitespace } from "@studium-autopilot/core";
import type { PageBlock } from "../ilias/coursePage";
import { linesText, pageSections } from "./pageSections";

export type UnitKind = "heading" | "paragraph" | "item" | "row";

export interface PageUnit {
  kind: UnitKind;
  /** The unit's text: one part, or a table row's cells. A cut-out password line is left out. */
  parts: readonly string[];
  /** Its section's index in `pageSections` of the same page. */
  section: number;
  /** A table row's head cells (the table's first row), for labels; [] for the head itself and every other unit. */
  head: readonly string[];
}

export type RunMark = "same" | "added" | "removed";

/** Words in a row with the same mark, joined by single spaces. */
export interface DiffRun {
  text: string;
  mark: RunMark;
}

export interface UnitChange {
  change: "added" | "removed" | "changed";
  kind: UnitKind;
  /** The index of its section in `pageSections` of the new text; a removed unit's is where it stood. */
  section: number;
  head: readonly string[];
  /** Per part, its words as runs; an added or removed unit is one run per part. */
  parts: readonly (readonly DiffRun[])[];
}

/** Common subsequences beyond this many cells (units × units or words × words) are not searched: all of it counts as replaced. */
const MAX_CELLS = 250_000;

/** Headings, paragraphs, list items and table rows in reading order, boxes flattened; a line that titles its section is a heading. */
export function pageUnits(blocks: readonly PageBlock[]): PageUnit[] {
  const units: PageUnit[] = [];
  pageSections(blocks).forEach(({ title, blocks: own }, section) => {
    const push = (kind: UnitKind, parts: string[], head: readonly string[] = []) => {
      if (parts.some((part) => part !== "")) units.push({ kind, parts, section, head });
    };
    const visit = (list: readonly PageBlock[]): void => {
      for (const block of list) {
        if (block.kind === "heading") push("heading", [linesText(block.lines)]);
        else if (block.kind === "paragraph")
          push(title !== null && block === own[0] ? "heading" : "paragraph", [linesText(block.lines)]);
        else if (block.kind === "list") for (const item of block.items) push("item", [linesText(item)]);
        else if (block.kind === "table") {
          const head = (block.rows[0] ?? []).map(linesText);
          block.rows.forEach((row, index) => push("row", row.map(linesText), index === 0 ? [] : head));
        } else visit(block.blocks);
      }
    };
    visit(own);
  });
  return units;
}

const unitKey = (unit: PageUnit) => `${unit.kind}\u0001${unit.parts.join("\u0001")}`;

/** Same text, ignoring how the lines broke and the spaces between words. */
export function samePage(a: readonly PageBlock[], b: readonly PageBlock[]): boolean {
  const left = pageUnits(a).map(unitKey);
  const right = pageUnits(b).map(unitKey);
  return left.length === right.length && left.every((key, index) => key === right[index]);
}

/** Index pairs of a longest common subsequence of `a` and `b`, in order. */
function commonPairs(a: readonly string[], b: readonly string[]): [number, number][] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const pairs: [number, number][] = [];
  for (let i = 0; i < start; i++) pairs.push([i, i]);
  const n = endA - start;
  const m = endB - start;
  if (n > 0 && m > 0 && (n + 1) * (m + 1) <= MAX_CELLS) {
    // lengths[i][j]: the longest common subsequence of a[start+i..endA) and b[start+j..endB).
    const width = m + 1;
    const lengths = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        lengths[i * width + j] =
          a[start + i] === b[start + j]
            ? (lengths[(i + 1) * width + j + 1] ?? 0) + 1
            : Math.max(lengths[(i + 1) * width + j] ?? 0, lengths[i * width + j + 1] ?? 0);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[start + i] === b[start + j]) {
        pairs.push([start + i, start + j]);
        i++;
        j++;
      } else if ((lengths[(i + 1) * width + j] ?? 0) >= (lengths[i * width + j + 1] ?? 0)) {
        i++;
      } else {
        j++;
      }
    }
  }
  for (let k = 0; k < a.length - endA; k++) pairs.push([endA + k, endB + k]);
  return pairs;
}

const words = (text: string) => text.split(" ").filter((word) => word !== "");

function pushRun(runs: DiffRun[], text: string, mark: RunMark): void {
  const last = runs[runs.length - 1];
  if (last && last.mark === mark) last.text = `${last.text} ${text}`;
  else runs.push({ text, mark });
}

/** The words of `after` as runs, with the words only `before` had as removed runs where they stood. */
export function diffText(before: string, after: string): DiffRun[] {
  const a = words(collapseWhitespace(before));
  const b = words(collapseWhitespace(after));
  const runs: DiffRun[] = [];
  let i = 0;
  let j = 0;
  for (const [pi, pj] of [...commonPairs(a, b), [a.length, b.length] as const]) {
    for (; i < pi; i++) pushRun(runs, a[i] ?? "", "removed");
    for (; j < pj; j++) pushRun(runs, b[j] ?? "", "added");
    if (pi < a.length) pushRun(runs, a[pi] ?? "", "same");
    i = pi + 1;
    j = pj + 1;
  }
  return runs;
}

/** Two units are one edited unit when they share at least half of the shorter one's words. */
function similar(a: PageUnit, b: PageUnit): boolean {
  if (a.kind !== b.kind) return false;
  const left = words(a.parts.join(" "));
  const right = words(b.parts.join(" "));
  return commonPairs(left, right).length * 2 >= Math.min(left.length, right.length);
}

const whole = (unit: PageUnit, change: "added" | "removed", section = unit.section): UnitChange => ({
  change,
  kind: unit.kind,
  section,
  head: unit.head,
  parts: unit.parts.map((part) => (part ? [{ text: part, mark: change }] : [])),
});

function edited(before: PageUnit, after: PageUnit): UnitChange {
  const parts =
    before.parts.length === after.parts.length
      ? after.parts.map((part, index) => diffText(before.parts[index] ?? "", part))
      : [diffText(before.parts.join(" "), after.parts.join(" "))];
  return {
    change: "changed",
    kind: after.kind,
    section: after.section,
    head: parts.length === after.parts.length ? after.head : [],
    parts,
  };
}

/**
 * The units that differ, in the new text's order: removed ones where they stood, then the added and edited ones of the same gap.
 * An edited unit is a removed and an added one that are `similar`.
 */
export function diffPages(before: readonly PageBlock[], after: readonly PageBlock[]): UnitChange[] {
  const a = pageUnits(before);
  const b = pageUnits(after);
  const changes: UnitChange[] = [];
  // A removed unit stands in the new text's section of the unit before it.
  const gap = (removed: PageUnit[], added: PageUnit[], at: number) => {
    const used = new Set<number>();
    const partners = added.map((unit) => {
      const index = removed.findIndex((old, at) => !used.has(at) && similar(old, unit));
      if (index >= 0) used.add(index);
      return index;
    });
    removed.forEach((unit, index) => {
      if (!used.has(index)) changes.push(whole(unit, "removed", at));
    });
    added.forEach((unit, index) => {
      const partner = removed[partners[index] ?? -1];
      changes.push(partner ? edited(partner, unit) : whole(unit, "added"));
    });
  };
  let i = 0;
  let j = 0;
  for (const [pi, pj] of [...commonPairs(a.map(unitKey), b.map(unitKey)), [a.length, b.length] as const]) {
    gap(a.slice(i, pi), b.slice(j, pj), b[j - 1]?.section ?? 0);
    i = pi + 1;
    j = pj + 1;
  }
  return changes;
}
