/** `kapitel.json` v1 modules → `ChapterList`, keyed for the student's ticks (`studyPlan/keys.ts`). */
import { chapterKey, partKey } from "../../studyPlan/keys";
import type { ChapterList } from "../../studyPlan/types";
import type { V1ChapterList } from "../schemas/chapters";

export function adaptChapterLists(entries: readonly V1ChapterList[]): ChapterList[] {
  return entries.map((entry) => ({
    moduleCode: entry.code,
    semester: entry.semester,
    source: entry.quelle ?? "",
    provisional: entry.vorlaeufig,
    pastExams: entry.altklausuren ?? null,
    chapters: entry.kapitel.map((chapter) => ({
      key: chapterKey(entry.code, entry.semester, chapter.nr),
      number: chapter.nr,
      title: chapter.titel,
      pages: chapter.seiten ?? null,
      slides: chapter.folien ?? null,
      url: chapter.url ?? null,
      lectureDate: chapter.vorlesung ?? null,
      interimTestDate: chapter.zwischentest ?? null,
      inPastExams: chapter.in_altklausuren ?? null,
      parts: (chapter.teile ?? []).map((part) => ({
        key: partKey(entry.code, entry.semester, chapter.nr, part.nr),
        number: part.nr,
        title: part.titel,
      })),
    })),
  }));
}
