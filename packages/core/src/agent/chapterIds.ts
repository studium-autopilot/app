/**
 * Chapter ids as an assistant writes them (`update_study_plan`): the snapshot's row ids (`AgentPlanChapter.id`), separated by
 * commas or spaces. An id is one segment (a chapter) or two joined by "/" (a sub-chapter), each in the grammar of the keys
 * (`isChapterIdSegment`), so every stored chapter can be named. Assistants also write what the student sees, so `resolveChapterId`
 * is lenient (design rule 6): `3.2` finds the sub-chapter `3/3.2`.
 */
import { isChapterIdSegment } from "../studyPlan/keys";
import type { AgentPlanChapter } from "./types";

/** Ids in one call at most, both fields together. */
export const MAX_CHAPTER_IDS = 200;

const SEPARATORS = /[\s,]+/;

export function isAgentChapterId(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const slash = value.indexOf("/");
  if (slash < 0) return isChapterIdSegment(value);
  return isChapterIdSegment(value.slice(0, slash)) && isChapterIdSegment(value.slice(slash + 1));
}

export type ChapterIdsRead =
  /** The ids in their order, each once; none for a text of separators only. */
  | { kind: "ok"; ids: string[] }
  /** The first token that isn't an id, at most 40 characters of it. */
  | { kind: "invalid"; token: string };

export function parseChapterIds(text: string): ChapterIdsRead {
  const ids: string[] = [];
  for (const token of text.split(SEPARATORS)) {
    if (token === "") continue;
    if (!isAgentChapterId(token)) return { kind: "invalid", token: token.slice(0, 40) };
    if (!ids.includes(token)) ids.push(token);
  }
  return { kind: "ok", ids };
}

export type ChapterIdResolution =
  /** The one row the id names, as its id or as the number the student sees. */
  | { kind: "found"; id: string }
  /** Several rows: one with that id and others showing it as their number, or several showing it. Their ids in the list's order. */
  | { kind: "ambiguous"; ids: string[] }
  /** Not among the rows, but sub-chapters were left out (`partsLeftOut`) that may have it. */
  | { kind: "left-out" }
  | { kind: "unknown" };

const lastSegment = (id: string) => id.slice(id.lastIndexOf("/") + 1);
const shownNumber = (row: { id: string; number?: string }) => row.number ?? lastSegment(row.id);

/**
 * Finds a module's row for an id: the rows whose id it is or whose shown number it is, chapters and sub-chapters alike (`3.2` →
 * `3/3.2`, an own list's `3` → `k7f3`). `found` only when exactly one row has it, else `ambiguous` with all of them. So a number
 * never quietly picks another row than the student means: not a sub-chapter numbered 2 under chapter 1 when chapter 2 is meant,
 * and not a row whose id is the number when another row shows it. An own list copied from the central one keeps the central
 * numbers as ids, and a chapter inserted or moved later shows another number: after "1 Vorwort" went in front, the id "2" is
 * "3 Märkte" while "2 Einleitung" shows 2. A central list's ids are its numbers, so there it is just the id. No row: a
 * sub-chapter id of a chapter whose sub-chapters were left out is `left-out`, as is a number while any were. A number one shown
 * row has while sub-chapters were left out is `found`: the rows left out can't be asked.
 */
export function resolveChapterId(chapters: readonly AgentPlanChapter[], id: string): ChapterIdResolution {
  const matches = chapters.flatMap((chapter) =>
    [chapter, ...(chapter.parts ?? [])].filter((row) => row.id === id || shownNumber(row) === id).map((row) => row.id),
  );
  if (matches.length === 1) return { kind: "found", id: matches[0]! };
  if (matches.length > 1) return { kind: "ambiguous", ids: matches };
  const slash = id.indexOf("/");
  const leftOut =
    slash >= 0
      ? chapters.some((chapter) => chapter.id === id.slice(0, slash) && chapter.partsLeftOut)
      : chapters.some((chapter) => chapter.partsLeftOut);
  return leftOut ? { kind: "left-out" } : { kind: "unknown" };
}
