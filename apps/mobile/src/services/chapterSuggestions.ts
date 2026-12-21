/**
 * Suggestions for an own chapter list (No. 16) from what the device has of a module: its PDFs (the first slide sets' first pages
 * from the search index, for a contents page; every PDF's page count), the tables on its ILIAS course pages and its ILIAS
 * sessions. Core reads them (`suggestChapterLists`); nothing is fetched.
 */
import {
  slideSetNumber,
  suggestChapterLists,
  type ListSuggestion,
  type ModuleCode,
  type ChapterSources,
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
  documents: DocumentsSnapshot,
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

export async function chapterSuggestions(rt: Runtime, moduleCode: ModuleCode): Promise<ListSuggestion[]> {
  const { pdfs, tables, sessions } = moduleSources(rt.docs.snapshot, moduleCode);
  const contents = await Promise.all(
    pdfs
      .slice(0, CONTENTS_FILES)
      .map(async (file) => ({ title: file.title, pages: await rt.docs.search.firstPages(file.id, CONTENTS_PAGES) })),
  );
  const files = await Promise.all(
    pdfs.map(async (file) => ({ title: file.title, pages: await rt.docs.search.pageCount(file.id) })),
  );
  return suggestChapterLists({ contents, tables, files, sessions });
}
