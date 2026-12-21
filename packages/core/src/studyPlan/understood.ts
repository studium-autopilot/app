/**
 * What ticking a chapter or sub-chapter as understood writes: the one set of rules for the student's own ticks (the chapter sheet)
 * and the changes an assistant sends (`update_study_plan`), so both take the same path.
 * - Ticking a chapter ticks it as a whole (its sub-chapters then count as done, and keep their own ticks).
 * - Unticking a chapter unticks its sub-chapters too, so nothing of it counts as understood.
 * - Unticking one sub-chapter of a chapter ticked as a whole unticks the chapter and ticks the other sub-chapters, so the rest stays
 *   understood.
 * - Any other sub-chapter tick is just that tick.
 * Ticks are the stored ones (`ticked`), never a chapter's derived "done". `understoodGroup` gives every key the tick decides,
 * changed or not, which a writer stamps so a change sent before can't undo the decision.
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
export function understoodGroup(
  chapters: readonly UnderstoodChapter[],
  ticked: ReadonlySet<ChapterKey>,
  key: ChapterKey,
  done: boolean,
): UnderstoodWrites {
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
