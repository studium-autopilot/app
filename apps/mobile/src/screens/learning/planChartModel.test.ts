import { describe, expect, it } from "vitest";
import { heldToday, restLine, restOfWeek, standing } from "./planChartModel";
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

describe("the headline's line", () => {
  it("names Sunday for what is due by then, not the week, which also plans later chapters", () => {
    expect(standing(modules, chart, MONDAY).lead).toBe("noch 1 Kapitel bis So 22.11.");
    expect(standing([s100], testChart([s100]), MONDAY).lead).toBe("bis So 22.11. alles geschafft");
  });
});
