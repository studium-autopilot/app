/**
 * What ticking a chapter or sub-chapter as understood writes: the one set of rules for the student's own ticks (the chapter sheet)
 * and the changes an assistant sends (`update_study_plan`), so both take the same path.
 * - Ticking a chapter ticks it as a whole (its sub-chapters then count as done, and keep their own ticks).
 * - Unticking a chapter unticks its sub-chapters too, so nothing of it counts as understood.
 * - Unticking one sub-chapter of a chapter ticked as a whole unticks the chapter and ticks the other sub-chapters, so the rest stays
 *   understood.
 * - Any other sub-chapter tick is just that tick.
 * Ticks are the stored ones (`ticked`), never a chapter's derived "done". `understoodWrites` gives only the writes that change a
 * stored value (no row and an untick are the same), in the order the rules make them; `understoodGroup` every key the tick
 * decides, changed or not, which a writer stamps so a change sent before can't undo the decision.
 */
import type { ChapterKey } from "./types";

/** What the rules read of a chapter list: `ChapterList.chapters` and the app's plan chapters both fit. */
export interface UnderstoodChapter {
  key: ChapterKey;
  parts: readonly { key: ChapterKey }[];
}

export interface TickWrite {
  key: ChapterKey;
  done: boolean;
}

export type UnderstoodWrites =
  | { kind: "writes"; writes: TickWrite[] }
  /** Neither a chapter nor a sub-chapter of these chapters. */
  | { kind: "unknown-key" };

/**
 * Every key one tick decides, with the value the rules give it, before dropping what already holds: a chapter tick is the
 * chapter alone (its sub-chapters keep their own ticks), a chapter untick the chapter and all its sub-chapters, a sub-chapter
 * untick of a chapter ticked whole the chapter and all its sub-chapters, any other sub-chapter tick that sub-chapter.
 */
export function understoodGroup(chapters: readonly UnderstoodChapter[], ticked: ReadonlySet<ChapterKey>, key: ChapterKey, done: boolean): UnderstoodWrites {
  const wanted: TickWrite[] = [];
  const chapter = chapters.find((c) => c.key === key);
  if (chapter) {
    wanted.push({ key, done });
    if (!done) for (const part of chapter.parts) wanted.push({ key: part.key, done: false });
  } else {
    const parent = chapters.find((c) => c.parts.some((part) => part.key === key));
    if (!parent) return { kind: "unknown-key" };
    if (!done && ticked.has(parent.key)) {
      wanted.push({ key: parent.key, done: false });
      for (const part of parent.parts) if (part.key !== key) wanted.push({ key: part.key, done: true });
    }
    wanted.push({ key, done });
  }
  return { kind: "writes", writes: wanted };
}

export function understoodWrites(chapters: readonly UnderstoodChapter[], ticked: ReadonlySet<ChapterKey>, key: ChapterKey, done: boolean): UnderstoodWrites {
  const group = understoodGroup(chapters, ticked, key, done);
  return group.kind === "writes" ? { kind: "writes", writes: group.writes.filter((write) => ticked.has(write.key) !== write.done) } : group;
}

/**
 * Several ticks at once, as one change: chapters first, then sub-chapters, each in the given order, every one on the ticks the
 * earlier ones left. Chapters go first so "chapter 3 understood, but not 3.1" ends with 3.1 unticked and the rest of 3 ticked,
 * and "3 not understood, but 3.1" with 3.1 alone ticked, in whatever order they came. The net writes come back (a key written
 * twice once, with its last value; one that ends as it began not at all), and the keys these chapters don't have.
 */
export function understoodChanges(
  chapters: readonly UnderstoodChapter[],
  ticked: ReadonlySet<ChapterKey>,
  changes: readonly TickWrite[],
): { writes: TickWrite[]; unknown: ChapterKey[] } {
  const isChapter = new Set(chapters.map((c) => c.key));
  const ordered = [...changes.filter((c) => isChapter.has(c.key)), ...changes.filter((c) => !isChapter.has(c.key))];
  const now = new Set(ticked);
  const touched = new Set<ChapterKey>();
  const unknown: ChapterKey[] = [];
  for (const change of ordered) {
    const result = understoodWrites(chapters, now, change.key, change.done);
    if (result.kind === "unknown-key") {
      unknown.push(change.key);
      continue;
    }
    for (const write of result.writes) {
      touched.add(write.key);
      if (write.done) now.add(write.key);
      else now.delete(write.key);
    }
  }
  const writes = [...touched].filter((key) => now.has(key) !== ticked.has(key)).map((key) => ({ key, done: now.has(key) }));
  return { writes, unknown };
}
