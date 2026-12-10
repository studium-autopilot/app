import { describe, expect, it } from "vitest";
import { series, session } from "../testFixtures";
import { layoutLanes } from "./lanes";
import { entriesBetween, moduleColours, type Timetable } from "./sessions";

const timetable: Timetable = {
  series: [
    series("vl", { moduleCode: "B110", title: "BWL" }),
    series("ue", { moduleCode: "B110", kind: "exercise", group: "Gruppe 2", title: "Übung BWL" }),
    series("mathe", { moduleCode: "S100" }),
    series("weg", { moduleCode: "E101" }),
  ],
  sessions: [
    session("vl", "2026-11-10", "10:15", "11:45"),
    session("ue", "2026-11-10", "08:15", "09:45"),
    session("mathe", "2026-11-10", "12:15", "13:45", { status: "cancelled" }),
    session("weg", "2026-11-10", "14:15", "15:45"),
    session("vl", "2026-11-17", "10:15", "11:45"),
    // A single session inside the Christmas break and one moved to a Thursday: concrete rows, so both take place (bug #11)
    session("mathe", "2026-12-29", "10:15", "11:45"),
    session("vl", "2026-11-19", "16:15", "17:45", { status: "changed", room: "HS 9" }),
  ],
  hiddenSeries: new Set(["weg"]),
};

describe("sessions", () => {
  const ids = (date: string) => entriesBetween(timetable, date, date).map((e) => e.series.id);

  it("of a day come in time order, without series the student hides", () => {
    expect(ids("2026-11-10")).toEqual(["ue", "vl", "mathe"]);
  });

  it("are taken as given: a session in a break or on another weekday takes place (bug #11)", () => {
    expect(ids("2026-12-29")).toEqual(["mathe"]);
    expect(entriesBetween(timetable, "2026-11-19", "2026-11-19")[0]?.session).toMatchObject({ room: "HS 9", status: "changed" });
  });

  it("module colours: the n-th code of the semester, the same every week, from 1 again after six", () => {
    const many: Timetable = {
      series: ["E170", "B110", "S100", "B130", "E101", "S110", "B180"].map((code) => series(code, { moduleCode: code })),
      sessions: [],
    };
    expect([...moduleColours(many, "WS 2026/27")]).toEqual([
      ["B110", 1], ["B130", 2], ["B180", 3], ["E101", 4], ["E170", 5], ["S100", 6], ["S110", 1],
    ]);
    expect(moduleColours(timetable, "WS 2026/27").has("E101")).toBe(false);
  });
});

describe("lanes", () => {
  it("put overlapping boxes side by side and keep separate groups full width", () => {
    const layout = layoutLanes([
      { day: "mo", start: 600, end: 720, placeholder: false },
      { day: "mo", start: 660, end: 780, placeholder: false },
      { day: "mo", start: 690, end: 750, placeholder: false },
      { day: "mo", start: 800, end: 900, placeholder: false },
      { day: "di", start: 600, end: 720, placeholder: false },
    ]);
    expect(layout.map((l) => [l.lane, l.lanes])).toEqual([[0, 3], [1, 3], [2, 3], [0, 1], [0, 1]]);
  });

  it("never let a placeholder split a real box: it moves aside and the box leaves room", () => {
    const layout = layoutLanes([
      { day: "mo", start: 600, end: 720, placeholder: false },
      { day: "mo", start: 660, end: 750, placeholder: true },
      { day: "mo", start: 800, end: 900, placeholder: true },
    ]);
    expect(layout).toEqual([
      { lane: 0, lanes: 1, aside: false, leaveRoom: true },
      { lane: 0, lanes: 1, aside: true, leaveRoom: false },
      { lane: 0, lanes: 1, aside: false, leaveRoom: false },
    ]);
  });
});
