/**
 * What the student did in Notion since both sides last agreed: ticked or unticked, a to-do written, changed or deleted there.
 * A lesson's or date's other fields are the app's to know, so an edit there stays in Notion and is never sent back.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { StudyRows, TaskRow } from "./model";
import type { RemoteRow } from "./remote";
import type { NotionState } from "./state";

/** Only the fields the student changed in Notion, null for one they emptied: the app may have others newer than this sync knows. */
export interface TaskChange {
  title?: string;
  due?: IsoDate | null;
  module?: string | null;
  done?: boolean;
}

export type Incoming =
  | { kind: "tick"; id: string; done: boolean }
  | { kind: "task-add"; task: TaskRow }
  | { kind: "task-change"; id: string; change: TaskChange }
  | { kind: "task-delete"; id: string };

/** A to-do written in Notion gets its id from its page, so two devices that both find it add one, not two. */
export const taskIdOf = (page: string): string => `todo-n${page.replace(/-/g, "")}`;

/** The rows by id: the page this device knows, else the oldest; the rest are copies. */
export function byId<Row extends { id: string; page: string }>(
  list: readonly Row[],
  pageOf: (id: string) => string | null | undefined,
): { rows: Map<string, Row>; copies: Row[] } {
  const rows = new Map<string, Row>();
  const copies: Row[] = [];
  for (const row of list) {
    if (row.id === "") continue;
    const other = rows.get(row.id);
    if (other === undefined || pageOf(row.id) === row.page) rows.set(row.id, row);
    if (other !== undefined) copies.push(rows.get(row.id) === row ? other : row);
  }
  return { rows, copies };
}

export function taskFrom(id: string, remote: RemoteRow, before?: TaskRow): TaskRow {
  const module = remote.module === null ? before?.module : remote.module;
  return {
    id,
    // A to-do without a title is one the student is still writing: the app keeps the words it has.
    title: remote.title || (before?.title ?? ""),
    ...(remote.day !== undefined ? { due: remote.day } : {}),
    ...(module !== undefined ? { module } : {}),
    done: remote.done,
  };
}

/** What Notion changed since `before` and the app doesn't have yet; null where that is nothing. */
export function changeOf(before: TaskRow, app: TaskRow, notion: TaskRow): TaskChange | null {
  const differs = (field: "title" | "due" | "module" | "done") =>
    notion[field] !== before[field] && notion[field] !== app[field];
  const change: TaskChange = {
    ...(differs("title") ? { title: notion.title } : {}),
    ...(differs("due") ? { due: notion.due ?? null } : {}),
    ...(differs("module") ? { module: notion.module ?? null } : {}),
    ...(differs("done") ? { done: notion.done } : {}),
  };
  return Object.keys(change).length ? change : null;
}

export const sameTask = (a: TaskRow, b: TaskRow): boolean =>
  a.title === b.title && a.due === b.due && a.module === b.module && a.done === b.done;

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
