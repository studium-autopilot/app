import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_SETTINGS, doneOn, minutesOn, normalizePlanDay, normalizePlanSettings } from "./settings";

describe("plan settings", () => {
  it("reads a stored row; without one everything has its default", () => {
    expect(normalizePlanSettings(undefined)).toEqual(DEFAULT_PLAN_SETTINGS);
    expect(
      normalizePlanSettings({
        sharePercent: 80,
        preLearn: false,
        minutes: [60, 60, 60, 60, 60, 0, 0],
        weekFactors: { "2026-11-16": 0.5, "2026-11-23": 0 },
        start: { semester: "WS 2026/27", from: "2026-11-11" },
        timeByPastExams: ["S100"],
      }),
    ).toEqual({
      sharePercent: 80,
      preLearn: false,
      minutes: [60, 60, 60, 60, 60, 0, 0],
      weekFactors: { "2026-11-16": 0.5, "2026-11-23": 0 },
      start: { semester: "WS 2026/27", from: "2026-11-09" },
      timeByPastExams: ["S100"],
    });
  });

  it("drops each invalid field on its own and keeps the rest", () => {
    const read = normalizePlanSettings({
      sharePercent: 65,
      minutes: [90, -5, "x", 900, 90, 90, 90],
      weekFactors: { "2026-11-18": 0.5, "2026-11-23": 0.6, "2026-11-30": 1, "x": 0 },
      start: { semester: "Winter", from: null },
      timeByPastExams: ["S100", "nope", 3],
    });
    expect(read).toEqual({
      sharePercent: null,
      preLearn: true,
      minutes: [90, 120, 120, 120, 90, 90, 90],
      weekFactors: {},
      start: null,
      timeByPastExams: ["S100"],
    });
  });

  it("regression: the day's own minutes count only on that day; other days keep the weekday's", () => {
    const day = normalizePlanDay({ on: "2026-11-09", minutes: 30 });
    expect(minutesOn(DEFAULT_PLAN_SETTINGS, day, "2026-11-09")).toBe(30);
    expect(minutesOn(DEFAULT_PLAN_SETTINGS, day, "2026-11-10")).toBe(120);
    expect(minutesOn(DEFAULT_PLAN_SETTINGS, day, "2026-11-15")).toBe(0);
    expect(normalizePlanDay({ on: "2026-11-09", minutes: 9999 })).toEqual({ on: "2026-11-09", minutes: null, done: [] });
    expect(normalizePlanDay({ minutes: 30 })).toBeNull();
  });

  it("keeps the rows checked today as they were, drops a damaged row, and counts them only on that day", () => {
    const chapter = { kind: "chapter", id: "c|S100:WS 2026/27:2", moduleCode: "S100", index: 1, key: "S100:WS 2026/27:2", rank: 3, due: "2026-11-15", from: 0, to: 0.5, parts: [], part: 90, minutes: 45, overdue: false };
    const todo = { kind: "todo", id: "t|a", todoId: "a", rank: 1, due: "2026-11-10", minutes: 30 };
    const day = normalizePlanDay({ on: "2026-11-09", minutes: null, done: [chapter, todo, { ...todo, id: "t|b", minutes: -5 }, { ...chapter, id: "x", parts: [1] }, "x"] });
    expect(day?.done).toEqual([chapter, todo]);
    expect(doneOn(day, "2026-11-09")).toEqual([chapter, todo]);
    expect(doneOn(day, "2026-11-10")).toEqual([]);
    expect(normalizePlanDay({ on: "2026-11-09", done: [todo, { ...todo, minutes: 45 }] })?.done).toEqual([{ ...todo, minutes: 45 }]);
  });
});
