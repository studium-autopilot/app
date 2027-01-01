import { bundledCatalog, type CourseGroups, type CourseSeries, type Session } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { dayLectures, lectureWords } from "./dayLectures";

const DAY = "2026-11-17";
const series = (id: string, patch: Partial<CourseSeries> = {}): CourseSeries => ({
  id,
  source: "central",
  moduleCode: "S100",
  kind: "lecture",
  title: "Mathematik",
  semester: "WS 2026/27",
  ...patch,
});
const session = (seriesId: string, startMinute: number, patch: Partial<Session> = {}): Session => ({
  seriesId,
  date: DAY,
  startMinute,
  endMinute: startMinute + 90,
  room: "Kupferbau, Hörsaal 21",
  online: false,
  status: "normal",
  ...patch,
});
const words = (rows: ReturnType<typeof dayLectures>) => rows.map((row) => lectureWords(row, bundledCatalog()));

describe("a day's lectures on Termine", () => {
  it("by time, a cancelled one marked, a moved one with what it was, a free day's none", () => {
    const timetable = {
      series: [series("a"), series("b"), series("c"), series("d")],
      sessions: [
        session("b", 840, {
          status: "changed",
          usual: { startMinute: 600, endMinute: 690, room: "Neue Aula, Hörsaal 9" },
        }),
        session("a", 480, { status: "cancelled", cancelledBy: "source" }),
        session("c", 960, { status: "cancelled", cancelledBy: "break" }),
        session("d", 1000, { date: "2026-11-18" }),
      ],
    };
    const [cancelled, moved, ...rest] = words(dayLectures(timetable, [], DAY));
    expect(rest).toEqual([]);
    // Alma lists a break's sessions as cancelled itself.
    expect(dayLectures(timetable, [], DAY, true).map((row) => row.ids)).toEqual([["b"]]);
    expect(cancelled).toMatchObject({ struck: true, states: [{ label: "fällt aus", tone: "warn" }] });
    expect(moved?.states.map((state) => state.label)).toEqual(["Raum und Zeit geändert"]);
    expect(moved).toMatchObject({
      times: "14:00–15:30 statt 10:00–11:30",
      kind: "Vorlesung",
      place: "Kupferbau, Hörsaal 21 statt Neue Aula, Hörsaal 9",
    });
  });

  it("the parallel groups of a course whose group isn't known are one row that opens them all", () => {
    const groups = ["1", "2", "3"].map((group) => series(`g${group}`, { kind: "tutorial", group }));
    const timetable = { series: groups, sessions: groups.map(({ id }) => session(id, id === "g3" ? 840 : 600)) };
    const course = {
      key: "WS 2026/27|S100|tutorial",
      mine: null,
      offers: groups.map(({ id }) => ({ seriesId: id })),
    } as unknown as CourseGroups;
    const rows = dayLectures(timetable, [course], DAY);
    expect(rows.map((row) => row.ids)).toEqual([["g1", "g2"], ["g3"]]);
    expect(words(rows)[0]).toMatchObject({ times: "10:00–11:30", kind: "Tutorium", place: "2 Gruppen" });
    expect(words(rows)[0]?.states.map((state) => state.label)).toEqual(["je nach Gruppe"]);
    expect(dayLectures(timetable, [], DAY)).toHaveLength(3);

    // A group moved to the others' time keeps a row of its own, which says from where.
    const usual = { startMinute: 480, endMinute: 570, room: "Kupferbau, Hörsaal 21" };
    const moved = {
      series: groups,
      sessions: [session("g1", 600), session("g2", 600, { status: "changed", usual }), session("g3", 600)],
    };
    const apart = dayLectures(moved, [course], DAY);
    expect(apart.map((row) => row.ids)).toEqual([["g1", "g3"], ["g2"]]);
    expect(words(apart)[1]).toMatchObject({
      times: "10:00–11:30 statt 08:00–09:30",
      place: "Gruppe 2 · Kupferbau, Hörsaal 21",
      states: [{ label: "Zeit geändert" }, { label: "je nach Gruppe" }],
    });
  });
});
