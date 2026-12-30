/** Ticks from a count: a chapter list whose first so many chapters are understood and the others not. */
import { understoodGroup, type ChapterKey, type ChapterList } from "@studium-autopilot/core";
import type { TickWrite } from "../data/userRepo";

/** The tick writes that make exactly the first `count` chapters understood, by the chapter sheet's own rules. */
export function ticksFor(list: ChapterList, count: number, ticked: Set<ChapterKey>): TickWrite[] {
  const writes = new Map<ChapterKey, TickWrite>();
  list.chapters.forEach((chapter, i) => {
    const done = i < count;
    const whole =
      ticked.has(chapter.key) || (chapter.parts.length > 0 && chapter.parts.every((p) => ticked.has(p.key)));
    const touched = ticked.has(chapter.key) || chapter.parts.some((p) => ticked.has(p.key));
    if (done ? whole : !touched) return;
    const group = understoodGroup(list.chapters, ticked, chapter.key, done);
    if (group.kind !== "writes") return;
    for (const write of group.writes) {
      if (write.done) ticked.add(write.key);
      else ticked.delete(write.key);
      writes.set(write.key, { ...write, moduleCode: list.moduleCode });
    }
  });
  return [...writes.values()];
}
