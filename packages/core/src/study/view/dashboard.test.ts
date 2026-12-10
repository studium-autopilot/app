import { describe, expect, it } from "vitest";
import { deadline, event, exam, state, studyData } from "../testFixtures";
import { dueSoon, upcomingEvents } from "./agenda";
import { dashboardTiles } from "./dashboard";

const data = studyData({
  modules: [state("B180", { status: "recognised" })],
  events: [
    deadline("2026-10-18", "Belegfrist Kolloquium"),
    deadline("2026-10-19", "Tutorien-Anmeldung B110", { moduleCode: "B110", startMinute: 1020 }),
    deadline("2026-10-12", "TCP-Kurse – Belegung", { end: "2026-10-25", optional: true }),
    deadline("2026-12-07", "Prüfungsanmeldung", { end: "2026-12-21" }),
    exam("2026-11-13", "B110", { title: "Zwischentest 1 B110", interimTest: true }),
    exam("2027-02-08", "B110", { title: "B110 Einführung in die BWL" }),
    exam("2027-02-01", "B180"),
    event({ start: "2026-10-19", title: "Fachschaftsparty", category: "studentCouncil" }),
    event({ start: "2026-10-22", title: "Spieleabend", category: "studentCouncil" }),
    event({ start: "2026-10-20", title: "Bibliotheksführung", category: "introduction", startMinute: 600 }),
    event({ start: "2026-10-25", title: "Ringvorlesung", category: "event" }),
    event({ start: "2026-10-10", end: "2026-10-30", title: "Ausstellung", category: "event" }),
    event({ start: "2026-10-20", title: "Übungen starten", category: "teaching", moduleCode: "B110" }),
  ],
});

describe("dashboard tiles", () => {
  const tiles = dashboardTiles(data, "2026-10-18");

  it("show the next deadline and the next exam day (a recognised module has none)", () => {
    expect(tiles.nextDeadline).toMatchObject({ event: { title: "Belegfrist Kolloquium" }, daysUntil: 0 });
    expect(tiles.nextExams.map((e) => e.moduleCode)).toEqual(["B110"]);
  });

  it("skip optional offers for the next deadline; they stay in the list", () => {
    const offers = [
      deadline("2026-10-18", "Studie: Teilnehmende gesucht", { topic: "studies" }),
      deadline("2026-10-18", "Workshop (freiwillig)", { optional: true }),
      deadline("2026-10-19", "Rückmeldung", { topic: "required" }),
    ];
    expect(dashboardTiles(studyData({ events: offers }), "2026-10-18").nextDeadline).toMatchObject({ event: { title: "Rückmeldung" }, daysUntil: 1 });
    expect(dashboardTiles(studyData({ events: offers.slice(0, 2) }), "2026-10-18").nextDeadline).toBeNull();
  });

  it("show the study semester and the lecture week, ECTS with the Orientierungsprüfung and no grade yet", () => {
    expect(tiles).toMatchObject({ studySemester: 1, week: { kind: "lectures", week: 2, total: 16 } });
    expect(tiles.ects).toMatchObject({ earned: 6, orientation: { ects: 0, required: 24 } });
    expect(tiles.grade.grade).toBeNull();
    expect(tiles.grade.groups.every((g) => g.mean === null)).toBe(true);
  });

  it("show the Gesamtnote cut, never rounded: 1,7666… is 1,76 on Heute (BRPO 2021 § 19 Abs. 3 Satz 3 with § 35 Abs. 2)", () => {
    const graded = studyData({
      modules: [
        state("B110", { status: "passed", grade: 1.0 }),
        state("B130", { status: "passed", grade: 2.3 }),
        state("E101", { status: "passed", grade: 2.0 }),
      ],
    });
    expect(dashboardTiles(graded, "2027-03-01").grade.grade).toBe(1.76);
  });

  it("before the study start count down to the lectures", () => {
    expect(dashboardTiles(data, "2026-09-20")).toMatchObject({ progress: 0, week: { kind: "beforeLectures", daysUntil: 22 } });
  });
});

describe("agenda lists", () => {
  it("due within 30 days: deadlines (running by their end) and exams with interim tests", () => {
    const rows = dueSoon(data, "2026-10-18");
    expect(rows.map((r) => `${r.date} ${r.kind}`)).toEqual(["2026-10-18 deadline", "2026-10-19 deadline", "2026-10-25 deadline", "2026-11-13 exam"]);
    expect(rows[1]).toMatchObject({ minute: 1020 });
    expect(rows[3]?.kind === "exam" && rows[3].exam.interimTest).toBe(true);
    expect(dueSoon(data, "2026-10-18", 30, 2)).toHaveLength(2);
  });

  it("events within 14 days, social ones only today and tomorrow, module teaching left to the timetable", () => {
    const rows = upcomingEvents(data, "2026-10-18");
    expect(rows.map((r) => (r.kind === "event" ? `${r.event.title}${r.running ? " (läuft)" : ""}` : ""))).toEqual([
      "Ausstellung (läuft)", "Fachschaftsparty", "Bibliotheksführung",
    ]);
  });
});
