/**
 * What the student did in Notion since both sides last agreed: ticked or unticked, a to-do written, changed or deleted there.
 * A lesson's or date's other fields are the app's to know, so an edit there stays in Notion and is never sent back.
 */
import { daysBetween, type IsoDate, type ModuleCode } from "@studium-autopilot/core";
import type { StudyRows, TaskRow } from "./model";
import type { RemoteRow } from "./remote";
import type { NotionState } from "./state";

export type Incoming =
  | { kind: "tick"; id: string; done: boolean }
  | { kind: "task-add"; task: TaskRow }
  | { kind: "task-change"; task: TaskRow }
  | { kind: "task-delete"; id: string };

/** A to-do written in Notion gets its id from its page, so two devices that both find it add one, not two. */
export const taskIdOf = (page: string): string => `todo-n${page.replace(/-/g, "")}`;

/** A copy the student made of a row carries its key too; one made this much later is theirs, not a second device's. */
const COPY_AFTER_MINUTES = 10;

/** Minutes from one of Notion's times ("2026-11-11T10:15:00.000Z", always UTC) to a later one. */
function minutesBetween(from: string, to: string): number {
  const minute = (at: string) => Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16));
  return daysBetween(from.slice(0, 10) as IsoDate, to.slice(0, 10) as IsoDate) * 1440 + minute(to) - minute(from);
}

export interface NewTask {
  page: string;
  task: TaskRow;
}

/** The rows by key: the page this device knows, else the oldest; the rest are copies. */
export function byKey(
  rows: readonly RemoteRow[],
  pageOf: (key: string) => string | null | undefined,
): { rows: Map<string, RemoteRow>; copies: RemoteRow[] } {
  const found = new Map<string, RemoteRow>();
  const copies: RemoteRow[] = [];
  for (const row of rows) {
    if (row.key === "") continue;
    const other = found.get(row.key);
    if (other === undefined) found.set(row.key, row);
    else if (pageOf(row.key) === row.page) {
      found.set(row.key, row);
      copies.push(other);
    } else copies.push(row);
  }
  return { rows: found, copies };
}

export function taskFrom(
  id: string,
  remote: RemoteRow,
  codes: ReadonlyMap<string, ModuleCode>,
  before?: TaskRow,
): TaskRow {
  const code = remote.module === undefined ? undefined : (codes.get(remote.module) ?? before?.module);
  return {
    id,
    // A to-do without a title is one the student is still writing: the app keeps the words it has.
    title: remote.title || (before?.title ?? ""),
    ...(remote.day !== undefined ? { due: remote.day } : {}),
    ...(code !== undefined ? { module: code } : {}),
    done: remote.done,
  };
}

export const sameTask = (a: TaskRow, b: TaskRow): boolean =>
  a.title === b.title && a.due === b.due && a.module === b.module && a.done === b.done;

/** The to-dos the student wrote in Notion: rows without a key, and later copies of one with it. */
export function newTasks(
  rows: readonly RemoteRow[],
  copies: readonly RemoteRow[],
  originals: ReadonlyMap<string, RemoteRow>,
  codes: ReadonlyMap<string, ModuleCode>,
): NewTask[] {
  const later = copies.filter((copy) => {
    const original = originals.get(copy.key);
    return original !== undefined && minutesBetween(original.createdAt, copy.createdAt) > COPY_AFTER_MINUTES;
  });
  return [...rows.filter((row) => row.key === ""), ...later]
    .filter((row) => row.title !== "")
    .map((row) => ({ page: row.page, task: taskFrom(taskIdOf(row.page), row, codes) }));
}

/** Ticks in the calendar that differ from what both sides last agreed on; on a row just found again, only a tick set. */
export function ticksFrom(
  wanted: StudyRows["entries"],
  remote: ReadonlyMap<string, RemoteRow>,
  known: NotionState["entries"],
): Extract<Incoming, { kind: "tick" }>[] {
  return wanted.flatMap((row) => {
    const there = remote.get(row.id);
    if (!there || !row.tickable) return [];
    const before = known[row.id]?.row.done ?? false;
    return there.done !== before && there.done !== row.done
      ? [{ kind: "tick" as const, id: row.id, done: there.done }]
      : [];
  });
}
