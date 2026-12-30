/**
 * A chapter list an assistant made for a module that has none, as a change in the plan inbox carries it (`planChange.ts`): the
 * chapters as the student would type them in the app, a line each (`parseChapterText`), which of them, from the first, the
 * student has understood, and where they come from. Ids are the app's to give, so none travel. The app takes it only where the
 * module still has no list: an assistant never replaces chapters.
 */
import {
  isSemesterName,
  isStoredModuleCode,
  MAX_OWN_CHAPTERS,
  MAX_OWN_PARTS,
  MAX_SOURCE,
  parseChapterText,
  utf8Length,
  type DraftChapter,
  type ModuleCode,
  type SemesterName,
} from "@studium-autopilot/core";

/** 40 chapters with a few sub-chapters each fit well; the change stays far below what one may weigh (`CARD_QUEUE.each`). */
export const MAX_CHAPTER_TEXT_BYTES = 12_000;

export interface ChapterListChange {
  module: ModuleCode;
  semester: SemesterName;
  text: string;
  /** The first so many chapters are understood; absent for none. */
  understood?: number;
  /** "Folien 00, S. 4"; absent when the assistant named none. */
  source?: string;
}

/** Whether the app can keep `chapters`: at least one, and no more than an own list holds, which would drop the rest in silence. */
export const fitsOwnList = (chapters: readonly DraftChapter[]): boolean =>
  chapters.length > 0 &&
  chapters.length <= MAX_OWN_CHAPTERS &&
  chapters.every((chapter) => chapter.parts.length <= MAX_OWN_PARTS);

const KNOWN = ["module", "semester", "text", "understood", "source"];

/** The list, rebuilt field by field, or null when it isn't one the server makes. */
export function readChapterList(value: unknown): ChapterListChange | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).some((key) => !KNOWN.includes(key))) return null;
  const { module, semester, text, understood, source } = raw;
  if (!isStoredModuleCode(module) || !isSemesterName(semester)) return null;
  if (typeof text !== "string" || utf8Length(text) > MAX_CHAPTER_TEXT_BYTES) return null;
  const chapters = parseChapterText(text);
  if (!fitsOwnList(chapters)) return null;
  const counted = typeof understood === "number" && Number.isInteger(understood) && understood > 0;
  if (understood !== undefined && (!counted || understood > chapters.length)) return null;
  if (source !== undefined && (typeof source !== "string" || !source.trim() || source.length > MAX_SOURCE)) return null;
  return {
    module,
    semester,
    text,
    ...(counted ? { understood } : {}),
    ...(typeof source === "string" ? { source } : {}),
  };
}
