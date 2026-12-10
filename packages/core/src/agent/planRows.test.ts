import { describe, expect, it } from "vitest";
import { AGENT_PLAN_ROW_LADDER, agentChapterRows, agentPlanSettings, fitChapterRows, type PlanRowsModule } from "./planRows";
import { AGENT_PLAN_MODULE_ROWS, AGENT_PLAN_ROWS, AGENT_PLAN_SEALED_BYTES, type AgentPlanChapter } from "./types";

/** A budget below the cap, for how the rows of later modules shrink. */
const BUDGET = 350;

const SEMESTER = "WS 2026/27";
const key = (moduleCode: string, id: string) => `${moduleCode}:${SEMESTER}:${id}`;

/** `chapters` chapters of `parts` sub-chapters each, numbered as the central lists are. */
function module(moduleCode: string, chapters: number, parts: number): PlanRowsModule {
  return {
    moduleCode,
    semester: SEMESTER,
    chapters: Array.from({ length: chapters }, (_, i) => ({
      key: key(moduleCode, `${i + 1}`),
      number: `${i + 1}`,
      title: `Kapitel ${i + 1}`,
      parts: Array.from({ length: parts }, (_, j) => ({ key: key(moduleCode, `${i + 1}/${i + 1}.${j + 1}`), number: `${i + 1}.${j + 1}`, title: `Teil ${j + 1}` })),
    })),
  };
}

const rowsOf = (list: readonly AgentPlanChapter[]) => list.reduce((sum, chapter) => sum + 1 + (chapter.parts?.length ?? 0), 0);
const listOf = (rows: ReturnType<typeof agentChapterRows>[number]) => ("chapterList" in rows ? rows.chapterList : null);

describe("agentChapterRows", () => {
  it("names each row by its key without module and semester, with its own tick and a title cut to 60 characters", () => {
    const e101: PlanRowsModule = {
      moduleCode: "E101",
      semester: SEMESTER,
      chapters: [
        {
          key: key("E101", "3"),
          number: "3",
          title: "Die Theorie der Unternehmung: Kosten, Produktion und Angebot im Wettbewerb",
          parts: [
            { key: key("E101", "3/3.1"), number: "3.1", title: "Fixkosten" },
            { key: key("E101", "3/3.2"), number: "3.2", title: "Grenzkosten" },
          ],
        },
        { key: key("E101", "4"), number: "4", title: "Märkte", parts: [] },
      ],
    };
    const [rows] = agentChapterRows([e101], new Set([key("E101", "3"), key("E101", "3/3.2")]));
    expect(rows).toEqual({
      chapterList: [
        {
          id: "3",
          title: "Die Theorie der Unternehmung: Kosten, Produktion und…",
          understood: true,
          parts: [{ id: "3/3.1", title: "Fixkosten" }, { id: "3/3.2", title: "Grenzkosten", understood: true }],
        },
        { id: "4", title: "Märkte" },
      ],
    });
  });

  it("gives an own list's rows the number the student sees, which its ids aren't", () => {
    const own: PlanRowsModule = {
      moduleCode: "B200",
      semester: SEMESTER,
      chapters: [{ key: key("B200", "k7f3"), number: "1", title: "Einführung", parts: [{ key: key("B200", "k7f3/p2x9"), number: "1.1", title: "Begriffe" }] }],
    };
    expect(agentChapterRows([own], new Set())).toEqual([
      { chapterList: [{ id: "k7f3", number: "1", title: "Einführung", parts: [{ id: "k7f3/p2x9", number: "1.1", title: "Begriffe" }] }] },
    ]);
  });

  it("leaves out a number the reader wouldn't take: an empty one, or one past 16 characters", () => {
    const numbered = (number: string): PlanRowsModule => ({
      moduleCode: "B200",
      semester: SEMESTER,
      chapters: [{ key: key("B200", "k7f3"), number, title: "Einführung", parts: [] }],
    });
    expect(agentChapterRows([numbered("")], new Set())).toEqual([{ chapterList: [{ id: "k7f3", title: "Einführung" }] }]);
    expect(agentChapterRows([numbered("x".repeat(17))], new Set())).toEqual([{ chapterList: [{ id: "k7f3", title: "Einführung" }] }]);
    expect(agentChapterRows([numbered("x".repeat(16))], new Set())).toEqual([{ chapterList: [{ id: "k7f3", number: "x".repeat(16), title: "Einführung" }] }]);
  });

  it("leaves out the sub-chapters of a module's last chapters past 200 rows, and says how many", () => {
    // 30 chapters of 7 sub-chapters: 240 rows, 40 too many, so the last 6 chapters (42 rows) lose theirs.
    const list = listOf(agentChapterRows([module("E101", 30, 7)], new Set())[0]!)!;
    expect(list).toHaveLength(30);
    expect(rowsOf(list)).toBe(AGENT_PLAN_MODULE_ROWS - 2);
    expect(list.slice(0, 24).every((chapter) => chapter.parts?.length === 7 && chapter.partsLeftOut === undefined)).toBe(true);
    expect(list.slice(24).every((chapter) => chapter.parts === undefined && chapter.partsLeftOut === 7)).toBe(true);
  });

  it("past 800 rows in all by default gives the next modules chapters only while they fit, then no rows", () => {
    expect(AGENT_PLAN_ROWS).toBe(800);
    // Four of 190 rows (760), then 38 chapters in the 40 left, then one chapter in the last 2, then nothing.
    const modules = [...["A", "B", "C", "D", "E"].map((code) => module(code, 38, 4)), module("F", 1, 0)];
    const rows = agentChapterRows(modules, new Set());
    expect(rows.slice(0, 4).map((r) => rowsOf(listOf(r)!))).toEqual([190, 190, 190, 190]);
    const fifth = listOf(rows[4]!)!;
    expect([fifth.length, rowsOf(fifth), fifth.every((chapter) => chapter.partsLeftOut === 4)]).toEqual([38, 38, true]);
    expect(rows[5]).toEqual({ chapterList: [{ id: "1", title: "Kapitel 1" }] });
    expect(agentChapterRows([...modules.slice(0, 5), module("G", 3, 0)], new Set())[5]).toEqual({ chaptersLeftOut: true });
  });

  it("keeps to the budget it is given, a rung of the ladder, never past 800", () => {
    const modules = [...["A", "B", "C", "D", "E"].map((code) => module(code, 38, 4)), module("F", 1, 0)];
    const total = (budget?: number) => agentChapterRows(modules, new Set(), budget).reduce((sum, r) => sum + rowsOf(listOf(r) ?? []), 0);
    expect([total(), total(BUDGET), total(100), total(5000)]).toEqual([799, 349, 99, 799]);
    expect(agentChapterRows(modules, new Set(), 0).every((r) => "chaptersLeftOut" in r)).toBe(true);
    expect(agentChapterRows(modules, new Set(), -3)).toEqual(agentChapterRows(modules, new Set(), 0));
  });

  it("past a budget of 350 rows gives the next modules fewer sub-chapters, then chapters only, then no rows", () => {
    // 190 rows, then 160 left for 38 chapters of 4: the last 8 lose theirs (158 rows); then 2 left for one chapter alone, then
    // nothing. After 190 and 120 rows, 40 chapters of 4 get the 40 rows left: chapters only. A chapter without sub-chapters
    // never gets `partsLeftOut`.
    const modules = [module("A", 38, 4), module("B", 38, 4), module("F", 1, 0)];
    const rows = agentChapterRows(modules, new Set(), BUDGET);
    expect(rowsOf(listOf(rows[0]!)!)).toBe(190);
    const second = listOf(rows[1]!)!;
    expect([second.length, rowsOf(second), second.filter((chapter) => chapter.partsLeftOut === 4).length]).toEqual([38, 158, 8]);
    expect(rows[2]).toEqual({ chapterList: [{ id: "1", title: "Kapitel 1" }] });
    expect(agentChapterRows([...modules.slice(0, 2), module("G", 3, 0)], new Set(), BUDGET)[2]).toEqual({ chaptersLeftOut: true });
    const chaptersOnly = listOf(agentChapterRows([module("A", 38, 4), module("B", 24, 4), module("C", 40, 4)], new Set(), BUDGET)[2]!)!;
    expect([chaptersOnly.length, rowsOf(chaptersOnly), chaptersOnly.every((chapter) => chapter.partsLeftOut === 4)]).toEqual([40, 40, true]);
    expect(rows.reduce((sum, r) => sum + rowsOf(listOf(r) ?? []), 0)).toBeLessThanOrEqual(BUDGET);
  });

  it("gives a module more chapters than its rows allow, or a key it can't name back, no rows rather than a list with holes", () => {
    expect(agentChapterRows([module("E101", AGENT_PLAN_MODULE_ROWS + 1, 0)], new Set())).toEqual([{ chaptersLeftOut: true }]);
    const foreign = module("E101", 2, 1);
    const broken = { ...foreign, chapters: [foreign.chapters[0]!, { ...foreign.chapters[1]!, parts: [{ key: key("S100", "2/2.1"), number: "2.1", title: "Teil" }] }] };
    expect(agentChapterRows([broken, module("S100", 1, 0)], new Set())).toEqual([{ chaptersLeftOut: true }, { chapterList: [{ id: "1", title: "Kapitel 1" }] }]);
    const badId = { ...foreign, chapters: [{ ...foreign.chapters[0]!, key: key("E101", "Kapitel 1") }] };
    expect(agentChapterRows([badId], new Set())).toEqual([{ chaptersLeftOut: true }]);
  });
});

describe("agentPlanSettings", () => {
  it("names the student's share, else none, and the share in effect from it or the target grade", () => {
    expect(agentPlanSettings(60, 3.0)).toEqual({ share: 60, used: 60 });
    expect(agentPlanSettings(null, 1.3)).toEqual({ share: null, used: 60 });
    expect(agentPlanSettings(null, 2.0)).toEqual({ share: null, used: 70 });
    expect(agentPlanSettings(75, null)).toEqual({ share: null, used: 70 });
  });
});

describe("fitChapterRows", () => {
  /** A stand-in for sealing: `sizes[rows]` bytes for a build with that budget, 1 byte for one not listed. */
  const ladder = (sizes: Record<number, number>) => {
    const built: number[] = [];
    const fit = fitChapterRows(
      (rows) => {
        built.push(rows);
        return rows;
      },
      async (rows) => new Uint8Array(sizes[rows] ?? 1),
    );
    return { built, fit };
  };
  const over = AGENT_PLAN_SEALED_BYTES + 1;

  it("climbs down 800, 400, 200, 100, 50, none", () => {
    expect(AGENT_PLAN_ROW_LADDER).toEqual([800, 400, 200, 100, 50, 0]);
  });

  it("takes the largest rung that seals to at most 59,000 bytes", async () => {
    const roomy = ladder({ 800: AGENT_PLAN_SEALED_BYTES });
    expect(await roomy.fit).toMatchObject({ rows: 800, built: 800 });
    expect(roomy.built).toEqual([800]);
    const full = ladder({ 800: over, 400: 58_000 });
    expect(await full.fit).toMatchObject({ rows: 400, built: 400 });
    expect((await full.fit).sealed.length).toBe(58_000);
    expect(full.built).toEqual([800, 400]);
    const fuller = ladder({ 800: over, 400: over, 200: over, 100: 57_000 });
    expect(await fuller.fit).toMatchObject({ rows: 100 });
    expect(fuller.built).toEqual([800, 400, 200, 100]);
  });

  it("ends without rows, whatever that seals to: nothing more can go", async () => {
    const tight = ladder({ 800: 70_000, 400: 66_000, 200: 63_000, 100: 61_000, 50: 60_000, 0: 59_500 });
    expect(await tight.fit).toMatchObject({ rows: 0, built: 0 });
    expect(tight.built).toEqual([800, 400, 200, 100, 50, 0]);
  });
});
