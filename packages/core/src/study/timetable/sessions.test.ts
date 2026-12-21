import { describe, expect, it } from "vitest";
import { series, session } from "../testFixtures";
import { entriesBetween, type Timetable } from "./sessions";

describe("timetable sessions", () => {
  it("orders sessions by start time, skips hidden series, and keeps explicit sessions inside breaks", () => {
    const timetable: Timetable = {
      series: [
        series("vl", { moduleCode: "B110" }),
        series("ue", { moduleCode: "B110", kind: "exercise" }),
        series("weg", { moduleCode: "E101" }),
      ],
      sessions: [
        session("vl", "2026-11-10", "10:15", "11:45"),
        session("ue", "2026-11-10", "08:15", "09:45"),
        session("weg", "2026-11-10", "14:15", "15:45"),
        session("vl", "2026-12-29", "10:15", "11:45"),
      ],
      hiddenSeries: new Set(["weg"]),
    };
    expect(entriesBetween(timetable, "2026-11-10", "2026-11-10").map((e) => e.series.id)).toEqual(["ue", "vl"]);
    expect(entriesBetween(timetable, "2026-12-29", "2026-12-29").map((e) => e.series.id)).toEqual(["vl"]);
  });
});
