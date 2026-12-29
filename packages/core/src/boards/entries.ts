/** A log's entries and a checklist's ticks: what may be recorded, and what a new entry starts from. */
import { cleanLine } from "../text";
import { isIsoDate, mondayOf, type IsoDate } from "../time/isoDate";
import { byDate } from "./figures";
import { BOARD_CAPS, type Board, type BoardEntry, type BoardLog, type ChecklistBlock } from "./types";

/**
 * The entry's values as the log takes them, or null: a field missing, an option it doesn't have, a number that is none. `partly`: a
 * field may be missing, as in every entry made before the log had it, but not all of them.
 */
export function readValues(
  log: BoardLog,
  values: Readonly<Record<string, unknown>>,
  partly = false,
): BoardEntry["values"] | null {
  const read: Record<string, number | string> = {};
  for (const field of log.fields) {
    const value = values[field.id];
    if (partly && value === undefined) continue;
    if (field.kind === "number") {
      if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1e9) return null;
      read[field.id] = value;
    } else if (field.kind === "choice") {
      if (typeof value !== "string" || !field.options?.includes(value)) return null;
      read[field.id] = value;
    } else {
      // A text may stay empty: a note is seldom needed.
      const text = typeof value === "string" ? cleanLine(value).slice(0, BOARD_CAPS.value) : "";
      if (text) read[field.id] = text;
    }
  }
  // A log of texts alone takes a day without a word.
  const wordless = log.fields.every((field) => field.kind === "text");
  return partly && !wordless && !Object.keys(read).length ? null : read;
}

export function readEntry(value: unknown): BoardEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, log, date, values } = value as Record<string, unknown>;
  if (typeof id !== "string" || typeof log !== "string" || !isIsoDate(date)) return null;
  if (typeof values !== "object" || values === null) return null;
  const read = Object.entries(values).filter(
    (pair): pair is [string, number | string] => typeof pair[1] === "number" || typeof pair[1] === "string",
  );
  return { id, log, date, values: Object.fromEntries(read) };
}

/**
 * What the form starts with, so the same again takes one tap: the last entry's values, or, once the student picks an option,
 * the last ones with that option (the weight of the last squat, not of the bench press before it). Texts start empty.
 */
export function startValues(
  log: BoardLog,
  entries: readonly BoardEntry[],
  picked?: { field: string; is: string },
): Record<string, number | string> {
  const last = byDate(entries)
    .filter((entry) => entry.log === log.id && (!picked || entry.values[picked.field] === picked.is))
    .pop();
  const start: Record<string, number | string> = {};
  for (const field of log.fields) {
    const held = last?.values[field.id];
    if (field.kind === "number") start[field.id] = typeof held === "number" ? held : 0;
    if (field.kind === "choice")
      start[field.id] = typeof held === "string" && field.options?.includes(held) ? held : (field.options?.[0] ?? "");
  }
  return picked ? { ...start, [picked.field]: picked.is } : start;
}

/** A tick's entry: one per item and period, so ticking on two devices is one tick and a new day or week starts open. */
export function tickId(list: ChecklistBlock, item: string, today: IsoDate): string {
  const period = list.repeat === "daily" ? today : list.repeat === "weekly" ? mondayOf(today) : "once";
  return `${list.id}.${item}.${period}`;
}

export function tickedItems(list: ChecklistBlock, entries: readonly BoardEntry[], today: IsoDate): ReadonlySet<string> {
  const ids = new Set(
    entries.filter((entry) => entry.log === list.id && entry.values.done === 1).map((entry) => entry.id),
  );
  return new Set(list.items.filter((item) => ids.has(tickId(list, item.id, today))).map((item) => item.id));
}

/** Every checklist's ticked items, as `checklist/item`. */
export const tickedKeys = (board: Board, entries: readonly BoardEntry[], today: IsoDate): string[] =>
  board.blocks.flatMap((block) =>
    block.kind === "checklist" ? [...tickedItems(block, entries, today)].map((item) => `${block.id}/${item}`) : [],
  );

export const boardLog = (board: Board, id: string): BoardLog | undefined => board.logs.find((log) => log.id === id);
