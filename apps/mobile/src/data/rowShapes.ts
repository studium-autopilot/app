/**
 * The shapes of synced rows the app reads into its types: a row comes from any of the student's devices, an older or newer app
 * among them, or from a damaged file, so each is checked instead of cast. A row without what its type needs (a module state
 * without a code, an own event without a date, a note without its deck) is left out, never shown half; an optional field of the
 * wrong type is dropped.
 */
import {
  isIsoDate,
  MODULE_STATUSES,
  type EventCategory,
  type ModuleState,
  type NoteKind,
  type StudyEvent,
  type Todo,
} from "@studium-autopilot/core";
import type { StoredNote } from "./learningRepo";
import { isRecord } from "./userRows";

const text = (value: unknown): value is string => typeof value === "string";
const filled = (value: unknown): value is string => text(value) && value !== "";
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** `{ key: value }` when `ok(value)`, else nothing. */
function kept<K extends string, V>(key: K, value: unknown, ok: (value: unknown) => value is V): { [P in K]?: V } {
  return (ok(value) ? { [key]: value } : {}) as { [P in K]?: V };
}

const STATUSES: ReadonlySet<unknown> = new Set(MODULE_STATUSES);

/** Rows written before 09.11.2026 keep "Zählt in" as `focusArea`; its values (area ids) are valid `countsIn` values. */
export function moduleStateOf(row: unknown): ModuleState | null {
  if (!isRecord(row) || !filled(row.code) || !STATUSES.has(row.status)) return null;
  return {
    code: row.code,
    status: row.status as ModuleState["status"],
    ...kept("grade", row.grade, number),
    ...kept("attempt", row.attempt, number),
    ...kept("plannedSemester", row.plannedSemester, filled),
    ...kept(
      "examSitting",
      row.examSitting,
      (value): value is "main" | "resit" => value === "main" || value === "resit",
    ),
    ...kept("countsIn", row.countsIn ?? row.focusArea, filled),
    ...kept("additional", row.additional, (value): value is boolean => typeof value === "boolean"),
  };
}

const CATEGORIES: Readonly<Record<EventCategory, true>> = {
  semester: true,
  lectureFree: true,
  exam: true,
  deadline: true,
  introduction: true,
  teaching: true,
  studentCouncil: true,
  event: true,
  ilias: true,
};

const isCategory = (value: unknown): value is EventCategory =>
  text(value) && Object.prototype.hasOwnProperty.call(CATEGORIES, value);

/** An own event (`studyActions.ts#ownEvent` writes them): id, title, category and a real date at least. */
export function ownEventOf(row: unknown): StudyEvent | null {
  if (!isRecord(row) || !filled(row.id) || !text(row.title) || !isCategory(row.category) || !isIsoDate(row.start))
    return null;
  return {
    id: row.id,
    source: "own",
    title: row.title,
    category: row.category,
    start: row.start,
    ...kept("startMinute", row.startMinute, number),
    ...kept("end", row.end, isIsoDate),
    ...kept("endMinute", row.endMinute, number),
    ...kept("moduleCode", row.moduleCode, filled),
    ...kept("place", row.place, filled),
    ...kept("info", row.info, filled),
    optional: row.optional === true,
    estimated: row.estimated === true,
    resit: row.resit === true,
    interimTest: row.interimTest === true,
    cancelled: row.cancelled === true,
  };
}

/** A to-do with its place in the list: its id and its text at least. */
export function todoOf(row: unknown): { item: Todo; position: number } | null {
  if (!isRecord(row) || !filled(row.id) || !text(row.text)) return null;
  return {
    item: {
      id: row.id,
      text: row.text,
      ...kept("moduleCode", row.moduleCode, filled),
      ...kept("due", row.due, filled),
      done: row.done === true,
    },
    position: number(row.position) ? row.position : 0,
  };
}

const KINDS: ReadonlySet<unknown> = new Set<NoteKind>(["basic", "reversed", "cloze"]);

/** A note: its id, its deck, a kind the app knows and its text at least. */
export function noteOf(row: unknown): StoredNote | null {
  if (!isRecord(row) || !filled(row.id) || !filled(row.deckId) || !KINDS.has(row.kind) || !text(row.front)) return null;
  return {
    id: row.id,
    deckId: row.deckId,
    kind: row.kind as NoteKind,
    front: row.front,
    back: text(row.back) ? row.back : "",
    chapter: text(row.chapter) ? row.chapter : null,
    position: number(row.position) ? row.position : 0,
    sourceKey: text(row.sourceKey) ? row.sourceKey : null,
  };
}

export const canteenIdOf = (row: unknown): string | null => (filled(row) ? row : null);

/** The changes seen (`UserState.seenChanges`), kept as an object. */
export function seenChangesOf(row: unknown): ReadonlyMap<string, string> {
  return new Map(isRecord(row) ? Object.entries(row).filter((entry): entry is [string, string] => text(entry[1])) : []);
}
