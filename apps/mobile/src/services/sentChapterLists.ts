/**
 * A chapter list an assistant made for a module that had none (`PlanChange.chapterList`, consent 9), added in the change's own
 * transaction (`assistantChanges.ts`), and its way back. An assistant never replaces chapters: where the module has a list by now,
 * the student's (also one switched off or deleted after the change was sent) or a central one, that one stays.
 */
import type { ChapterListChange } from "@studium-autopilot/connector/client";
import {
  berlinToday,
  draftChapters,
  mondayOf,
  ownChapterList,
  parseChapterText,
  type ChapterKey,
  type ChapterList,
  type OwnList,
} from "@studium-autopilot/core";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import {
  deleteOwnList,
  putOwnList,
  putTick,
  weighed,
  type TickRow,
  type TickWrite,
  type Written,
} from "../data/userRepo";
import type { AddedList, AssistantChange } from "../state/assistantChanges";
import { newChapterId } from "./ownListActions";
import { ticksFor } from "./planTicks";
import type { Runtime } from "./runtime";

type Id = Pick<OwnList, "moduleCode" | "semester">;
const same = (a: Id) => (b: Id) => a.moduleCode === b.moduleCode && a.semester === b.semester;

export interface AddedChapters {
  list: OwnList;
  /** Its first chapters, understood. */
  ticks: TickWrite[];
}

/** Adds the list and ticks what the student said they understand; null where the module has chapters already. */
export async function addSentList(
  tx: SyncedTx,
  at: Stamp,
  change: ChapterListChange,
  from: { rt: Runtime; own: readonly OwnList[]; assistant: Written },
): Promise<AddedChapters | null> {
  const { rt, own, assistant } = from;
  const id: Id = { moduleCode: change.module, semester: change.semester };
  if (own.some(same(id)) || rt.reference.chapterLists.some(same(id))) return null;
  const chapters = draftChapters([], parseChapterText(change.text), newChapterId(rt.deps.random));
  if (!chapters.length) return null;
  const list: OwnList = {
    ...id,
    chapters,
    source: change.source?.trim() ?? "",
    since: mondayOf(berlinToday(rt.deps.clock)),
    active: true,
    kept: false,
  };
  // Weighed as from when it was sent: a list the student made or deleted since, here or on another device, wins.
  if (!(await putOwnList(tx, list, at, weighed(assistant)))) return null;
  const ticks = ticksFor(ownChapterList(list), change.understood ?? 0, new Set());
  for (const tick of ticks) await putTick(tx, tick, at, weighed(assistant));
  return { list, ticks };
}

const chaptersOf = (list: OwnList) => JSON.stringify([list.chapters, list.source]);
const keysOf = (list: ChapterList): ChapterKey[] =>
  list.chapters.flatMap((chapter) => [chapter.key, ...chapter.parts.map((part) => part.key)]);

/** Whether the last to tick or untick a chapter of `list` was the student. */
function tickedByStudent(list: OwnList, ticks: readonly TickRow[]): boolean {
  const byStudent = new Set(ticks.filter((tick) => tick.origin === "student").map((tick) => tick.key));
  return keysOf(ownChapterList(list)).some((key) => byStudent.has(key));
}

/**
 * The records with the lists the student has worked in marked, from the ticks as they are before a change is applied: a row keeps
 * only its last writer, so an assistant that confirms the student's tick would erase that it was theirs.
 */
export const noteWork = (records: readonly AssistantChange[], ticks: readonly TickRow[]): readonly AssistantChange[] =>
  records.map((record) =>
    record.added && !record.added.worked && tickedByStudent(record.added.list, ticks)
      ? { ...record, added: { ...record.added, worked: true } }
      : record,
  );

/**
 * Rückgängig for the lists shown: each goes again, unless the student edited it or ticked a chapter of it since. When the plan
 * starts and whether the list applies are no such work: the setup and the switch set those. Returns the lists gone and how many stay.
 */
export async function undoSentLists(
  tx: SyncedTx,
  at: Stamp,
  added: readonly AddedList[],
  stored: { own: readonly OwnList[]; ticks: readonly TickRow[] },
): Promise<{ gone: Id[]; kept: number }> {
  const gone: Id[] = [];
  let kept = 0;
  for (const { list, worked } of added) {
    const held = stored.own.find(same(list));
    if (!held) continue;
    if (worked || tickedByStudent(held, stored.ticks) || chaptersOf(held) !== chaptersOf(list)) {
      kept += 1;
      continue;
    }
    await deleteOwnList(tx, list.moduleCode, list.semester, at);
    gone.push({ moduleCode: list.moduleCode, semester: list.semester });
  }
  return { gone, kept };
}
