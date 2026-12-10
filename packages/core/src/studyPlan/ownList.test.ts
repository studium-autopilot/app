import { describe, expect, it } from "vitest";
import { readCentralFile } from "../central/read";
import { buildModulePlan } from "./modulePlan";
import {
  chapterText,
  draftChapters,
  draftMinutes,
  normalizeOwnList,
  ownChapterList,
  ownFromCentral,
  parseChapterText,
  planLists,
  type OwnChapter,
  type OwnList,
} from "./ownList";
import type { ChapterList } from "./types";

/** Ids as a device would make them, but predictable: "k001", "k002", … */
const ids = () => {
  let n = 0;
  return () => `k${String(++n).padStart(3, "0")}`;
};

const central = (): ChapterList => {
  const r = readCentralFile(
    "kapitel.json",
    {
      schema: 1,
      module: [
        {
          code: "X200",
          semester: "WS 2026/27",
          quelle: "Folien 00, S. 2",
          kapitel: [
            { nr: "1", titel: "Grundlagen", seiten: 20, teile: [{ nr: "1.1", titel: "Begriffe" }] },
            { nr: "2", titel: "Märkte", seiten: 30 },
          ],
        },
      ],
    },
    () => true,
  );
  if (!r.ok || !r.data[0]) throw new Error("fixture");
  return r.data[0];
};

const own = (chapters: OwnChapter[], over: Partial<OwnList> = {}): OwnList => ({
  moduleCode: "X200",
  semester: "WS 2026/27",
  chapters,
  source: "",
  since: "2026-11-09",
  active: true,
  kept: false,
  ...over,
});

describe("chapter text", () => {
  it("reads a line per chapter, sub-chapters indented or numbered under it, pages and minutes at the end", () => {
    const text = [
      "1 Einführung · 28 S.",
      "  Motivation",
      "2. Märkte und Preise (90 Min.)",
      "2.1 Angebot",
      "2.2. Nachfrage",
      "",
      "- Wettbewerb, 1,5 Std.",
      "Kapitel IV Staat",
      "3",
    ].join("\n");
    expect(parseChapterText(text)).toEqual([
      { number: "1", title: "Einführung", pages: 28, minutes: null, parts: [{ number: null, title: "Motivation" }] },
      {
        number: "2",
        title: "Märkte und Preise",
        pages: null,
        minutes: 90,
        parts: [
          { number: "2.1", title: "Angebot" },
          { number: "2.2", title: "Nachfrage" },
        ],
      },
      { number: null, title: "Wettbewerb", pages: null, minutes: 90, parts: [] },
      { number: "IV", title: "Staat", pages: null, minutes: null, parts: [] },
    ]);
  });

  it("drops a contents page's page numbers and keeps titles that only look like numbers", () => {
    expect(parseChapterText("1 Einleitung ........ 3\n2 Geld und Kredit      17\nCV erstellen\n2026 im Rückblick").map((c) => [c.number, c.title])).toEqual([
      ["1", "Einleitung"],
      ["2", "Geld und Kredit"],
      [null, "CV erstellen"],
      [null, "2026 im Rückblick"],
    ]);
  });

  it("makes a numbered line a chapter when it isn't under the chapter above, and an indented first line a chapter", () => {
    expect(parseChapterText("  1.1 Begriffe\n2.3 Preise").map((c) => [c.number, c.parts.length])).toEqual([
      ["1.1", 0],
      ["2.3", 0],
    ]);
  });

  it("counts sub-chapters' pages and minutes for a chapter that has none", () => {
    const [chapter] = parseChapterText("1 Grundlagen\n  1.1 Begriffe · 10 S.\n  1.2 Modelle · 6 S.");
    expect(chapter?.pages).toBe(16);
  });

  it("writes what it reads back", () => {
    const drafts = parseChapterText("1 Einführung · 28 S.\n  1.1 Motivation\nWettbewerb · 12 S. · 60 Min.");
    expect(chapterText(drafts)).toBe("1 Einführung · 28 S.\n  1.1 Motivation\nWettbewerb · 12 S. · 60 Min.");
    expect(parseChapterText(chapterText(drafts))).toEqual(drafts);
  });

  it("times a chapter by the student's minutes, else 2 min per page, else per sub-chapter, else 45 min", () => {
    expect(draftMinutes({ pages: 28, minutes: 90, parts: [] })).toBe(90);
    expect(draftMinutes({ pages: 28, minutes: null, parts: [] })).toBe(55);
    expect(draftMinutes({ pages: null, minutes: null, parts: [] })).toBe(45);
  });
});

describe("ids that keep ticks", () => {
  const first = draftChapters([], parseChapterText("1 Einführung\n  1.1 Motivation\n  1.2 Ziele\n2 Märkte\n3 Kosten"), ids());

  it("gives new chapters new ids that begin with a small letter", () => {
    expect(first.map((c) => c.id)).toEqual(["k001", "k004", "k005"]);
    expect(first[0]?.parts.map((p) => p.id)).toEqual(["k002", "k003"]);
  });

  it("keeps a chapter's id through renumbering and reordering, and a line renamed in its place; a new line gets a new id", () => {
    const moved = draftChapters(first, parseChapterText("1 Kosten\n2 Einführung\n  Motivation\n  Ziele und Plan\n3 Märkte"), ids());
    expect(moved.map((c) => c.id)).toEqual(["k005", "k001", "k004"]);
    // "Ziele" renamed in its place keeps its id; sub-chapters keep theirs within their chapter.
    expect(moved[1]?.parts.map((p) => p.id)).toEqual(["k002", "k003"]);
    const renamed = draftChapters(first, parseChapterText("Einführung\nMärkte im Wettbewerb\nKosten\nStaat"), () => "n001");
    expect(renamed.map((c) => [c.title, c.id])).toEqual([
      ["Einführung", "k001"],
      ["Märkte im Wettbewerb", "k004"],
      ["Kosten", "k005"],
      ["Staat", "n001"],
    ]);
  });

  it("makes ids unique whatever the source gives", () => {
    const next = draftChapters([], parseChapterText("A\nB\nC"), () => "n001");
    expect(new Set(next.map((c) => c.id)).size).toBe(3);
  });

  it("never gives a removed chapter's id to a new one", () => {
    let n = 0;
    const reused = ["k004", "k005", "z001"];
    const next = draftChapters(first, parseChapterText("Einführung\nStaat\nSteuern\nSchulden"), () => reused[n++] ?? `y${n}`);
    // "Staat" took the place of "Märkte" (renamed in place); "Steuern" of "Kosten"; "Schulden" can't have k004 or k005.
    expect(next.map((c) => c.id)).toEqual(["k001", "k004", "k005", "z001"]);
  });

  it("copies a central list with its numbers as ids, so its keys and ticks are the central ones", () => {
    const list = central();
    const copy = ownChapterList(own(ownFromCentral(list)));
    expect(copy.chapters.map((c) => c.key)).toEqual(list.chapters.map((c) => c.key));
    expect(copy.chapters[0]?.parts[0]?.key).toBe(list.chapters[0]?.parts[0]?.key);
  });
});

describe("one list per module and semester", () => {
  it("uses the active own list instead of the central one, an inactive one not at all", () => {
    const mine = own([{ id: "k001", number: null, title: "Eigenes", pages: null, minutes: null, parts: [{ id: "k002", number: null, title: "Teil" }] }]);
    const lists = planLists([central()], [mine]);
    expect(lists).toHaveLength(1);
    expect(lists[0]?.own).toBe(true);
    expect(lists[0]?.chapters[0]).toMatchObject({ key: "X200:WS 2026/27:k001", number: "1", title: "Eigenes" });
    expect(lists[0]?.chapters[0]?.parts[0]).toMatchObject({ key: "X200:WS 2026/27:k001/k002", number: "1.1" });
    expect(planLists([central()], [{ ...mine, active: false }])[0]?.own).toBeUndefined();
    expect(planLists([], [{ ...mine, moduleCode: "Y100" }]).map((l) => l.moduleCode)).toEqual(["Y100"]);
  });

  it("plans an own list from its week, every chapter there, by the student's minutes", () => {
    const list = ownChapterList(
      own([
        { id: "k001", number: null, title: "Eins", pages: null, minutes: 120, parts: [] },
        { id: "k002", number: null, title: "Zwei", pages: 30, minutes: null, parts: [] },
      ]),
    );
    const plan = buildModulePlan({
      list,
      done: new Set(),
      lectureStart: "2026-10-12",
      lectureEnd: "2027-02-05",
      since: list.since ?? null,
      exam: "2027-02-15",
      share: 0.7,
      preLearn: true,
      timePerChapter: false,
      breaks: [],
      daysOff: [],
      today: "2026-11-10",
    });
    expect(plan.minutes).toEqual([120, 60]);
    expect(plan.weights).toEqual([120, 60]);
    expect(plan.available).toEqual([true, true]);
    // Nothing is due before the week the list was made.
    expect(plan.due.every((d) => d >= "2026-11-15")).toBe(true);
    expect(plan.status.kind).not.toBe("behind");
  });
});

describe("a stored own list", () => {
  it("reads field by field, leaving out a damaged chapter and taking defaults", () => {
    expect(
      normalizeOwnList({
        moduleCode: "X200",
        semester: "WS 2026/27",
        chapters: [
          { id: "k001", number: "1", title: " Grundlagen ", pages: 12, minutes: -5, parts: [{ id: "k002", title: "Begriffe" }, { id: "k002", title: "doppelt" }] },
          { id: "bad id!", title: "kaputt" },
          { id: "k003", title: "" },
        ],
      }),
    ).toEqual({
      moduleCode: "X200",
      semester: "WS 2026/27",
      chapters: [{ id: "k001", number: "1", title: "Grundlagen", pages: 12, minutes: null, parts: [{ id: "k002", number: null, title: "Begriffe" }] }],
      source: "",
      since: null,
      active: true,
      kept: false,
    });
  });

  it("is none without a module, a semester or a chapter", () => {
    expect(normalizeOwnList({ moduleCode: "x", semester: "WS 2026/27", chapters: [{ id: "k001", title: "A" }] })).toBeNull();
    expect(normalizeOwnList({ moduleCode: "X200", semester: "Winter", chapters: [{ id: "k001", title: "A" }] })).toBeNull();
    expect(normalizeOwnList({ moduleCode: "X200", semester: "WS 2026/27", chapters: [] })).toBeNull();
  });
});
