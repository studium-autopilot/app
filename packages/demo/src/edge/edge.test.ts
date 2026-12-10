import {
  closingDay, readCentralFile, replay, submissionTwins, timetableChanges, type Clock, type StudyEvent,
} from "@studium-autopilot/core";
import { almaTimetable } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import angebote from "../../data/central-v1/angebote.json";
import kapitel from "../../data/central-v1/kapitel.json";
import termine from "../../data/central-v1/termine.json";
import { almaTimetableFeed } from "../alma/timetable";
import { demoDay } from "../dates";
import { demoUserData } from "../student/userData";
import { almaOf, demoVariantOf, EDGE_DEMO, NORMAL_DEMO } from "../variant";
import { EDGE_CHECKED, edgeCentralFile } from "./central";
import { LEECH_LAPSES, LEECH_NOTE } from "./student";

// Monday, 16.11.2026, 14:00 in Berlin.
const clock: Clock = { now: () => Date.UTC(2026, 10, 16, 13, 0) };
const today = "2026-11-16";
const teaching = () => true;

function read<K extends "termine.json" | "angebote.json" | "kapitel.json">(name: K, json: unknown) {
  const result = readCentralFile(name, json, teaching);
  if (!result.ok) throw new Error(result.reason);
  return result.data;
}

describe("the edge case", () => {
  it("is asked for as edge, and only so", () => {
    expect(demoVariantOf("edge")).toEqual(EDGE_DEMO);
    for (const value of ["Edge", "edge-1", "edge "]) expect(demoVariantOf(value)).toBeNull();
  });

  it("adds a check date, three sheets by tutorial weekday, S100's sheet 4 and a resit exam to the central dates", () => {
    const normal = read("termine.json", termine);
    const events = read("termine.json", edgeCentralFile("termine.json", termine, today));
    expect(events.length).toBe(normal.length + 5);
    expect(events.find((e) => e.id === `central:${EDGE_CHECKED.id}`)?.checkedOn).toBe("2026-11-12");
    expect(normal.some((e) => e.checkedOn)).toBe(false);
    const sheets = events.filter((e) => e.id.startsWith("central:edge-b180-blatt-5"));
    expect(sheets.map((e) => [e.start, e.startMinute, e.forGroups?.weekday, e.estimated])).toEqual([
      ["2026-11-22", 720, 2, true],
      ["2026-11-23", 720, 3, true],
      ["2026-11-24", 720, 4, true],
    ]);
    const resit = events.find((e) => e.id === "central:edge-2027-03-31-nachholklausur-s100-mathe");
    expect(resit).toMatchObject({ category: "exam", moduleCode: "S100", resit: true, start: "2027-03-31", startMinute: 720 });
  });

  it("makes S100's central sheet 4 the twin of ILIAS's, due the same day at 12:00", () => {
    const events = read("termine.json", edgeCentralFile("termine.json", termine, today));
    const central = events.find((e) => e.id === "central:edge-s100-blatt-4");
    const ilias: StudyEvent = {
      id: "ilias:sheet-4", source: "ilias", title: "Abgabe Übungsblatt 4", category: "deadline", moduleCode: "S100", start: "2026-11-18",
      startMinute: 720, optional: false, estimated: false, resit: false, interimTest: false, cancelled: false,
    };
    expect(central).toBeDefined();
    expect(submissionTwins([...(central ? [central] : []), ilias]).get(ilias.id)?.id).toBe(central?.id);
  });

  it("adds a talk whose registration names only its opening, so it closes with the talk", () => {
    const talks = read("angebote.json", edgeCentralFile("angebote.json", angebote, today));
    const talk = talks.find((e) => e.id === "central:angebote:edge-vortrag-maerkte");
    expect(talk?.registration).toEqual({ from: "2026-11-13" });
    expect(talk && closingDay(talk)).toBe("2026-11-20");
  });

  it("adds E210's chapters, one with an interim test and one without slides, lecture or link", () => {
    const lists = read("kapitel.json", edgeCentralFile("kapitel.json", kapitel, today));
    const e210 = lists.find((list) => list.moduleCode === "E210");
    expect(e210?.semester).toBe("WS 2026/27");
    expect(e210?.chapters.map((c) => [c.number, c.interimTestDate, c.slides, c.lectureDate, c.url])).toEqual([
      ["1", null, 1, "2026-11-02", null],
      ["2", "2026-11-26", 2, "2026-11-09", null],
      ["3", null, 3, "2026-11-23", null],
      ["4", null, null, null, null],
    ]);
    expect(read("kapitel.json", kapitel).some((list) => list.moduleCode === "E210")).toBe(false);
    expect(edgeCentralFile("semester.json", termine, today)).toBe(termine);
  });

  it("gives the student an own E210 list made earlier and a B180 leech, and leaves the normal student without them", () => {
    const normal = demoUserData(clock);
    const edge = demoUserData(clock, EDGE_DEMO);
    expect(normal.ownLists).toEqual([]);
    expect(normal.learningEvents.some((e) => e.device === "demo-edge")).toBe(false);
    expect(edge.ownLists).toMatchObject([{ moduleCode: "E210", semester: "WS 2026/27", active: true, kept: false }]);
    expect(edge.learningEvents.slice(0, normal.learningEvents.length)).toEqual(normal.learningEvents);
    expect(edge.moduleStates).toEqual(normal.moduleStates);
    const leech = edge.learningEvents.slice(normal.learningEvents.length);
    expect(leech.every((e) => e.device === "demo-edge" && e.t < clock.now() - 86_400_000)).toBe(true);
    const { states } = replay(edge.learningEvents);
    const card = [...states.entries()].find(([id]) => id.startsWith(LEECH_NOTE));
    expect(card?.[1]).toMatchObject({ lapses: LEECH_LAPSES, leech: true });
    expect([...states.values()].filter((state) => state.leech)).toHaveLength(1);
  });

  it("finds a reinstated, a moved (room and time) and an added session in Alma beside the normal demo's two changes", () => {
    const day = demoDay(clock);
    const read = (revision: 1 | 2, variant = EDGE_DEMO) => {
      const { extra, exceptions } = almaOf(variant);
      const result = almaTimetable(almaTimetableFeed(day, revision, extra, exceptions), { until: "2027-03-31" });
      if (result.kind !== "timetable") throw new Error(result.kind);
      return result.timetable;
    };
    const kinds = (variant = EDGE_DEMO) => {
      const diff = timetableChanges(read(1, variant), read(2, variant), { today, now: clock.now() });
      if (diff.kind !== "compared") throw new Error(diff.kind);
      return diff.changes.map((c) => [c.date, c.kind, c.kind === "moved" ? `${c.room}|${c.time}` : ""]);
    };
    expect(kinds()).toEqual([
      ["2026-11-17", "cancelled", ""],
      ["2026-11-17", "moved", "true|true"],
      ["2026-11-18", "moved", "true|false"],
      ["2026-11-19", "reinstated", ""],
      ["2026-11-19", "added", ""],
    ]);
    expect(kinds(NORMAL_DEMO)).toEqual([
      ["2026-11-17", "cancelled", ""],
      ["2026-11-18", "moved", "true|false"],
    ]);
  });
});
