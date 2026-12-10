/**
 * Every personal tool stays under the byte cap, also on a snapshot far larger than a real one; a cut list ends between days, and
 * `next` names the call for exactly the rest: from the first day left out to the end of the asked range, nothing repeated.
 */
import { describe, expect, it } from "vitest";
import { addDays, AGENT_PLAN_MODULE_ROWS, berlinToday, type AgentDeck, type AgentPlanModule, type AgentSnapshot } from "@studium-autopilot/core";
import type { Meal } from "@studium-autopilot/uni";
import { statsDeck, testPlanWriter, worstPlanModule } from "../plan/testing";
import { callTool, demoSnapshotAt, fixedClock, recordOf, testHandler, withAppParts } from "../testing";
import { MAX_RESULT_BYTES, utf8Length } from "./result";

/** The demo's lessons, dates, to-dos and modules copied many times, each copy marked so none is a duplicate, in date order as the contract has them. */
function huge(snapshot: AgentSnapshot, copies = 25): AgentSnapshot {
  const marked = <T extends { title?: string; text?: string; name?: string }>(rows: readonly T[], copy: number, key: "title" | "text" | "name") =>
    rows.map((row) => ({ ...row, [key]: `${row[key] ?? ""} (${copy})` }));
  const many = <T>(make: (copy: number) => readonly T[]) => Array.from({ length: copies }, (_, copy) => make(copy)).flat();
  return {
    ...snapshot,
    lessons: many((copy) => marked(snapshot.lessons, copy, "title")).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start)),
    dates: many((copy) => marked(snapshot.dates, copy, "title").map((row) => ({ ...row, id: `${row.id}-${copy}` }))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
    todos: many((copy) => marked(snapshot.todos.length ? snapshot.todos : [{ text: "Aufgabe", done: false }], copy, "text")),
    modules: many((copy) => snapshot.modules.map((module) => ({ ...module, code: `${module.code}-${copy}`, name: `${module.name} (${copy})`, inPlan: true }))),
  };
}

describe("byte caps", () => {
  it("keeps every personal tool under the cap on a snapshot 25 times the demo's", async () => {
    const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(huge(withAppParts(await demoSnapshotAt()))) } });
    for (const [name, args] of [["overview", { days: 14 }], ["timetable", { days: 28 }], ["dates", { days: 180 }], ["study_progress", {}], ["todos", { include_done: true }], ["documents", {}], ["study_plan", {}]] as const) {
      const result = await callTool(handle, name, args);
      const text = result.content[0]?.text ?? "";
      expect(utf8Length(text), name).toBeLessThanOrEqual(MAX_RESULT_BYTES);
      if (["overview", "timetable", "dates", "study_progress"].includes(name)) expect(result.structuredContent?.truncated, name).toBe(true);
    }
  });

  it("keeps mensa under the cap on a broken feed's day of 1000 meals, cut by whole meals", async () => {
    const meal = (n: number): Meal => ({
      line: `Linie ${n}`,
      parts: Array.from({ length: 12 }, (_, part) => `Gericht ${n}.${part} `.padEnd(200, "x")),
      side: false,
      vegan: false,
      vegetarian: true,
      meats: [],
      allergens: ["gluten"],
      otherAllergens: [],
      alcohol: false,
      studentPrice: 370,
    });
    let read = 0;
    const counted = (n: number): Meal => Object.defineProperty({ ...meal(n) }, "line", { get: () => (read++, `Linie ${n}`), enumerable: true }) as Meal;
    const { handle, clock } = await testHandler({
      mensa: { plan: async () => ({ kind: "ok", fetchedAt: 0, days: [{ date: berlinToday(fixedClock()), meals: Array.from({ length: 1000 }, (_, n) => counted(n)) }] }) },
    });
    const result = await callTool(handle, "mensa", { canteen: "morgenstelle", date: berlinToday(clock) });
    expect(result.isError).toBeUndefined();
    expect(utf8Length(result.content[0]?.text ?? "")).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    const value = result.structuredContent as { meals: { counter: string }[]; truncated: boolean; next: string };
    expect(value).toMatchObject({ truncated: true, next: expect.stringContaining("no call returns them") });
    expect(value.meals.length).toBeGreaterThan(5);
    expect(value.meals.map((row) => row.counter)).toEqual(Array.from({ length: value.meals.length }, (_, n) => `Linie ${n}`));
    // Only the meals that could still fit are read and cleaned, not the whole broken day: a cache hit stays cheap.
    expect(read).toBeLessThanOrEqual(value.meals.length + 1);
  });

  it("cuts the timetable between days, and next asks for exactly the rest", async () => {
    const snapshot = huge(await demoSnapshotAt(), 12);
    const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) } });
    const first = (await callTool(handle, "timetable", { from: "2026-11-16", days: 10 })).structuredContent as { lessons: { date: string }[]; next: string; to: string };
    expect(first.to).toBe("2026-11-25");
    const match = /from=(\d{4}-\d{2}-\d{2}) days=(\d+)/.exec(first.next);
    expect(match, first.next).not.toBeNull();
    const [, from, days] = match as unknown as [string, string, string];
    expect(first.lessons.every((lesson) => lesson.date < from)).toBe(true);
    expect(addDays(from, Number(days) - 1)).toBe("2026-11-25");
    const rest = (await callTool(handle, "timetable", { from, days: Number(days) })).structuredContent as { lessons: { date: string }[] };
    expect(rest.lessons[0]?.date).toBe(from);
    const shown = first.lessons.length + rest.lessons.length;
    const all = snapshot.lessons.filter((lesson) => lesson.date >= "2026-11-16" && lesson.date <= "2026-11-25").length;
    expect(shown).toBeLessThanOrEqual(all);
  });

  it("cuts dates between days and keeps the asked range in next", async () => {
    const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(huge(await demoSnapshotAt(), 30)) } });
    const first = (await callTool(handle, "dates", { days: 120 })).structuredContent as { dates: { date: string }[]; next: string; to: string };
    const [, from, days] = /from=(\S+) days=(\d+)/.exec(first.next) ?? [];
    expect(first.dates.at(-1)?.date ?? "").not.toBe(from);
    expect(addDays(from as string, Number(days) - 1)).toBe(first.to);
  });
});

describe("study_plan on a plan link, with chapter rows", () => {
  async function planLink(modules: AgentPlanModule[], decks: AgentDeck[]) {
    const base = withAppParts(await demoSnapshotAt());
    const snapshot: AgentSnapshot = { ...base, plan: { ...base.plan!, modules, settings: { share: 60, used: 60 } }, cards: { ...base.cards!, decks } };
    const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(snapshot) }, plan: testPlanWriter(fixedClock()) });
    return (args: Record<string, unknown>) => callTool(handle, "study_plan", args);
  }

  it("keeps the worst module's every chapter row and 150 decks of it under the cap, cutting decks first", async () => {
    const call = await planLink([worstPlanModule("E101")], Array.from({ length: 150 }, (_, i) => statsDeck(i, "E101")));
    const result = await call({ module: "E101" });
    const text = result.content[0]?.text ?? "";
    const value = result.structuredContent as { modules: { chapter_list: unknown[] }[]; cards: { decks: unknown[] }; truncated?: boolean; next?: string };
    console.log(`worst module with 150 decks: ${utf8Length(text)} bytes, ${value.cards.decks.length} decks kept`);
    expect(utf8Length(text)).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    expect(value.modules[0]?.chapter_list).toHaveLength(AGENT_PLAN_MODULE_ROWS / 5);
    expect(value.cards.decks.length).toBeLessThan(150);
    expect(value).toMatchObject({ truncated: true, next: expect.stringContaining("module=E101") });
  });

  it("cuts chapter lists between modules when two don't fit together, and names the rest", async () => {
    const call = await planLink([worstPlanModule("E101"), worstPlanModule("S100")], []);
    const result = await call({ module: "E101, S100" });
    const value = result.structuredContent as { modules: { code: string; chapter_list?: unknown[] }[]; truncated?: boolean; next?: string };
    expect(utf8Length(result.content[0]?.text ?? "")).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    expect(value.modules.map((module) => [module.code, module.chapter_list?.length ?? 0])).toEqual([["E101", AGENT_PLAN_MODULE_ROWS / 5], ["S100", 0]]);
    expect(value).toMatchObject({ truncated: true, next: "More chapters than fit in one answer: call study_plan with module=S100 for the rest." });
  });
});
