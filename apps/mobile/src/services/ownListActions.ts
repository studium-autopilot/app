/** Student-authored study-plan chapter list CRUD and tick migration. */
/**
 * The student's study-plan rows: ticks, the plan settings, today's record (own study minutes, rows checked in Heute) and own
 * chapter lists. Each write is one transaction stamped inside it (`writeRows`), what it builds on read there from the stored rows,
 * and then replaces the in-memory copy.
 */
import {
  berlinToday,
  DEFAULT_PLAN_SETTINGS,
  draftChapters,
  matchTicks,
  mondayOf,
  ownChapterList,
  ownFromCentral,
  parseChapterText,
  type ChapterList,
  type IsoDate,
  type ModuleCode,
  type OwnList,
  type SemesterName,
  type TickRecord,
} from "@studium-autopilot/core";
import type { SyncedTx } from "../data/syncedTx";
import type { Stamp } from "../data/stamp";
import { deleteOwnList, loadUserState, putOwnList, putTick, weighed, type TickRow } from "../data/userRepo";
import { randomId } from "./randomId";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";

/** Ticks just written replace the ones in memory with their keys. */
import { keepTicks } from "./planActions";

export interface ChapterListInput {
  moduleCode: ModuleCode;
  semester: SemesterName;
  /** The sheet's text, a line per chapter (`parseChapterText`). */
  text: string;
  /** Where the text came from ("Folien 00, S. 4"); empty when typed. */
  source: string;
}

type ListId = { moduleCode: ModuleCode; semester: SemesterName };
const sameList = (a: ListId) => (b: ListId) => a.moduleCode === b.moduleCode && a.semester === b.semester;

/** A new chapter's id: a small letter first, so it never equals a central chapter number (`ownList.ts`). */
export const newChapterId = (random: () => number) => () =>
  `${String.fromCharCode(97 + Math.floor(random() * 26))}${randomId(random, 4)}`;

/**
 * "Lernplan anlegen" and "Kapitel bearbeiten": the sheet's text as the module's own list for the semester. Its lines continue the
 * list the sheet showed (the own one while it applies, else the central one), so they keep their ids and ticks; a list made from
 * the central one keeps its plan start, a new one plans from this week. Returns the list before, for "Rückgängig".
 */
export async function saveOwnList(rt: Runtime, input: ChapterListInput): Promise<OwnList | null> {
  const same = sameList(input);
  const central = rt.reference.chapterLists.find(same) ?? null;
  const { clock, random } = rt.deps;
  const saved = await writeRows(rt, async (tx, at) => {
    const user = await loadUserState(tx);
    const stored = user.ownLists.find(same) ?? null;
    const previous = stored && (stored.active || !central) ? stored.chapters : central ? ownFromCentral(central) : [];
    const chapters = draftChapters(previous, parseChapterText(input.text), newChapterId(random));
    if (!chapters.length) return { stored, list: null };
    const settings = user.planSettings ?? DEFAULT_PLAN_SETTINGS;
    const since = stored
      ? stored.since
      : central
        ? settings.start?.semester === input.semester
          ? settings.start.from
          : null
        : mondayOf(berlinToday(clock));
    const list: OwnList = {
      moduleCode: input.moduleCode,
      semester: input.semester,
      chapters,
      source: input.source.trim(),
      since,
      active: true,
      kept: stored?.kept === true || central !== null,
    };
    await putOwnList(tx, list, at);
    return { stored, list };
  });
  if (saved.list) keepList(rt, saved.list);
  return saved.stored;
}

/** "Rückgängig" after saving or deleting: the list as it was, or none. */
export async function restoreOwnList(rt: Runtime, id: ListId, list: OwnList | null): Promise<void> {
  if (list) {
    await writeRows(rt, (tx, at) => putOwnList(tx, list, at));
    keepList(rt, list);
  } else await removeList(rt, id);
}

/** "Eigene Liste löschen": the central list applies again, if there is one, and takes the ticks whose titles it has. */
export async function deleteOwn(rt: Runtime, id: ListId): Promise<OwnList | null> {
  const central = rt.reference.chapterLists.find(sameList(id));
  const done = await writeRows(rt, async (tx, at) => {
    const user = await loadUserState(tx);
    const stored = user.ownLists.find(sameList(id)) ?? null;
    if (!stored) return null;
    const carried =
      central && stored.active ? await carryTicks(tx, at, user.ticks, ownChapterList(stored), central) : null;
    await deleteOwnList(tx, id.moduleCode, id.semester, at);
    return { stored, carried: carried?.rows ?? [] };
  });
  if (!done) return null;
  keepTicks(rt, done.carried);
  rt.user = { ...rt.user, ownLists: rt.user.ownLists.filter((l) => !sameList(id)(l)) };
  return done.stored;
}

/**
 * The own list's state: switched to the central list (`active` false) or back, kept over the central one, or its plan start
 * moved. On a switch the ticks follow where a chapter of the same title is (`matchTicks`); returns how many found none.
 */
export async function updateOwnList(
  rt: Runtime,
  id: ListId,
  patch: { active?: boolean; kept?: boolean; since?: IsoDate | null },
): Promise<number> {
  const central = rt.reference.chapterLists.find(sameList(id));
  const done = await writeRows(rt, async (tx, at) => {
    const user = await loadUserState(tx);
    const stored = user.ownLists.find(sameList(id));
    if (!stored) return null;
    let carried: Carried = { rows: [], lost: 0 };
    if (central && patch.active !== undefined && patch.active !== stored.active) {
      const mine = ownChapterList(stored);
      carried = patch.active
        ? await carryTicks(tx, at, user.ticks, central, mine)
        : await carryTicks(tx, at, user.ticks, mine, central);
    }
    const list: OwnList = { ...stored, ...patch, ...(patch.active !== undefined ? { kept: true } : {}) };
    await putOwnList(tx, list, at);
    return { list, carried };
  });
  if (!done) return 0;
  keepTicks(rt, done.carried.rows);
  keepList(rt, done.list);
  return done.carried.lost;
}

interface Carried {
  rows: TickRow[];
  /** Ticks that found no chapter of their title. */
  lost: number;
}

/**
 * Ticks of one list onto the chapters of the same title in another (both stay), in the caller's transaction from the ticks it
 * read there. Housekeeping, as `moveOldTicks`: the student switched the list, not these ticks, so each carried tick keeps who
 * wrote it and when it counts from.
 */
async function carryTicks(
  tx: SyncedTx,
  at: Stamp,
  ticks: readonly TickRow[],
  from: ChapterList,
  to: ChapterList,
): Promise<Carried> {
  const sources = new Map(ticks.filter((t) => t.done).map((t) => [t.key, t]));
  const ticked = new Set(sources.keys());
  const records: TickRecord[] = from.chapters.flatMap((c) => [
    ...(ticked.has(c.key) ? [{ key: c.key, moduleCode: from.moduleCode, number: c.number, title: c.title }] : []),
    ...(ticked.has(c.key)
      ? []
      : c.parts
          .filter((p) => ticked.has(p.key))
          .map((p) => ({
            key: p.key,
            moduleCode: from.moduleCode,
            number: p.number,
            title: p.title,
            parent: { number: c.number, title: c.title },
          }))),
  ]);
  const { matched, lost } = matchTicks(records, to);
  const rows = matched
    .filter((m) => !ticked.has(m.key))
    .map((m): TickRow => {
      const source = m.tick.key === undefined ? undefined : sources.get(m.tick.key);
      return {
        key: m.key,
        moduleCode: to.moduleCode,
        done: true,
        updatedAt: at.at,
        origin: source?.origin ?? "student",
        effectiveAt: source?.effectiveAt ?? at.at,
      };
    });
  // A tick carried onto a chapter whose tick counts from later (unticked there since) leaves that one, as a merge would.
  const carried: TickRow[] = [];
  for (const row of rows)
    if (await putTick(tx, row, at, weighed({ origin: row.origin, at: row.effectiveAt }))) carried.push(row);
  return { rows: carried, lost: lost.length };
}

function keepList(rt: Runtime, list: OwnList): void {
  rt.user = { ...rt.user, ownLists: [...rt.user.ownLists.filter((l) => !sameList(list)(l)), list] };
}

async function removeList(rt: Runtime, id: ListId): Promise<void> {
  const removed = await writeRows(rt, async (tx, at) => {
    if (!(await loadUserState(tx)).ownLists.some(sameList(id))) return false;
    await deleteOwnList(tx, id.moduleCode, id.semester, at);
    return true;
  });
  if (removed) rt.user = { ...rt.user, ownLists: rt.user.ownLists.filter((l) => !sameList(id)(l)) };
}
