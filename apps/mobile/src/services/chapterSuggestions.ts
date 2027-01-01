/**
 * Suggestions for an own chapter list (No. 16) from what the device has of a module: its PDFs (the first slide sets' first pages
 * from the search index, for a contents page; every PDF's page count), the tables on its ILIAS course pages, its ILIAS sessions
 * and the weeks it has lectures in. Core reads them (`suggestChapterLists`); nothing is fetched.
 */
import {
  addDays,
  berlinToday,
  mondayOf,
  semesterDates,
  semesterOfDate,
  slideSetNumber,
  suggestChapterLists,
  type ListSuggestion,
  type ModuleCode,
  type ChapterSources,
  type IsoDate,
  type StudyData,
  type Timetable,
} from "@studium-autopilot/core";
import type { PageBlock } from "@studium-autopilot/uni";
import type { DocumentsSnapshot, FileRow } from "../state/documents";
import type { Runtime } from "./runtime";

/** Slide sets read for a contents page, and pages of each. */
const CONTENTS_FILES = 4;
const CONTENTS_PAGES = 8;
const MAX_DEPTH = 4;

/** A table's rows as text: each cell's lines joined, a cut-out password left out. */
function tablesOf(blocks: readonly PageBlock[]): (readonly (readonly string[])[])[] {
  return blocks.flatMap((block): (readonly (readonly string[])[])[] => {
    if (block.kind === "box") return tablesOf(block.blocks);
    if (block.kind !== "table") return [];
    return [block.rows.map((row) => row.map((cell) => cell.filter((line): line is string => line !== null).join(" ")))];
  });
}

/** A module's PDFs (earliest slide sets first), its sessions and the tables on its course pages. */
export function moduleSources(
  documents: Pick<DocumentsSnapshot, "modules" | "folder" | "coursePages">,
  moduleCode: ModuleCode,
): { pdfs: FileRow[]; tables: ChapterSources["tables"]; sessions: ChapterSources["sessions"] } {
  const files: FileRow[] = [];
  const sessions: { date: string; topic: string }[] = [];
  const seen = new Set<string>();
  const walk = (id: string, depth: number) => {
    const contents = documents.folder(id);
    if (!contents || seen.has(id)) return;
    seen.add(id);
    files.push(...contents.files);
    for (const folder of contents.folders) {
      if (folder.session) sessions.push({ date: folder.session.date, topic: folder.session.topic });
      if (depth < MAX_DEPTH) walk(folder.id, depth + 1);
    }
  };
  for (const top of documents.modules) if (top.moduleCode === moduleCode) walk(top.id, 0);
  const pdfs = files
    .filter((file) => file.extension.toLowerCase() === "pdf" && !file.removedInIlias)
    .map((file, i) => ({ file, i, number: slideSetNumber(file.title) }))
    .sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.i - b.i)
    .map(({ file }) => file);
  const tables = documents.coursePages
    .filter((page) => page.moduleCode === moduleCode)
    .flatMap((page) => tablesOf(page.blocks));
  return { pdfs, tables, sessions };
}

/** The days of the module's lectures this semester; without any in the timetable, each lecture week's Monday outside breaks. */
export function lectureDays(
  { study, timetable }: { study: Pick<StudyData, "calendar">; timetable: Pick<Timetable, "series" | "sessions"> },
  moduleCode: ModuleCode,
  today: IsoDate,
): IsoDate[] {
  const semester = semesterOfDate(today);
  const lectures = new Set(
    timetable.series
      .filter((s) => s.moduleCode === moduleCode && s.semester === semester && s.kind === "lecture")
      .map((s) => s.id),
  );
  const days = timetable.sessions
    .filter((session) => lectures.has(session.seriesId) && session.status !== "cancelled")
    .map((session) => session.date);
  if (days.length) return days;
  const { lectureStart, lectureEnd, breaks } = semesterDates(study.calendar, semester);
  const weeks: IsoDate[] = [];
  for (let monday = mondayOf(lectureStart); lectureEnd && monday <= lectureEnd; monday = addDays(monday, 7))
    if (!breaks.some((b) => b.start <= monday && addDays(monday, 4) <= b.end)) weeks.push(monday);
  return weeks;
}

/** What of the runtime the suggestions read. */
interface SuggestionSources {
  docs: {
    snapshot: Parameters<typeof moduleSources>[0];
    search: Pick<Runtime["docs"]["search"], "firstPages" | "pageCount">;
  };
  deps: Pick<Runtime["deps"], "clock">;
}

/**
 * The search index is a cache: a document it can't read counts as one it doesn't hold, so the module keeps what the rest gives, at
 * the least its lecture weeks, and the other modules of the Lernplan's setup keep theirs.
 */
export async function chapterSuggestions(
  rt: SuggestionSources,
  view: Parameters<typeof lectureDays>[0],
  moduleCode: ModuleCode,
): Promise<ListSuggestion[]> {
  const { search, snapshot } = rt.docs;
  const { pdfs, tables, sessions } = moduleSources(snapshot, moduleCode);
  const contents = await Promise.all(
    pdfs.slice(0, CONTENTS_FILES).map(async (file) => ({
      title: file.title,
      pages: await search.firstPages(file.id, CONTENTS_PAGES).catch(() => []),
    })),
  );
  const files = await Promise.all(
    pdfs.map(async (file) => ({ title: file.title, pages: await search.pageCount(file.id).catch(() => null) })),
  );
  const lectures = lectureDays(view, moduleCode, berlinToday(rt.deps.clock));
  return suggestChapterLists({ contents, tables, files, sessions, lectures });
}
