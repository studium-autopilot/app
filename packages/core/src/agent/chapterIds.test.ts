import { describe, expect, it } from "vitest";
import { draftChapters, normalizeOwnList, ownChapterList, ownFromCentral, parseChapterText } from "../studyPlan/ownList";
import type { ChapterList } from "../studyPlan/types";
import { isAgentChapterId, parseChapterIds, resolveChapterId } from "./chapterIds";
import { agentChapterRows } from "./planRows";
import type { AgentPlanChapter } from "./types";

describe("chapter ids", () => {
  it("are a central number or an own list's id, alone or as chapter/sub-chapter, each part as the stored ids are", () => {
    for (const id of ["3", "3/3.2", "IV", "E", "2.3/2.3.1", "k7f3", "k7f3/p2x9", "abcdefghijkl", "abcdefghijkl/abcdefghijkl"]) {
      expect(isAgentChapterId(id), id).toBe(true);
    }
    for (const id of ["", "3/", "/3", "3/3.2/1", "abcdefghijklm", "Kapitel 3", "3,2", "ä", "3-2", 3, null]) {
      expect(isAgentChapterId(id), String(id)).toBe(false);
    }
  });

  it("are read from commas or spaces in any mix, each once in its order, and the first that isn't one is named", () => {
    expect(parseChapterIds("3, 3/3.1  4,k7f3\n3")).toEqual({ kind: "ok", ids: ["3", "3/3.1", "4", "k7f3"] });
    expect(parseChapterIds(" , ")).toEqual({ kind: "ok", ids: [] });
    expect(parseChapterIds("3, Kapitel/4/5, 6")).toEqual({ kind: "invalid", token: "Kapitel/4/5" });
    expect(parseChapterIds(`3 ${"x".repeat(80)}`)).toEqual({ kind: "invalid", token: "x".repeat(40) });
  });
});

const central: AgentPlanChapter[] = [
  { id: "2", title: "Nachfrage", parts: [{ id: "2/2.1", title: "Präferenzen" }, { id: "2/2.2", title: "Budget" }] },
  { id: "3", title: "Kosten", parts: [{ id: "3/3.1", title: "Fixkosten" }, { id: "3/3.2", title: "Grenzkosten" }] },
  { id: "4", title: "Märkte", partsLeftOut: 3 },
];
const own: AgentPlanChapter[] = [
  { id: "k7f3", number: "1", title: "Einführung", parts: [{ id: "k7f3/p2x9", number: "1.1", title: "Begriffe" }, { id: "k7f3/q8r1", number: "1", title: "Ziel" }] },
  { id: "m2n4", number: "2", title: "Methoden", parts: [{ id: "m2n4/s5t6", number: "2.1", title: "Modelle" }, { id: "m2n4/u7v8", number: "1", title: "Ziel" }] },
];

describe("resolveChapterId", () => {
  it("finds a chapter or sub-chapter by its exact id", () => {
    expect(resolveChapterId(central, "3")).toEqual({ kind: "found", id: "3" });
    expect(resolveChapterId(central, "3/3.2")).toEqual({ kind: "found", id: "3/3.2" });
    expect(resolveChapterId(own, "k7f3/p2x9")).toEqual({ kind: "found", id: "k7f3/p2x9" });
  });

  it("takes a sub-chapter's number for its id, then a chapter's number, as the student reads them", () => {
    expect(resolveChapterId(central, "3.2")).toEqual({ kind: "found", id: "3/3.2" });
    expect(resolveChapterId(own, "1.1")).toEqual({ kind: "found", id: "k7f3/p2x9" });
    expect(resolveChapterId(own, "2")).toEqual({ kind: "found", id: "m2n4" });
  });

  it("names the choices when several rows carry the number, a chapter and a sub-chapter alike", () => {
    expect(resolveChapterId(own, "1")).toEqual({ kind: "ambiguous", ids: ["k7f3", "k7f3/q8r1", "m2n4/u7v8"] });
    const twoParts = own.map((chapter) => ({ ...chapter, number: `${chapter.number}0` }));
    expect(resolveChapterId(twoParts, "1")).toEqual({ kind: "ambiguous", ids: ["k7f3/q8r1", "m2n4/u7v8"] });
  });

  it("never turns a chapter's number into a sub-chapter numbered the same in an own list as the student typed it", () => {
    const rowsOf = (lines: readonly string[]) => {
      let n = 0;
      const chapters = draftChapters([], parseChapterText(lines.join("\n")), () => `k${n++}`);
      const own = normalizeOwnList({ moduleCode: "E101", semester: "WS 2026/27", source: "", since: null, active: true, kept: false, chapters });
      const [rows] = agentChapterRows([ownChapterList(own!)], new Set());
      return rows && "chapterList" in rows ? rows.chapterList : [];
    };
    // Sub-chapters numbered 1, 2 under chapter 1: "2" is chapter 2 Märkte as much as the sub-chapter Überblick.
    const numbered = rowsOf(["1 Einleitung", "  1 Motivation", "  2 Überblick", "2 Märkte", "3 Steuern"]);
    expect(resolveChapterId(numbered, "2")).toEqual({ kind: "ambiguous", ids: ["k0/k2", "k3"] });
    expect(resolveChapterId(numbered, "3")).toEqual({ kind: "found", id: "k4" });
    // Headings without numbers count by place: "Teil A" is chapter 1, as its first sub-chapter is.
    const headed = rowsOf(["Teil A Grundlagen", "  1 Einleitung", "  2 Märkte", "Teil B Anwendungen", "  3 Steuern"]);
    expect(resolveChapterId(headed, "1")).toEqual({ kind: "ambiguous", ids: ["k0", "k0/k1"] });
    expect(resolveChapterId(headed, "2")).toEqual({ kind: "ambiguous", ids: ["k0/k2", "k3"] });
    expect(resolveChapterId(headed, "3")).toEqual({ kind: "found", id: "k3/k4" });
  });

  it("never takes an id when another row shows it as its number: a central list copied, then reordered or added to", () => {
    // "Kapitel bearbeiten" copies the central numbers as ids; a later edit moves the numbers the student sees away from them.
    const central: ChapterList = {
      moduleCode: "E101",
      semester: "WS 2026/27",
      source: "",
      provisional: false,
      pastExams: null,
      chapters: ["Einleitung", "Märkte", "Steuern"].map((title, i) => ({
        key: `E101:WS 2026/27:${i + 1}`,
        number: `${i + 1}`,
        title,
        pages: null,
        slides: null,
        url: null,
        lectureDate: null,
        interimTestDate: null,
        inPastExams: null,
        parts: [],
      })),
    };
    const edited = (lines: readonly string[]) => {
      let n = 0;
      const chapters = draftChapters(ownFromCentral(central), parseChapterText(lines.join("\n")), () => `k${n++}`);
      const own = normalizeOwnList({ moduleCode: "E101", semester: "WS 2026/27", source: "", since: null, active: true, kept: false, chapters });
      const [rows] = agentChapterRows([ownChapterList(own!)], new Set());
      return rows && "chapterList" in rows ? rows.chapterList : [];
    };
    const swapped = edited(["1 Einleitung", "2 Steuern", "3 Märkte"]);
    expect(swapped.map((row) => [row.id, row.number ?? row.id, row.title])).toEqual([["1", "1", "Einleitung"], ["3", "2", "Steuern"], ["2", "3", "Märkte"]]);
    expect(resolveChapterId(swapped, "2")).toEqual({ kind: "ambiguous", ids: ["3", "2"] });
    expect(resolveChapterId(swapped, "3")).toEqual({ kind: "ambiguous", ids: ["3", "2"] });
    expect(resolveChapterId(swapped, "1")).toEqual({ kind: "found", id: "1" });
    const inserted = edited(["1 Vorwort", "2 Einleitung", "3 Märkte", "4 Steuern"]);
    expect(inserted.map((row) => [row.id, row.number ?? row.id, row.title])).toEqual([
      ["k0", "1", "Vorwort"],
      ["1", "2", "Einleitung"],
      ["2", "3", "Märkte"],
      ["3", "4", "Steuern"],
    ]);
    expect(resolveChapterId(inserted, "1")).toEqual({ kind: "ambiguous", ids: ["k0", "1"] });
    expect(resolveChapterId(inserted, "2")).toEqual({ kind: "ambiguous", ids: ["1", "2"] });
    expect(resolveChapterId(inserted, "4")).toEqual({ kind: "found", id: "3" });
    expect(resolveChapterId(inserted, "k0")).toEqual({ kind: "found", id: "k0" });
  });

  it("says a sub-chapter may be among those left out, and else that it isn't there", () => {
    expect(resolveChapterId(central, "4/4.1")).toEqual({ kind: "left-out" });
    expect(resolveChapterId(central, "4.1")).toEqual({ kind: "left-out" });
    expect(resolveChapterId(central, "3/3.9")).toEqual({ kind: "unknown" });
    expect(resolveChapterId(central, "9/9.1")).toEqual({ kind: "unknown" });
    expect(resolveChapterId(own, "7")).toEqual({ kind: "unknown" });
  });
});
