import type { Exam, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { dayStrip } from "./examSeason";
import { LINE_GAP, numbersInCells, stripLine, type LineLabel, type StripLineInput } from "./stripLine";

function exam(date: string, code: string): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return { event, moduleCode: code, date, sitting: "main", interimTest: false, estimated: false, done: false, open: true };
}

/** Heute's strip in the exam season: today (Mo 08.02.2027) to the last exam, S100 today and B290 on Mo 01.03. */
const SEASON = dayStrip("2027-02-08", "2027-03-01", [exam("2027-02-08", "S100"), exam("2027-02-10", "B180"), exam("2027-03-01", "B290")], [], "2027-02-08").days;
const GAP = 2;
/** A phone's strip (353 pt) and an iPad's beside the lists (1040 pt). */
const cellIn = (width: number, days: number) => (width - (days - 1) * GAP) / days;

function line(width: number, overrides: Partial<StripLineInput> = {}): LineLabel[] {
  const cell = cellIn(width, overrides.days?.length ?? SEASON.length);
  return stripLine({ days: SEASON, cell, gap: GAP, width, scale: 1, months: true, inCells: numbersInCells(cell, 1), ...overrides });
}

/** No two labels closer than the line's gap, all inside the strip. */
function checkApart(labels: readonly LineLabel[], width: number) {
  for (const label of labels) expect(label.left >= 0 && label.left + label.width <= width, label.text).toBe(true);
  for (let i = 1; i < labels.length; i++) {
    const [a, b] = [labels[i - 1]!, labels[i]!];
    expect(b.left - a.left - a.width, `${a.text} / ${b.text}`).toBeGreaterThanOrEqual(LINE_GAP);
  }
}

describe("the line under a day strip", () => {
  it("keeps the numbers in their cells only where two digits fit with room (a phone's three weeks read as one string, review o4)", () => {
    expect(numbersInCells(cellIn(353, 22), 1)).toBe(false);
    expect(numbersInCells(cellIn(353, 14), 1)).toBe(true);
    // Prüfungen' Haupttermin, 29.01.–13.02., on a phone.
    expect(numbersInCells(cellIn(352, 16), 1)).toBe(true);
    expect(numbersInCells(cellIn(1040, 22), 1)).toBe(true);
    expect(numbersInCells(cellIn(1040, 43), 1)).toBe(true);
    // Larger text needs wider cells.
    expect(numbersInCells(cellIn(353, 14), 1.6)).toBe(false);
  });

  it("names today and the next month on an iPad, never today's month under today's cell (\"heute\" ran into \"Feb\", review o4)", () => {
    const labels = line(1040);
    expect(labels.map((l) => [l.text, l.kind])).toEqual([
      ["heute", "today"],
      ["Mär", "month"],
    ]);
    expect(labels[1]?.left).toBeCloseTo(21 * (cellIn(1040, SEASON.length) + GAP));
    checkApart(labels, 1040);
  });

  it("names a phone's days on the line instead: today, the exams' days, the Mondays, each clear of the others", () => {
    const labels = line(353);
    // "10" (B180) would meet "heute" two cells away: today ranks first. Mo 01.03. is the month's first day: "Mär" ranks first.
    expect(labels.map((l) => l.text)).toEqual(["heute", "15", "22", "Mär"]);
    expect(labels.find((l) => l.text === "15")?.align).toBe("center");
    checkApart(labels, 353);
    for (const width of [329, 361, 377]) for (const scale of [1, 1.35, 1.6]) checkApart(line(width, { scale, inCells: false }), width);
  });

  it("puts a month that begins right after today after \"heute\", with room between them (31.01.)", () => {
    const days = dayStrip("2027-01-31", "2027-02-20", [exam("2027-02-12", "S100")], [], "2027-01-31").days;
    for (const width of [353, 1040]) {
      const labels = line(width, { days });
      expect(labels.slice(0, 2).map((l) => l.text), String(width)).toEqual(["heute", "Feb"]);
      checkApart(labels, width);
    }
  });

  it("names a strip's first month where it doesn't begin today, and nothing for today outside the strip", () => {
    const days = dayStrip("2027-01-29", "2027-02-13", [exam("2027-02-08", "S100")], [], "2026-11-13").days;
    const labels = line(1040, { days });
    expect(labels.map((l) => l.text)).toEqual(["Jan", "Feb"]);
    // Prüfungen' strip, no months: in narrow cells only the exam's day and the Mondays.
    expect(line(353, { days, months: false, inCells: false }).map((l) => l.text)).toEqual(["1", "8"]);
    expect(line(1040, { days, months: false })).toEqual([]);
  });

  it("keeps the later of two months that would meet", () => {
    const days = dayStrip("2027-01-30", "2027-03-05", [], [], "2026-11-13").days;
    expect(line(353, { days, inCells: false }).filter((l) => l.kind === "month").map((l) => l.text)).toEqual(["Feb", "Mär"]);
  });
});
