/**
 * "Wo stehst du?": what the student said in the Lernplan's setup, stored at once. Per module how many of its chapters, from the
 * first, they understood, and the chapters themselves where the module had none; and that the plan begins this week from there.
 * One transaction, so a kill leaves the setup open or done, never half; what it replaces comes back as the way back.
 */
import {
  berlinToday,
  DEFAULT_PLAN_SETTINGS,
  draftChapters,
  mondayOf,
  normalizePlanSettings,
  parseChapterText,
  planLists,
  semesterOfDate,
  type ChapterKey,
  type ModuleCode,
  type OwnList,
  type PlanSettings,
  type SemesterName,
} from "@studium-autopilot/core";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import {
  byStudent,
  deleteOwnList,
  loadUserState,
  putOwnList,
  putTick,
  putUserSetting,
  storedPlanSettings,
  storedTicks,
  type TickRow,
  type TickWrite,
} from "../data/userRepo";
import { newChapterId } from "./ownListActions";
import { keepTicks } from "./planActions";
import { ticksFor } from "./planTicks";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";

export interface ModuleAnswer {
  moduleCode: ModuleCode;
  /** The first so many chapters are understood, the others not; null: the ticks stay as they are. */
  understood: number | null;
  /** For a module without chapters: the ones it gets, a line each (`parseChapterText`), and where they come from. */
  list?: { text: string; source: string };
}

export interface PlanAnswer {
  modules: readonly ModuleAnswer[];
}

/** What the setup replaced, for "Rückgängig". */
export interface PlanBefore {
  semester: SemesterName;
  ticks: readonly TickWrite[];
  start: PlanSettings["start"];
  /** Each own list it wrote: as it was, or null for one it made. */
  lists: readonly { moduleCode: ModuleCode; list: OwnList | null }[];
}

/** The settings as the student has them, or the defaults. */
const settingsOf = async (tx: SyncedTx): Promise<PlanSettings> =>
  (await storedPlanSettings(tx)).settings ?? (await loadUserState(tx)).planSettings ?? DEFAULT_PLAN_SETTINGS;

/** Writes settings that leave the share alone: its writer and time stay (`setPlanSettings`). */
async function putSettings(tx: SyncedTx, at: Stamp, settings: PlanSettings): Promise<void> {
  const { written } = await storedPlanSettings(tx);
  await putUserSetting(tx, "studyPlan", settings, at, {
    ...(written ?? { origin: "student" as const, at: 0 }),
    edit: true,
  });
}

export async function setUpPlan(rt: Runtime, answer: PlanAnswer): Promise<PlanBefore> {
  const today = berlinToday(rt.deps.clock);
  const semester = semesterOfDate(today);
  const monday = mondayOf(today);
  const central = rt.reference.chapterLists;
  const { random } = rt.deps;
  const done = await writeRows(rt, async (tx, at) => {
    const user = await loadUserState(tx);
    const settings = await settingsOf(tx);
    const lists: { moduleCode: ModuleCode; list: OwnList | null }[] = [];
    const written: OwnList[] = [];
    const put = async (before: OwnList | null, list: OwnList) => {
      await putOwnList(tx, list, at);
      lists.push({ moduleCode: list.moduleCode, list: before });
      written.push(list);
    };
    const mine = (code: ModuleCode) =>
      user.ownLists.find((l) => l.moduleCode === code && l.semester === semester) ?? null;
    for (const { moduleCode, list } of answer.modules) {
      const stored = mine(moduleCode);
      // An own list plans from its own week: the whole Lernplan begins now.
      if (stored?.active && stored.since !== monday) await put(stored, { ...stored, since: monday });
      // A list that came meanwhile (an assistant's, another device's) stays.
      if (!list || stored || central.some((l) => l.moduleCode === moduleCode && l.semester === semester)) continue;
      const chapters = draftChapters([], parseChapterText(list.text), newChapterId(random));
      if (!chapters.length) continue;
      const source = list.source.trim();
      await put(null, { moduleCode, semester, chapters, source, since: monday, active: true, kept: false });
    }
    const rows = await storedTicks(tx);
    const ticked = new Set<ChapterKey>(rows.filter((t) => t.done).map((t) => t.key));
    const before = new Set(ticked);
    const applying = planLists(central, [
      ...user.ownLists.filter((l) => !written.some((w) => w.moduleCode === l.moduleCode && w.semester === l.semester)),
      ...written,
    ]).filter((l) => l.semester === semester);
    const ticks = answer.modules.flatMap(({ moduleCode, understood }) => {
      const list = applying.find((l) => l.moduleCode === moduleCode);
      return list && understood !== null ? ticksFor(list, understood, ticked) : [];
    });
    for (const tick of ticks) await putTick(tx, tick, at, byStudent(at));
    const next = normalizePlanSettings({
      ...settings,
      // The ticks above count from this stamp, so all of them are "known before the plan began".
      start: { semester, from: monday, at: at.at },
    });
    await putSettings(tx, at, next);
    const undo: PlanBefore = {
      semester,
      ticks: ticks.map((tick) => ({ ...tick, done: before.has(tick.key) })),
      start: settings.start,
      lists,
    };
    return { undo, ticks, written, settings: next, at };
  });
  show(rt, done);
  return done.undo;
}

export async function undoPlanSetup(rt: Runtime, before: PlanBefore): Promise<void> {
  const done = await writeRows(rt, async (tx, at) => {
    for (const tick of before.ticks) await putTick(tx, tick, at, byStudent(at));
    // Only the start goes back: share and study time may have changed since.
    const settings = normalizePlanSettings({ ...(await settingsOf(tx)), start: before.start });
    await putSettings(tx, at, settings);
    for (const { moduleCode, list } of before.lists)
      if (list) await putOwnList(tx, list, at);
      else await deleteOwnList(tx, moduleCode, before.semester, at);
    return { settings, at };
  });
  const gone = before.lists.filter((l) => l.list === null).map((l) => l.moduleCode);
  const written = before.lists.flatMap((l) => (l.list ? [l.list] : []));
  show(rt, { ...done, ticks: before.ticks, written });
  rt.user = {
    ...rt.user,
    ownLists: rt.user.ownLists.filter((l) => l.semester !== before.semester || !gone.includes(l.moduleCode)),
  };
}

/** The copies in memory follow what the transaction wrote. */
function show(
  rt: Runtime,
  done: { ticks: readonly TickWrite[]; written: readonly OwnList[]; settings: PlanSettings; at: Stamp },
): void {
  const { at } = done.at;
  keepTicks(
    rt,
    done.ticks.map((tick): TickRow => ({ ...tick, updatedAt: at, origin: "student", effectiveAt: at })),
  );
  const replaced = (l: OwnList) => done.written.some((w) => w.moduleCode === l.moduleCode && w.semester === l.semester);
  rt.user = {
    ...rt.user,
    planSettings: done.settings,
    ownLists: [...rt.user.ownLists.filter((l) => !replaced(l)), ...done.written],
  };
}
