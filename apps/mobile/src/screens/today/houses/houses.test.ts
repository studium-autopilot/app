import type { WeekGrid } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { lightAt } from "../scene/light";
import { houseShapes } from "./houseShapes";
import { weekDays } from "./weekDays";

const DAYS = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"] as const;
const week = (withSessions: readonly string[], empty = false) =>
  ({
    days: DAYS,
    items: withSessions.map((date) => ({ date })),
    empty: empty ? { kind: "noSessions" } : null,
  }) as unknown as WeekGrid;
const COLUMNS = { start: 30, width: 64 };
const day = lightAt({ altitude: 40, rising: true });
const night = lightAt({ altitude: -20, rising: false });

describe("the days as houses", () => {
  it("are past, today or ahead, each over its column", () => {
    const days = weekDays(week(DAYS), "2026-12-16", COLUMNS);
    expect(days.map(({ state }) => state)).toEqual(["past", "past", "today", "ahead", "ahead"]);
    expect(days[1]).toMatchObject({ x: 95.5, width: 61, free: false });
  });

  it("have a cat where a day has no session, and one alone in a week without any", () => {
    const free = (grid: WeekGrid) => weekDays(grid, "2026-12-14", COLUMNS).map((one) => one.free);
    expect(free(week(DAYS.slice(0, 4)))).toEqual([false, false, false, false, true]);
    expect(free(week([], true))).toEqual([false, false, true, false, false]);
  });

  it("have no today in another week", () => {
    const states = weekDays(week(DAYS), "2026-12-23", COLUMNS).map(({ state }) => state);
    expect(new Set(states)).toEqual(new Set(["past"]));
  });
});

describe("the street", () => {
  const draw = (width: number, light = day, today = "2026-12-16") => {
    const column = Math.max(0, width - 60) / 5;
    const days = weekDays(week(DAYS.slice(0, 4)), today, { start: 30, width: column });
    return houseShapes({ width, height: 112, s: 1, front: 24 }, light, days);
  };

  it("draws every width and light with whole paths", () => {
    for (const width of [320, 357, 640, 970, 1330])
      for (const light of [day, night])
        for (const today of ["2026-12-01", ...DAYS, "2026-12-30"]) {
          const { shapes, inks } = draw(width, light, today);
          expect(inks).toHaveLength(5);
          expect(new Set(shapes.map(({ key }) => key)).size).toBe(shapes.length);
          for (const { key, d } of shapes) expect(d, key).toMatch(/^M(?!.*(NaN|undefined|Infinity))/);
        }
  });

  it("closes the shutters of the days gone by and lights today's windows", () => {
    const { shapes } = draw(357);
    const has = (key: string) => shapes.some((shape) => shape.key === key);
    expect([has("d0shut"), has("d2shut"), has("d3shut")]).toEqual([true, false, false]);
    expect([has("d1smoke"), has("d2smoke")]).toEqual([false, true]);
    const glass = (i: number) => shapes.find(({ key }) => key === `d${i}glass`)?.fill;
    expect(glass(2)).not.toBe(glass(3));
  });

  it("survives a page out of sight, which measures nothing", () => {
    expect(draw(0).shapes.length).toBeGreaterThan(0);
  });
});
