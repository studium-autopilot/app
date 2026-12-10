import { describe, expect, it } from "vitest";
import { openSearchIndex } from "../data/searchIndex";
import { openNodeDb } from "../data/testing/nodeDb";
import type { CoursePage, DocumentsSnapshot, FileRow, FolderContents, FolderRow } from "../state/documents";
import { chapterSuggestions, moduleSources } from "./chapterSuggestions";
import type { Runtime } from "./runtime";

// An invented module X200: a folder with slide sets and an exercise sheet, a session folder below it, a course page with a week
// table; and another module's folder that must stay out.
const folder = (id: string, moduleCode: string | null, session: FolderRow["session"] = null) => ({ id, title: id, moduleCode, session }) as FolderRow;
const file = (id: string, title: string, extension = "pdf") => ({ id, title, extension, removedInIlias: false }) as FileRow;

const contents: Record<string, Partial<FolderContents>> = {
  x200: {
    folders: [folder("vorlesung", "X200"), folder("sitzung-1", "X200", { date: "2026-10-12", startMinute: null, endMinute: null, endDate: null, topic: "Sitzung 1: Vektoren" })],
    files: [file("f2", "Folien 02 Märkte"), file("f1", "Folien 01 Einführung"), file("u1", "Übungsblatt 1"), file("d1", "Literatur", "docx")],
  },
  vorlesung: { folders: [], files: [file("f3", "Folien 03 Kosten")] },
  "sitzung-1": { folders: [], files: [] },
  y100: { folders: [], files: [file("y1", "Folien 01 Anderes")] },
};

const documents = {
  modules: [folder("x200", "X200"), folder("y100", "Y100")],
  coursePages: [
    {
      folderId: "x200",
      moduleCode: "X200",
      blocks: [{ kind: "box", blocks: [{ kind: "table", rows: [[["Woche"], ["Thema"]], [["1"], ["Vektoren", null]], [["2"], ["Matrizen"]], [["3"], ["Determinanten"]]] }] }],
    } as unknown as CoursePage,
  ],
  folder: (id: string) => (contents[id] ? ({ folders: [], files: [], ...contents[id] } as FolderContents) : null),
} as unknown as DocumentsSnapshot;

describe("a module's sources for chapter suggestions", () => {
  it("collects its PDFs (slide sets by number first), sessions and course-page tables, nothing of other modules", () => {
    const sources = moduleSources(documents, "X200");
    expect(sources.pdfs.map((f) => f.id)).toEqual(["f1", "f2", "f3", "u1"]);
    expect(sources.sessions).toEqual([{ date: "2026-10-12", topic: "Sitzung 1: Vektoren" }]);
    expect(sources.tables).toEqual([
      [
        ["Woche", "Thema"],
        ["1", "Vektoren"],
        ["2", "Matrizen"],
        ["3", "Determinanten"],
      ],
    ]);
  });

  it("finds a contents page in the indexed text first, then the week table, then the slide sets with their pages", async () => {
    const search = await openSearchIndex(openNodeDb());
    await search.put("f1", "a", ["Einführung", "Gliederung\n1. Einführung\n2. Märkte\n3. Kosten\n4. Staat"]);
    await search.put("f2", "b", Array.from({ length: 30 }, () => "Märkte"));
    const found = await chapterSuggestions({ documents, search } as unknown as Runtime, "X200");
    expect(found.map((s) => [s.source, s.chapters.length])).toEqual([
      ["aus Folien 01 Einführung, S. 2", 4],
      ["aus der Wochentabelle in ILIAS", 3],
      ["aus den Foliensätzen", 3],
    ]);
    expect(found[2]?.chapters.map((c) => c.pages)).toEqual([2, 30, null]);
  });
});
