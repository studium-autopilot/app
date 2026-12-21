/**
 * The student's study-plan rows: ticks, the plan settings, today's record (own study minutes, rows checked in Heute) and own
 * chapter lists. Each write is one transaction stamped inside it (`writeRows`), what it builds on read there from the stored rows,
 * and then replaces the in-memory copy.
 */
import {
  berlinToday,
  checkKeys,
  DEFAULT_PLAN_SETTINGS,
  matchTicks,
  MAX_DAILY_MINUTES,
  normalizePlanSettings,
  planLists,
  type ChapterKey,
  type IsoDate,
  type ModuleCode,
  type PlanDay,
  type PlanSettings,
  type TickRecord,
  type TodayPick,
  understoodGroup,
} from "@studium-autopilot/core";
import type { SyncedTx } from "../data/syncedTx";
import type { Stamp } from "../data/stamp";
import {
  byStudent,
  deleteTick,
  loadUserState,
  putTick,
  putUserSetting,
  weighed,
  storedPlanSettings,
  storedTicks,
  type TickRow,
} from "../data/userRepo";

import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";
import { keepTodo, writeTodoDone } from "./studyActions";

/** Ticks just written replace the ones in memory with their keys. */
export function keepTicks(rt: Runtime, rows: readonly TickRow[]): void {
  if (!rows.length) return;
  const keys = new Set(rows.map((row) => row.key));
  rt.user = { ...rt.user, ticks: [...rt.user.ticks.filter((t) => !keys.has(t.key)), ...rows] };
}

export async function setTick(rt: Runtime, moduleCode: ModuleCode, key: ChapterKey, done: boolean): Promise<void> {
  const at = await writeRows(rt, async (tx, at) => {
    await putTick(tx, { key, moduleCode, done }, at, byStudent(at));
    return at;
  });
  keepTicks(rt, [{ key, moduleCode, done, updatedAt: at.at, origin: "student", effectiveAt: at.at }]);
}

/**
 * The chapter sheet's tick of a chapter or sub-chapter as understood, by the same rules as an assistant's: what it decides follows
 * from the stored ticks, in one transaction. It writes every key the tick decides (`understoodGroup`), also what already held,
 * so an assistant's change sent before can't undo the student's decision. A key no list of the module has writes nothing.
 */
export async function setUnderstood(
  rt: Runtime,
  moduleCode: ModuleCode,
  key: ChapterKey,
  done: boolean,
): Promise<void> {
  const central = rt.reference.chapterLists;
  const rows = await writeRows(rt, async (tx, at) => {
    const list = planLists(central, (await loadUserState(tx)).ownLists).find(
      (l) => l.moduleCode === moduleCode && l.chapters.some((c) => c.key === key || c.parts.some((p) => p.key === key)),
    );
    if (!list) return [];
    const ticked = new Set((await storedTicks(tx)).filter((t) => t.done).map((t) => t.key));
    const group = understoodGroup(list.chapters, ticked, key, done);
    if (group.kind !== "writes") return [];
    for (const write of group.writes) await putTick(tx, { ...write, moduleCode }, at, byStudent(at));
    return group.writes.map((write): TickRow => ({
      ...write,
      moduleCode,
      updatedAt: at.at,
      origin: "student",
      effectiveAt: at.at,
    }));
  });
  keepTicks(rt, rows);
}

/**
 * Ticks stored before chapter keys carried the semester (09.11.2026) move once to the chapter that has their title now, as soon
 * as the lists of the new reader are stored (before that their old keys still match, and they wait). Old unticks just go; a tick
 * whose chapter no list has stays as it is. Housekeeping: the moved tick keeps who wrote it and when it counts from, so an
 * assistant's change is weighed against the tick, not the move.
 */
export async function moveOldTicks(rt: Runtime): Promise<void> {
  if (!rt.user.ticks.some((t) => t.old)) return;
  const lists = rt.reference.chapterLists;
  const done = await writeRows(rt, async (tx, at) => {
    const old = (await storedTicks(tx)).filter((t) => t.old);
    const records = new Map(
      old.filter((t) => t.done).map((t): [TickRecord, TickRow] => [{ ...t.old!, key: t.key }, t]),
    );
    const moves: { from: TickRow; to: TickRow }[] = [];
    for (const list of lists) {
      for (const match of matchTicks([...records.keys()], list).matched) {
        const from = records.get(match.tick);
        if (from && match.by === "title")
          moves.push({
            from,
            to: {
              key: match.key,
              moduleCode: from.moduleCode,
              done: true,
              updatedAt: at.at,
              origin: from.origin,
              effectiveAt: from.effectiveAt,
            },
          });
      }
    }
    const gone = [...moves.map((m) => m.from), ...old.filter((t) => !t.done)];
    // A move onto a key that holds a version counting from later (the student unticked it since) leaves that one.
    const moved: TickRow[] = [];
    for (const { to } of moves)
      if (await putTick(tx, to, at, weighed({ origin: to.origin, at: to.effectiveAt }))) moved.push(to);
    for (const row of gone) await deleteTick(tx, row.key, at);
    return { moved, gone };
  });
  const replaced = new Set([...done.gone, ...done.moved].map((row) => row.key));
  rt.user = { ...rt.user, ticks: [...rt.user.ticks.filter((t) => !replaced.has(t.key)), ...done.moved] };
}

/**
 * The settings sheet: the changed fields replace the stored ones. The row's writer and time are the share's („Alles verstanden
 * nach“, the one setting an assistant may change): they stay as they are unless the patch sets the share, so moving the minutes
 * doesn't keep an assistant's change of the share from applying. A row written first without the share counts from 0.
 */
export async function setPlanSettings(rt: Runtime, patch: Partial<PlanSettings>): Promise<void> {
  const next = await writeRows(rt, async (tx, at) => {
    const stored = await storedPlanSettings(tx);
    // Without a settings row, the minutes of the one number stored before 09.11.2026 (`loadUserState`).
    const settings = normalizePlanSettings({
      ...(stored.settings ?? (await loadUserState(tx)).planSettings ?? DEFAULT_PLAN_SETTINGS),
      ...patch,
    });
    const written =
      "sharePercent" in patch
        ? byStudent(at)
        : { ...(stored.written ?? { origin: "student" as const, at: 0 }), edit: true };
    await putUserSetting(tx, "studyPlan", settings, at, written);
    return settings;
  });
  rt.user = { ...rt.user, planSettings: next };
}

/** "Lernzeit heute": the student's study minutes for today only; every weekday keeps its own. */
export async function setTodayMinutes(rt: Runtime, minutes: number): Promise<void> {
  await changeDay(rt, (day) => ({ ...day, minutes: Math.max(0, Math.min(MAX_DAILY_MINUTES, Math.round(minutes))) }));
}

/**
 * Heute's check: ticks what the row covers (`checkKeys`: the chapter, or exactly its sub-chapters; a part counts for today only)
 * or marks its to-do done, and keeps the row in today's record, so it stays listed as done, its minutes count as spent and the
 * list doesn't refill. Unchecking undoes both.
 */
export async function checkToday(rt: Runtime, pick: TodayPick, checked: boolean): Promise<void> {
  const on = berlinToday(rt.deps.clock);
  // One transaction: a kill keeps the tick and today's record together, or neither.
  const done = await writeRows(rt, async (tx, at) => {
    const todo = pick.kind === "todo" ? await writeTodoDone(tx, at, pick.todoId, checked) : null;
    const ticks =
      pick.kind === "todo" ? [] : checkKeys(pick).map((key) => ({ key, moduleCode: pick.moduleCode, done: checked }));
    for (const tick of ticks) await putTick(tx, tick, at, byStudent(at));
    const day = await writeDay(tx, at, on, (held) => ({
      ...held,
      done: [...held.done.filter((d) => d.id !== pick.id), ...(checked ? [pick] : [])],
    }));
    return {
      todo,
      day,
      rows: ticks.map((tick): TickRow => ({ ...tick, updatedAt: at.at, origin: "student", effectiveAt: at.at })),
    };
  });
  keepTodo(rt, done.todo);
  keepTicks(rt, done.rows);
  rt.user = { ...rt.user, planDay: done.day };
}

/** Today's record as stored, changed by `change`, inside the caller's transaction; one of another day counts as none. */
async function writeDay(tx: SyncedTx, at: Stamp, on: IsoDate, change: (day: PlanDay) => PlanDay): Promise<PlanDay> {
  const stored = (await loadUserState(tx)).planDay;
  const next = change(stored?.on === on ? stored : { on, minutes: null, done: [] });
  await putUserSetting(tx, "planDay", next, at, byStudent(at));
  return next;
}

/** Today's record as stored, changed by `change`; one of another day counts as none. */
async function changeDay(rt: Runtime, change: (day: PlanDay) => PlanDay): Promise<void> {
  const on = berlinToday(rt.deps.clock);
  const day = await writeRows(rt, (tx, at) => writeDay(tx, at, on, change));
  rt.user = { ...rt.user, planDay: day };
}

export { deleteOwn, restoreOwnList, saveOwnList, updateOwnList, type ChapterListInput } from "./ownListActions";
