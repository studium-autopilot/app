import type { Exam, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { StatePill } from "../dates/examState";
import { cardShared, examPin } from "./examTime";

function exam(date: string, code: string, time: { start?: number; end?: number } = {}): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date, ...(time.end !== undefined ? { endMinute: time.end } : {}) } as StudyEvent;
  return { event, moduleCode: code, date, sitting: "main", interimTest: false, estimated: false, done: false, open: true, ...(time.start !== undefined ? { startMinute: time.start } : {}) };
}

const TODAY = "2027-01-26";

describe("an exam's pin on Heute's card (review U8 R2-1)", () => {
  it("above the week on a narrow layout says its weekday and day under the code, which the line under the strip may drop", () => {
    const pin = examPin(exam("2027-01-30", "B180", { start: 600, end: 660 }), "Jahresabschluss", TODAY, true);
    expect(pin.code).toBe("B180");
    expect(pin.line).toBe("Sa 30.");
  });

  it("with every exam's row under it says the countdown, the rows having the day", () => {
    expect(examPin(exam("2027-01-30", "B180"), "Jahresabschluss", TODAY, false).line).toBe("in 4 Tagen");
  });

  it("reads out the exam's time where it has one, between its day and the countdown", () => {
    expect(examPin(exam("2027-01-30", "B180", { start: 600, end: 660 }), "Jahresabschluss", TODAY, true).label).toBe("Jahresabschluss, Sa 30.01., 10:00 bis 11:00, in 4 Tagen");
    expect(examPin(exam("2027-01-30", "B180", { start: 600 }), "Jahresabschluss", TODAY, true).label).toBe("Jahresabschluss, Sa 30.01., 10:00, in 4 Tagen");
  });

  it("without a time reads its name, day and countdown alone", () => {
    expect(examPin(exam("2027-02-02", "S220"), "Statistik", TODAY, true).label).toBe("Statistik, Di 02.02., in 7 Tagen");
  });
});

describe("the state the card's head says once (review U8 R2-4)", () => {
  const registered: StatePill = { label: "angemeldet", tone: "good" };
  const today = exam("2027-01-26", "B180");
  const tomorrow = exam("2027-01-27", "S100");
  const later = exam("2027-02-02", "S220");

  it("is the state every row shares when every exam has a row", () => {
    expect(cardShared([{ exam: today, pills: [registered] }, { exam: tomorrow, pills: [registered] }], [today, tomorrow])).toEqual(registered);
  });

  it("is none when the rows leave out an exam, which may not share it", () => {
    expect(cardShared([{ exam: today, pills: [registered] }, { exam: tomorrow, pills: [registered] }], [today, tomorrow, later])).toBeNull();
  });
});
