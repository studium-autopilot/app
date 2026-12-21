/**
 * Keys of chapters and sub-chapters; the student's ticks are stored under them. Within a module and semester the contract never
 * changes or reuses a chapter's number (`daten-v1.md`, `nr`), and the export keeps a renumbered module at its published state, so
 * the number is the identity and a corrected title keeps its tick.
 * The semester belongs to the key because numbers are stable only within one: a retaken module starts unticked. Sub-chapter
 * numbers repeat across chapters, so a sub-chapter's key contains its chapter's.
 */
import type { ChapterKey } from "./types";

export function chapterKey(moduleCode: string, semester: string, number: string): ChapterKey {
  return `${moduleCode}:${semester}:${number}`;
}

export function partKey(moduleCode: string, semester: string, chapterNumber: string, number: string): ChapterKey {
  return `${chapterKey(moduleCode, semester, chapterNumber)}/${number}`;
}

/**
 * One part of a chapter id (the key after `<module>:<semester>:`): a central number (`daten-v1.md`, `nr`) or an own list's id
 * (`ownList.ts`). The one grammar for both, so every stored id can be named back to the app.
 */
const ID_SEGMENT = /^[0-9A-Za-z.]{1,12}$/;

export const isChapterIdSegment = (value: unknown): value is string =>
  typeof value === "string" && ID_SEGMENT.test(value);

/** A chapter's (`3`) or sub-chapter's (`3/3.2`) id: its key without the module and semester; null for a key of another list. */
export function chapterIdOf(moduleCode: string, semester: string, key: ChapterKey): string | null {
  const prefix = chapterKey(moduleCode, semester, "");
  return key.startsWith(prefix) && key.length > prefix.length ? key.slice(prefix.length) : null;
}
