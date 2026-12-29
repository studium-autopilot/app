/**
 * A change to one of the student's own pages as the queue keeps it and the app applies it (`PlanChange.board`): a layout to save, new
 * or in place of the one with its id, and entries to add. The app checks the entries again, against the layout it then holds.
 */
import { isIsoDate, MAX_NEW_ENTRIES, readBoard, type Board, type NewEntry } from "@studium-autopilot/core";

export interface BoardChange {
  /** The page's id; the layout's own, when there is one. */
  id: string;
  layout?: Board;
  /** Absent when none. */
  entries?: NewEntry[];
  /** The student agreed that the layout no longer shows something they recorded; without it the app keeps the page in that case. */
  replace?: true;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function entryOf(value: unknown): NewEntry | null {
  if (!isObject(value) || Object.keys(value).length !== 3) return null;
  const { log, date, values } = value;
  if (typeof log !== "string" || !isIsoDate(date) || !isObject(values)) return null;
  const plain = Object.values(values).every(
    (one) => typeof one === "string" || (typeof one === "number" && Number.isFinite(one)),
  );
  return plain ? { log, date, values: values as NewEntry["values"] } : null;
}

/** The change, rebuilt in one order, or null when it isn't one the server makes. */
export function readBoardChange(value: unknown): BoardChange | null {
  if (!isObject(value) || Object.keys(value).some((key) => !["id", "layout", "entries", "replace"].includes(key)))
    return null;
  const { id, layout, entries, replace } = value;
  if (typeof id !== "string" || (layout === undefined && entries === undefined)) return null;
  if (replace !== undefined && (replace !== true || layout === undefined)) return null;
  const board = layout === undefined ? null : readBoard(layout);
  if (board && (board.kind !== "ok" || board.board.id !== id)) return null;
  if (entries !== undefined && (!Array.isArray(entries) || !entries.length || entries.length > MAX_NEW_ENTRIES))
    return null;
  const read = (entries ?? []).map(entryOf);
  if (read.some((entry) => entry === null)) return null;
  return {
    id,
    ...(board?.kind === "ok" ? { layout: board.board } : {}),
    ...(read.length ? { entries: read as NewEntry[] } : {}),
    ...(replace ? { replace } : {}),
  };
}
