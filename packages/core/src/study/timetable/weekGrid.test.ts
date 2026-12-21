import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { at, calendar, series, session } from "../testFixtures";
import { weekGrid, withShortCodes } from "./weekGrid";

describe("withShortCodes", () => {
  it("gives a box the short code where the student's catalog shortens it, and none for a whole code or no module", () => {
    const timetable = {
      series: [
        series("qds", { moduleCode: "QDS-EC1a" }),
        series("bwl", { moduleCode: "B110" }),
        series("free", { title: "Ringvorlesung" }),
      ],
      sessions: [
        session("qds", "2026-11-09", "10:15", "11:45"),
        session("bwl", "2026-11-10", "10:15", "11:45"),
        session("free", "2026-11-11", "10:15", "11:45"),
      ],
    };
    const grid = weekGrid(timetable, calendar, "2026-11-09", at("2026-11-09", "08:00"));
    const qds = withShortCodes(grid, bundledCatalog("msc-quantitative-data-science-methods-po2023"));
    expect(qds.items.map((item) => [item.moduleCode ?? null, item.shortCode ?? null])).toEqual([
      ["QDS-EC1a", "EC1a"],
      ["B110", null],
      [null, null],
    ]);
    expect(withShortCodes(grid, bundledCatalog()).items.every((item) => item.shortCode === undefined)).toBe(true);
  });
});
