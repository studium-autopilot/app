import { addDays, lectureFreeDays, planWeek, publishedCalendar, weekday, weekGrid, type Exam, type IsoDate, type Session, type StudyEvent, type Timetable } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examTime, soonExams } from "./examTime";

/**
 * WS 2026/27 as the published calendar has it: lectures 12.10. to Sa 06.02., the Christmas break 23.12. to 06.01., and the
 * Haupttermin's first exams on 29./30.01. (audit 05.12.). A lecture every weekday of the lecture period outside the break.
 */
function lectures(): Timetable {
  const sessions: Session[] = [];
  for (let day: IsoDate = "2026-10-12"; day <= "2027-02-06"; day = addDays(day, 1)) {
    if (weekday(day) >= 6 || (day >= "2026-12-23" && day <= "2027-01-06")) continue;
    sessions.push({ seriesId: "s100", date: day, startMinute: 615, endMinute: 705, online: false, status: "normal" });
  }
  return { series: [{ id: "s100", source: "alma", moduleCode: "S100", kind: "lecture", title: "Mathe", semester: "WS 2026/27" }], sessions };
}

function exam(date: IsoDate, code: string, overrides: Partial<Exam> = {}): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return { event, moduleCode: code, date, sitting: "main", interimTest: false, estimated: false, done: false, open: true, ...overrides };
}

const TIMETABLE = lectures();
/** The student's exams on `today`: those before it written, the rest open. */
function exams(today: IsoDate): Exam[] {
  return [exam("2027-01-30", "B180"), exam("2027-02-08", "S100"), exam("2027-02-12", "E210")].map((e) => (e.date < today ? { ...e, open: false } : e));
}

/** Heute's card on a day, from the plan week as `TodayScreen` works it out. */
function heute(today: IsoDate, list = exams(today)) {
  const empty = weekGrid(TIMETABLE, publishedCalendar(), planWeek(today).monday, { date: today, minute: 600 }).empty;
  const time = examTime(empty, list, today, lectureFreeDays(publishedCalendar())(today)?.break !== undefined);
  return time && { above: time.aboveWeek, exams: time.exams.map((e) => e.moduleCode), first: time.strip.days[0]?.date };
}

describe("Heute in the exam days before lectures end (P001)", () => {
  it("shows the week alone a day before the first exam is a week ahead", () => {
    expect(heute("2027-01-22")).toBeNull();
  });

  it("stands above the week from a week before the first exam, which the lecture week keeps", () => {
    expect(heute("2027-01-23")).toEqual({ above: true, exams: ["B180", "S100", "E210"], first: "2027-01-23" });
    expect(heute("2027-01-26")).toEqual({ above: true, exams: ["B180", "S100", "E210"], first: "2027-01-26" });
  });

  it("on the first exam day, a lecture day, still above the week, its sessions kept", () => {
    expect(heute("2027-01-29", [exam("2027-01-29", "B180"), exam("2027-02-08", "S100")])).toEqual({ above: true, exams: ["B180", "S100"], first: "2027-01-29" });
  });

  it("on a day with an exam and sessions, the exam today in the card and the week under it", () => {
    const today = "2027-02-03";
    const list = [exam("2027-01-30", "B180", { open: false }), exam(today, "B290"), exam("2027-02-08", "S100")];
    expect(weekGrid(TIMETABLE, publishedCalendar(), planWeek(today).monday, { date: today, minute: 600 }).items.some((i) => i.date === today)).toBe(true);
    expect(heute(today, list)).toEqual({ above: true, exams: ["B290", "S100"], first: today });
  });

  it("stays between two exams days apart, from the one written to the next", () => {
    expect(heute("2027-01-31")).toEqual({ above: true, exams: ["S100", "E210"], first: "2027-01-31" });
    expect(heute("2027-02-01")).toEqual({ above: true, exams: ["S100", "E210"], first: "2027-02-01" });
  });

  it("on the last weekday of lectures still above the week", () => {
    expect(heute("2027-02-05")).toEqual({ above: true, exams: ["S100", "E210"], first: "2027-02-05" });
  });

  it("from the last lecture day, a Saturday whose plan week has no lectures, takes the week's place as after lectures", () => {
    expect(heute("2027-02-06")).toEqual({ above: false, exams: ["S100", "E210"], first: "2027-02-06" });
    expect(heute("2027-02-08")).toEqual({ above: false, exams: ["S100", "E210"], first: "2027-02-08" });
  });

  it("leaves the Christmas break and lecture weeks with no exam near to the week", () => {
    expect(heute("2026-12-22")).toBeNull();
    expect(heute("2026-12-28")).toBeNull();
    expect(heute("2027-01-18")).toBeNull();
  });

  it("is not opened by an interim test or a done exam, and needs an exam still to write", () => {
    const today = "2027-01-18";
    expect(heute(today, [exam("2027-01-20", "S100", { interimTest: true }), exam("2027-02-12", "E210")])).toBeNull();
    expect(heute(today, [exam("2027-01-20", "S100", { done: true, open: false }), exam("2027-02-12", "E210")])).toBeNull();
    expect(heute("2027-02-02", [exam("2027-01-30", "B180", { open: false })])).toBeNull();
  });

  it("bridges two exams up to three weeks apart, which left a day between their weeks (review U8-V4)", () => {
    // 16 days apart: on the 8th day after the first, the 8th before the second, the card stood down for that one day.
    const written = (today: IsoDate) => [exam("2027-01-20", "B180", { open: false }), exam("2027-02-05", "S100")].map((e) => (e.date < today ? e : { ...e, open: true }));
    expect(heute("2027-01-28", written("2027-01-28"))).toEqual({ above: true, exams: ["S100"], first: "2027-01-28" });
    // 22 days apart leave a week without an exam near: the week alone in its middle.
    expect(heute("2027-01-25", [exam("2027-01-14", "B180", { open: false }), exam("2027-02-05", "S100")])).toBeNull();
    expect(heute("2027-01-21", [exam("2027-01-14", "B180", { open: false }), exam("2027-02-05", "S100")])).toEqual({ above: true, exams: ["S100"], first: "2027-01-21" });
  });

  it("keeps an exam written before the Christmas break out of its first days, a plan week with sessions (review U8-V5)", () => {
    // 23.12. is the break's first day; its plan week still had sessions on 21./22.12.
    const list = [exam("2026-12-18", "S100", { open: false }), exam("2027-01-30", "B180")];
    for (const today of ["2026-12-23", "2026-12-24", "2026-12-25"] as const) expect(heute(today, list), today).toBeNull();
    // Not bridged into the break by an exam right after it, which opens the card only a week before its day.
    const bridged = [exam("2026-12-18", "S100", { open: false }), exam("2027-01-07", "B180")];
    for (const today of ["2026-12-23", "2026-12-24", "2026-12-25"] as const) expect(heute(today, bridged), today).toBeNull();
    expect(heute("2027-01-04", bridged)).toEqual({ above: true, exams: ["B180"], first: "2027-01-04" });
  });

  it("stands on an exam's day that is the break's first, and before an exam right after the break (review U8 R2-2)", () => {
    // The card stood 16.–22.12. and left on the exam's own day.
    expect(heute("2026-12-23", [exam("2026-12-23", "S100")])).toEqual({ above: true, exams: ["S100"], first: "2026-12-23" });
    expect(heute("2026-12-24", [exam("2026-12-23", "S100", { open: false })])).toBeNull();
    // The plan week of 04.01., still in the break, has sessions from 07.01.: the exam on 05.01. had no card on any day.
    const after = [exam("2027-01-05", "B180")];
    expect(heute("2027-01-04", after)).toEqual({ above: true, exams: ["B180"], first: "2027-01-04" });
    expect(heute("2027-01-05", after)).toEqual({ above: true, exams: ["B180"], first: "2027-01-05" });
    // The break's own weeks keep the week alone.
    expect(heute("2026-12-30", after)).toBeNull();
  });
});

describe("the exams a narrow layout gives a row above the week (review U8-V2)", () => {
  it("are today's and tomorrow's", () => {
    const list = [exam("2027-01-29", "B180"), exam("2027-01-30", "E210"), exam("2027-02-08", "S100")];
    expect(soonExams(list, "2027-01-29").map((e) => e.moduleCode)).toEqual(["B180", "E210"]);
    expect(soonExams(list, "2027-01-26")).toEqual([]);
  });
});
