/**
 * Ticks ("understood") belong to chapter keys. A ticked chapter counts fully; otherwise its ticked sub-chapters count pro rata.
 *
 * `matchTicks` finds the chapter of a tick that doesn't know its current key: the app's ticks from before keys carried the
 * semester, and the plugin's ticks, which only know number and title. A tick follows its key when the list has it; otherwise
 * the same normalised title in the same module (the same number preferred; for sub-chapters the one under a chapter with the
 * parent's title preferred), never the number alone, so a new chapter under an old number inherits nothing. Whatever finds no
 * chapter is reported as lost, so the app can say so instead of dropping it.
 */
import { titleKey } from "../text";
import type { ModuleCode } from "../moduleCode";
import type { ChapterKey, ChapterList } from "./types";

export function understoodShares(list: ChapterList, done: ReadonlySet<ChapterKey>): number[] {
  return list.chapters.map((chapter) => {
    if (done.has(chapter.key)) return 1;
    if (!chapter.parts.length) return 0;
    return chapter.parts.filter((part) => done.has(part.key)).length / chapter.parts.length;
  });
}

/** A stored tick. The app keeps number and title next to the key so later lists can re-match it. */
export interface TickRecord {
  key?: ChapterKey;
  moduleCode: ModuleCode;
  number: string;
  title: string;
  /** Set for a sub-chapter: its chapter's number and title. */
  parent?: { number: string; title: string };
}

export interface TickMatch {
  tick: TickRecord;
  key: ChapterKey;
  by: "key" | "title";
}

interface Target {
  key: ChapterKey;
  number: string;
  title: string;
  parentTitle: string | null;
}

/** Ticks of other modules are ignored (neither matched nor lost). */
export function matchTicks(
  ticks: readonly TickRecord[],
  list: ChapterList,
): { matched: TickMatch[]; lost: TickRecord[] } {
  const chapters: Target[] = [];
  const parts: Target[] = [];
  for (const chapter of list.chapters) {
    chapters.push({ key: chapter.key, number: chapter.number, title: titleKey(chapter.title), parentTitle: null });
    for (const part of chapter.parts) {
      parts.push({
        key: part.key,
        number: part.number,
        title: titleKey(part.title),
        parentTitle: titleKey(chapter.title),
      });
    }
  }
  const byKey = new Map([...chapters, ...parts].map((t) => [t.key, t]));
  const used = new Set<ChapterKey>();
  const mine = ticks.filter((tick) => tick.moduleCode === list.moduleCode);
  const matched: TickMatch[] = [];
  const pending: TickRecord[] = [];
  for (const tick of mine) {
    if (tick.key && byKey.has(tick.key) && !used.has(tick.key)) {
      used.add(tick.key);
      matched.push({ tick, key: tick.key, by: "key" });
    } else pending.push(tick);
  }
  // All title candidates, best first (same parent, then same number), assigned greedily so a closer match is never taken away
  // by a looser one that happens to come first.
  const pairs: { tick: number; target: Target; score: number }[] = [];
  pending.forEach((tick, index) => {
    const title = titleKey(tick.title);
    const parentTitle = tick.parent ? titleKey(tick.parent.title) : null;
    for (const target of tick.parent ? parts : chapters) {
      if (target.title !== title || used.has(target.key)) continue;
      const score =
        (parentTitle !== null && target.parentTitle === parentTitle ? 2 : 0) + (target.number === tick.number ? 1 : 0);
      pairs.push({ tick: index, target, score });
    }
  });
  pairs.sort((a, b) => b.score - a.score || a.tick - b.tick);
  const assigned = new Map<number, ChapterKey>();
  for (const pair of pairs) {
    if (assigned.has(pair.tick) || used.has(pair.target.key)) continue;
    used.add(pair.target.key);
    assigned.set(pair.tick, pair.target.key);
  }
  const lost: TickRecord[] = [];
  pending.forEach((tick, index) => {
    const key = assigned.get(index);
    if (key) matched.push({ tick, key, by: "title" });
    else lost.push(tick);
  });
  return { matched, lost };
}
