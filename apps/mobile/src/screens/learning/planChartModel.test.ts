import { describe, expect, it } from "vitest";
import { chapterCounts, heldToday, restLine, restOfWeek, standing, understoodOf } from "./planChartModel";
import { chapterMeta, planSections } from "./modulePlanModel";
import { MONDAY, SUNDAY, testChapter, testChart, testModule, testPick } from "./planTesting";

const ticked = testChapter("S100", "2", SUNDAY, { share: 1 });
const s100 = testModule("S100", [ticked, testChapter("S100", "3", "2026-11-29")]);
const b180 = testModule("B180", [testChapter("B180", "III", SUNDAY), testChapter("B180", "IV", "2026-12-06")]);
const modules = [b180, s100];
const chart = testChart(modules);
const numbers = (rows: ReturnType<typeof restOfWeek>) =>
  rows.map((r) => modules.find((m) => m.moduleCode === r.moduleCode)!.chapters[r.chapter]!.number);

describe("the week's planned chapters", () => {
  it("stand in the order of their dates across modules", () => {
    expect(numbers(restOfWeek(modules, chart, []))).toEqual(["III", "2", "3", "IV"]);
  });

  it("are counted as what is still to do, said so beside a ticked row", () => {
    const rows = [...s100.chapters, ...b180.chapters].map((chapter) => ({ chapter }));
    expect(restLine(rows, 0).text).toBe("noch 3 Kapitel · 3 Std.");
    expect(restLine(rows.slice(1), 0).text).toBe("3 Kapitel · 3 Std.");
    expect(restLine(rows.slice(0, 1), 0)).toEqual({ text: "geschafft", done: true });
  });

  it("never read done while today's open row holds one, also one due after Sunday", () => {
    const later = testPick("S100", s100.chapters[1]!, 0.5);
    expect(heldToday(modules, chart, { today: [later], done: [] }).due).toBe(1);
    expect(heldToday(modules, chart, { today: [], done: [later] }).due).toBe(0);
  });
});

describe("a module planned by the weeks of its lecture", () => {
  const held = testChapter("E210", "6", "2026-11-29", { lecture: MONDAY });
  const next = testChapter("E210", "7", "2026-12-06", { lecture: "2026-11-23" });
  const e210 = testModule("E210", [
    testChapter("E210", "5", "2026-11-15", { share: 1, lecture: "2026-11-09" }),
    held,
    next,
  ]);

  it("has no lecture in a week before it takes place", () => {
    const rows = restOfWeek([e210], testChart([e210]), []);
    expect(rows.map((r) => e210.chapters[r.chapter]!.title)).toContain("Vorlesung ab 16.11.");
    expect(rows.map((r) => e210.chapters[r.chapter]!.title)).not.toContain("Vorlesung ab 23.11.");
  });

  it("has none either that the exam makes due before it takes place", () => {
    const capped = testModule("E210", [testChapter("E210", "7", SUNDAY, { lecture: "2026-11-23" })]);
    expect(restOfWeek([capped], testChart([capped]), [])).toEqual([]);
  });

  it("calls known only what the plan does, not every understood chapter due in no week", () => {
    const late = testChapter("E210", "9", "2027-01-24", { share: 1, lecture: "2027-01-11" });
    const kinds = (module: typeof e210) => planSections(module, MONDAY, false).map((section) => section.kind);
    expect(kinds(testModule("E210", [late]))).not.toContain("known");
    expect(kinds(testModule("E210", [{ ...late, known: true }]))).toContain("known");
  });

  it("misses no slides of a lecture still to come, as a chapter does", () => {
    const flags = { ...next.flags, notAvailable: true };
    expect(chapterMeta({ ...next, flags }, MONDAY)).toBe("1 Std.");
    expect(chapterMeta({ ...next, title: "Oligopol", flags }, MONDAY)).toBe("1 Std. · Folien fehlen noch");
  });

  it("is counted in weeks", () => {
    expect(understoodOf(chapterCounts(e210.chapters))).toBe("1 von 3 Wochen verstanden");
    expect(understoodOf(chapterCounts(s100.chapters))).toBe("1 von 2 Kapiteln verstanden");
  });
});

describe("the headline's line", () => {
  it("names Sunday for what is due by then, not the week, which also plans later chapters", () => {
    expect(standing(modules, chart, MONDAY).lead).toBe("noch 1 Kapitel bis So 22.11.");
    expect(standing([s100], testChart([s100]), MONDAY).lead).toBe("bis So 22.11. alles geschafft");
  });
});
