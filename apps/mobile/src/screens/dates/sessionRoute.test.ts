import type { Session } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { parallelRows } from "./parallelRows";
import { dateParam, sessionOn, sessionParams, startParam } from "./sessionRoute";

const session = (over: Partial<Session>): Session => ({
  seriesId: "central:s100",
  date: "2026-11-19",
  startMinute: 615,
  endMinute: 705,
  room: "Kupferbau, Hörsaal 25",
  online: false,
  status: "normal",
  ...over,
});
const morning = session({});
const afternoon = session({ startMinute: 855, endMinute: 945, unofficial: { room: "Hörsaal 21" } });
const sessions = [morning, afternoon, session({ date: "2026-11-26" })];

describe("the session a sheet opens", () => {
  it("is the one tapped where a series meets twice a day: the 14:15 box opened the 10:15 session (review 18.11.)", () => {
    expect(sessionOn(sessions, "central:s100", "2026-11-19", startParam(sessionParams(afternoon).start))).toBe(afternoon);
    expect(sessionOn(sessions, "central:s100", "2026-11-19", 615)).toBe(morning);
  });

  it("is the day's first for a link without a start, and the nearest where the start moved since", () => {
    expect(sessionOn(sessions, "central:s100", "2026-11-19", startParam(undefined))).toBe(morning);
    expect(sessionOn(sessions, "central:s100", "2026-11-19", 870)).toBe(afternoon);
    expect(sessionOn(sessions, "central:s100", "2026-11-20", 855)).toBeUndefined();
  });

  it("is the session in a shared box's slot when its list opens it", () => {
    const timetable = { series: [{ id: "central:s100", source: "central" as const, kind: "lecture" as const, title: "Mathe", semester: "WS 2026/27" }], sessions };
    expect(parallelRows(timetable, ["central:s100"], "2026-11-19", 840)[0]?.session).toBe(afternoon);
    expect(parallelRows(timetable, ["central:s100"], "2026-11-19")[0]?.session).toBe(morning);
  });
});

describe("the sheet's date from a link", () => {
  it("takes a day and refuses anything else, so the sheet never renders a broken date", () => {
    expect(dateParam("2026-11-19")).toBe("2026-11-19");
    expect(dateParam(undefined)).toBeNull();
    expect(dateParam("")).toBeNull();
    expect(dateParam("morgen")).toBeNull();
    expect(dateParam("2026-02-31")).toBeNull();
  });
});
