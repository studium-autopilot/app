import { describe, expect, it } from "vitest";
import {
  bundledCatalog, cardsOfNote, courseGroups, ectsSummary, matchTicks, overallGrade, parseCardText, publishedCalendar, readCentralFile,
  studyTimeline, upcomingExams, type Clock,
} from "@studium-autopilot/core";
import chapters from "../../data/central-v1/kapitel.json";
import courses from "../../data/central-v1/veranstaltungen.json";
import { MONDAY } from "../testing";
import { demoUserData } from "./userData";

const inSummer: Clock = { now: () => Date.UTC(2027, 4, 12, 8, 0) };

describe("demoUserData", () => {
  const data = demoUserData(MONDAY);
  const catalog = bundledCatalog();

  it("is a third-semester Economics student whose tiles show values", () => {
    expect(data.profile).toEqual({ studyStart: "WS 2025/26", track: "economics", leaveSemesters: [], targetGrade: 2 });
    const timeline = studyTimeline(data.profile, publishedCalendar(), "2026-11-09", 6);
    expect(timeline.current).toMatchObject({ semester: { name: "WS 2026/27" }, studySemester: 3 });
    const ects = ectsSummary({ catalog, calendar: publishedCalendar(), profile: data.profile, modules: data.moduleStates, courses: data.courses }, "2026-11-09");
    expect(ects.earned).toBe(51);
    const grade = overallGrade(catalog, data.moduleStates, data.profile.track, data.courses);
    expect(grade.grade).toBeGreaterThan(1.5);
    expect(grade.grade).toBeLessThan(2.5);
    expect([grade.invalid, grade.missing]).toEqual([[], []]);
  });

  it("knows every module code from the catalog", () => {
    const codes = new Set(catalog.modules.map((module) => module.code));
    for (const code of [...data.moduleStates.map((s) => s.code), ...data.todos.flatMap((t) => t.moduleCode ?? [])]) expect(codes.has(code), code).toBe(true);
  });

  it("puts the own exam three weeks ahead, as the next exam, for a module without a central exam", () => {
    const exams = upcomingExams({ catalog, profile: data.profile, modules: data.moduleStates, events: data.events, eventStates: data.eventStates }, "2026-11-09", 3);
    expect(exams[0]).toMatchObject({ moduleCode: "B290", date: "2026-11-30" });
    expect(data.eventStates[0]?.note).toBeTruthy();
  });

  it("moves with the clock: in the summer after, the same student is in the fourth semester", () => {
    const summer = demoUserData(inSummer);
    expect(summer.profile.studyStart).toBe("WS 2025/26");
    expect(summer.events[0]?.start).toBe("2027-06-02");
  });

  it("ticks chapters that the central chapter lists contain", () => {
    const file = readCentralFile("kapitel.json", chapters, () => true);
    if (!file.ok) throw new Error(file.reason);
    for (const list of file.data.filter((one) => one.moduleCode === "S100" || one.moduleCode === "B180")) {
      expect(matchTicks(data.ticks, list).lost, list.moduleCode).toEqual([]);
    }
  });

  it("chose S220's exercise group that Alma cancelled, so S220 asks for another of its running groups", () => {
    const file = readCentralFile("veranstaltungen.json", courses, () => true);
    if (!file.ok) throw new Error(file.reason);
    const choices = new Map(data.groupChoices.map((choice) => [choice.course, choice.seriesId]));
    const s220 = courseGroups(file.data, { series: [], sessions: [] }, [], choices, "WS 2026/27").find((c) => c.key === "WS 2026/27|S220|exercise");
    expect(s220).toMatchObject({ parallel: true, mine: { seriesId: "central:ws-2026-27-s220-uebung-318b9954", via: "choice", cancelled: true } });
    expect(s220?.offers.map((offer) => [offer.group, offer.cancelled ?? false])).toEqual([["1", false], ["2", false], ["3", false], ["4", true]]);
  });

  it("has two decks of about 25 cards that parse without warnings", () => {
    let cards = 0;
    for (const { text } of data.decks) {
      const parsed = parseCardText(text);
      expect(parsed.warnings).toEqual([]);
      cards += parsed.notes.reduce((sum, note, index) => sum + cardsOfNote({ id: `n${index}`, kind: note.kind, front: note.front }).length, 0);
    }
    expect(cards).toBe(26);
  });
});
