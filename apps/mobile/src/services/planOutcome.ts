/**
 * What a Lernplan change an assistant sent does to the stored ticks and settings (docs/learning.md › Changes from an AI
 * assistant), by the student's own rules (`understoodGroup`, as the chapter sheet): the asked items in core's order (chapters
 * first), each on what the ones before left. Every key an applied item decides is written, also what already held, with the
 * change's `sent` as its time (`Written`), so a change sent before it can't undo it later.
 *
 * Changes apply oldest first (`connector/planChanges.ts`), so what counts from after a change's `sent` is the student's own later
 * edit, or, for a change from a connection the student confirmed late (`late`), also a newer change's:
 * - In order, each key the student decided later keeps the student's value, and the items read the plan as the change saw it
 *   (its own earlier items included). A sub-chapter untick rewrote the other sub-chapters only when its chapter was ticked when
 *   the change was sent; once the student wrote that chapter since (and the change doesn't name it), that is no longer known
 *   (a row keeps only its last value), so it unticks the sub-chapter alone and leaves the others.
 * - Late, an item is left whole when anything it decides counts from after the change was sent: the rows are linked (a chapter
 *   tick makes its sub-chapters count, a sub-chapter untick rewrites the others), so half an item could say what nobody said.
 * The share („Alles verstanden nach“) has its own time and stays when it counts from later. Only what the student wrote is said to
 * be theirs (`kept`, `shareKept`); a newer change's value stays without a word.
 */
import type { PlanChange } from "@studium-autopilot/connector/client";
import {
  chapterKey,
  normalizePlanSettings,
  understoodGroup,
  type AgentShare,
  type ChapterList,
  type PlanSettings,
} from "@studium-autopilot/core";
import type { TickRow, TickWrite, Written } from "../data/userRepo";
import type { AssistantChange, ChangedTick } from "../state/assistantChanges";

const SHARES: readonly AgentShare[] = [60, 70, 80];
export const shareOf = (settings: PlanSettings): AgentShare | null =>
  SHARES.find((share) => share === settings.sharePercent) ?? null;

/** The change as the app received it: null when it didn't open or wasn't a change (`broken`). */
export interface ReceivedChange {
  id: string;
  sent: number;
  from: AssistantChange["from"];
  change: PlanChange | null;
  /** Sent before a change already applied: from a connection confirmed late. */
  late: boolean;
}

export interface StoredPlan {
  ticks: readonly TickRow[];
  settings: PlanSettings;
  /** Who wrote the share and when it counts from (the settings row's `Written`); null without a row. */
  settingsWritten: Written | null;
}

export interface PlanOutcome {
  ticks: TickWrite[];
  settings: PlanSettings | null;
  /** Something of the student's plan changed (not only written as it was). */
  changed: boolean;
  /** For the line; null when there is nothing to say. */
  record: AssistantChange | null;
}

interface TickItems {
  ticks: TickWrite[];
  rows: ChangedTick[];
  missing: number;
  kept: number;
}

function tickItems(
  change: PlanChange,
  lists: readonly ChapterList[],
  stored: StoredPlan,
  sent: number,
  late: boolean,
): TickItems {
  const none: TickItems = { ticks: [], rows: [], missing: 0, kept: 0 };
  if (!change.module || !change.semester) return none;
  const { module, semester } = change;
  const asked = [
    ...(change.understood ?? []).map((id) => ({ key: chapterKey(module, semester, id), done: true })),
    ...(change.notUnderstood ?? []).map((id) => ({ key: chapterKey(module, semester, id), done: false })),
  ];
  const list = lists.find((l) => l.moduleCode === module && l.semester === semester);
  if (!list) return { ...none, missing: asked.length };
  const isChapter = new Set(list.chapters.map((chapter) => chapter.key));
  const ordered = [...asked.filter((a) => isChapter.has(a.key)), ...asked.filter((a) => !isChapter.has(a.key))];
  const before = new Set(stored.ticks.filter((t) => t.done).map((t) => t.key));
  const rows = new Map(stored.ticks.map((t) => [t.key, t]));
  const newer = (key: string) => {
    const row = rows.get(key);
    return row !== undefined && row.effectiveAt > sent ? row : null;
  };
  const now = new Set(before);
  // The plan as the change's items saw it when it was sent: what its earlier items decided, also where a newer row keeps its value.
  const seen = new Set(before);
  const named = new Set(ordered.map((item) => item.key));
  const touched = new Set<string>();
  let missing = 0;
  let kept = 0;
  for (const item of ordered) {
    const group = understoodGroup(list.chapters, late ? now : seen, item.key, item.done);
    if (group.kind !== "writes") {
      missing += 1;
      continue;
    }
    const blocked = late ? group.writes.map((write) => newer(write.key)).filter((row) => row !== null) : [];
    if (blocked.length) {
      if (blocked.some((row) => row.origin === "student")) kept += 1;
      continue;
    }
    const parent = list.chapters.find((chapter) => chapter.parts.some((part) => part.key === item.key));
    const lost = !late && !item.done && parent && !named.has(parent.key) ? newer(parent.key) : null;
    let studentKept = lost?.origin === "student";
    for (const write of lost ? [{ key: item.key, done: false }] : group.writes) {
      if (write.done) seen.add(write.key);
      else seen.delete(write.key);
      const row = newer(write.key);
      if (row) {
        studentKept ||= row.origin === "student";
        continue;
      }
      if (write.done) now.add(write.key);
      else now.delete(write.key);
      touched.add(write.key);
    }
    if (studentKept) kept += 1;
  }
  const keys = [...touched];
  return {
    ticks: keys.map((key) => ({ key, done: now.has(key), moduleCode: module })),
    rows: keys.map((key): ChangedTick => [key, before.has(key) ? 1 : 0, now.has(key) ? 1 : 0]),
    missing,
    kept,
  };
}

/** What a change does to the stored state: the ticks and settings to write, and its record. */
export function planOutcome(
  received: ReceivedChange,
  lists: readonly ChapterList[],
  stored: StoredPlan,
  now: number,
): PlanOutcome {
  const { change, sent } = received;
  const base = {
    id: received.id,
    from: received.from,
    sent,
    appliedAt: now,
    rows: [] as ChangedTick[],
    missing: 0,
    kept: 0,
    shareKept: false,
  };
  if (!change) return { ticks: [], settings: null, changed: false, record: { ...base, module: null, broken: true } };
  const { ticks, rows, missing, kept } = tickItems(change, lists, stored, sent, received.late);
  let settings: PlanSettings | null = null;
  let share: AssistantChange["share"];
  let shareKept = false;
  const before = shareOf(stored.settings);
  if (change.share !== undefined) {
    const written = stored.settingsWritten;
    // A share that already held is written too, with the change's time, as a tick that held is.
    if (written !== null && written.at > sent) shareKept = written.origin === "student" && change.share !== before;
    else {
      settings = normalizePlanSettings({ ...stored.settings, sharePercent: change.share });
      share = [before, change.share];
    }
  }
  return {
    ticks,
    settings,
    ...said({
      ...base,
      module: change.module ?? null,
      rows,
      ...(share ? { share } : {}),
      missing,
      kept,
      shareKept,
      broken: false,
    }),
  };
}

/** Whether a record changes the plan, and the record where it says anything. */
function said(record: AssistantChange): Pick<PlanOutcome, "changed" | "record"> {
  const { rows, share } = record;
  const changed = rows.some(([, from, to]) => from !== to) || (share !== undefined && share[0] !== share[1]);
  return { changed, record: changed || record.missing > 0 || record.kept > 0 || record.shareKept ? record : null };
}

/**
 * The outcome as the transaction wrote it: a tick or the share it left as held (`putRow`: on a clock behind the sender's, the
 * change counts from this device's stamp, and a version held counts from later) neither changed the plan nor goes into the
 * record, so the line doesn't name it and Rückgängig doesn't take it back.
 */
export function asWritten(
  outcome: PlanOutcome,
  ticks: ReadonlySet<string>,
  shareWritten: boolean,
): Pick<PlanOutcome, "changed" | "record"> {
  const { record } = outcome;
  if (!record || record.broken) return { changed: outcome.changed, record };
  const { share, ...rest } = record;
  return said({
    ...rest,
    rows: record.rows.filter(([key]) => ticks.has(key)),
    ...(share && shareWritten ? { share } : {}),
  });
}
