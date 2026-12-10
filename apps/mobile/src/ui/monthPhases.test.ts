import type { IsoDate } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { bandLabel, phaseLegend, phasesBetween, weekPhases, type DayPhase } from "./monthPhases";

const exams: DayPhase = { kind: "examPeriod", label: "Klausurphase Haupttermin WS 2026/27", estimated: false };
const free: DayPhase = { kind: "lectureFree", label: "Vorlesungsfrei", estimated: false };
const resit: DayPhase = { kind: "examPeriod", label: "Nachholtermin WS 2026/27", estimated: true };

/** WS 2026/27 as Termine sees it: the Haupttermin 29.01.–13.02., then no lectures until 11.04., the Nachholtermin 30.03.–10.04. */
const phaseOn = (day: IsoDate): DayPhase | null => {
  if (day >= "2027-01-29" && day <= "2027-02-13") return exams;
  if (day >= "2027-03-30" && day <= "2027-04-10") return resit;
  if (day >= "2027-02-07" && day <= "2027-04-11") return free;
  return null;
};

describe("weekPhases", () => {
  it("lays a week's phases as runs, open where they go on past its edge", () => {
    expect(weekPhases("2027-02-08", phaseOn)).toEqual([
      { kind: "phase", phase: exams, from: 0, span: 6, continuesLeft: true, continuesRight: false },
      { kind: "phase", phase: free, from: 6, span: 1, continuesLeft: false, continuesRight: true },
    ]);
    expect(weekPhases("2027-01-25", phaseOn)).toEqual([
      { kind: "gap", from: 0, span: 4 },
      { kind: "phase", phase: exams, from: 4, span: 3, continuesLeft: false, continuesRight: true },
    ]);
  });

  it("parts two periods of one kind by their names, and has nothing for a week without a phase", () => {
    const pieces = weekPhases("2027-03-29", phaseOn) ?? [];
    expect(pieces.map((p) => (p.kind === "phase" ? [p.phase.label, p.from, p.span] : ["gap", p.from, p.span]))).toEqual([
      ["Vorlesungsfrei", 0, 1],
      ["Nachholtermin WS 2026/27", 1, 6],
    ]);
    expect(weekPhases("2026-11-16", phaseOn)).toBeNull();
  });
});

describe("phaseLegend", () => {
  it("names what the month draws in Prüfungen' words", () => {
    expect(phaseLegend(phasesBetween("2027-02-01", "2027-02-28", phaseOn)).map((e) => e.label)).toEqual(["Prüfungsphase", "vorlesungsfrei"]);
    expect(phaseLegend([resit, free]).map((e) => [e.label, e.estimated])).toEqual([
      ["Prüfungsphase (geschätzt)", true],
      ["vorlesungsfrei", false],
    ]);
    expect(phaseLegend([exams, resit]).map((e) => e.label)).toEqual(["Prüfungsphase", "geschätzt"]);
    expect(phaseLegend([])).toEqual([]);
  });

  it("says where the time without lectures is only estimated, as the month dashes it (it looked published, review 22.11.)", () => {
    const guessed: DayPhase = { kind: "lectureFree", label: "Vorlesungsfrei", estimated: true };
    expect(phaseLegend([guessed]).map((e) => [e.label, e.estimated])).toEqual([["vorlesungsfrei (geschätzt)", true]]);
    // A month where a published semester meets an unpublished one draws both.
    expect(phaseLegend([free, guessed]).map((e) => e.label)).toEqual(["vorlesungsfrei", "vorlesungsfrei (geschätzt)"]);
  });
});

/** A band's room as `MonthGrid` measures it: `width` points for the name at text size `scale`, 6.1 pt an average letter. */
const room = (width: number, scale = 1) => ({ perLine: Math.max(1, Math.floor(width / (6.1 * scale))), width, size: 12 * scale });

describe("bandLabel", () => {
  // Review 22.11.: on an iPad in portrait (about 90 pt a day) the one-line band named Tag der Arbeit "Tag" and Christi
  // Himmelfahrt "Christi"; as chips on main they read whole in two lines.
  it("names a one-day band whole in two lines where a day holds 11 letters a line", () => {
    expect(bandLabel("Christi Himmelfahrt", room(76))).toEqual({ label: "Christi Himmelfahrt", lines: 2 });
    expect(bandLabel("Tag der Arbeit", room(70))).toEqual({ label: "Tag der Arbeit", lines: 2 });
    expect(bandLabel("Tag der Arbeit", room(76, 1.6))).toEqual({ label: "Tag der Arbeit", lines: 2 });
    expect(bandLabel("Tag der Arbeit", room(125))).toEqual({ label: "Tag der Arbeit", lines: 1 });
  });

  it("shows the whole name or none, never its first words, at any width", () => {
    const names = ["Christi Himmelfahrt", "Tag der Arbeit", "Klausurphase Haupttermin WS 2026/27", "Weihnachtspause", "Fronleichnam", "Vorlesungsfrei"];
    for (const name of names)
      for (const scale of [1, 1.35, 1.6])
        for (let width = 6; width <= 400; width++) {
          const shown = bandLabel(name, room(width, scale));
          if (shown) expect(shown.label, `${name} at ${width} pt, ${scale}`).toBe(name);
          expect(shown === null || shown.lines <= 2, `${name} at ${width} pt, ${scale}`).toBe(true);
        }
    expect(bandLabel("Christi Himmelfahrt", room(31))).toBeNull();
  });

  it("names a band only where each of its words fits a line, so none breaks inside a word", () => {
    // Review 22.11.: Ostermontag and Karfreitag have no break of their own (soft hyphens from 12 letters), and the band drew
    // "Ostermonta" over "g" in a 590-pt Split View half, "Ostermont" over "ag" in iPad portrait at text size 1.6 (April 2028).
    for (let width = 6; width < 67; width++) expect(bandLabel("Ostermontag", room(width)), `${width}`).toBeNull();
    for (let width = 6; width < 57; width++) expect(bandLabel("Karfreitag", room(width)), `${width}`).toBeNull();
    expect(bandLabel("Karfreitag", room(61))).toEqual({ label: "Karfreitag", lines: 1 });
    // A long word breaks where German hyphenation lets it: "Fronleich-" over "nam".
    expect(bandLabel("Fronleichnam", room(63))).toEqual({ label: "Fronleichnam", lines: 2 });
  });

  it("weighs a word by its letters' widths, not their count", () => {
    // Review 23.11.: "Ostermontag" is wider than eleven average letters (O, m, g), so a room of eleven held the count, not the
    // word: "Ostermonta" over "g" at a 750-pt window and text size 1.23, 808 pt at 1.35, 925–931 pt at 1.6 (April 2028).
    expect(bandLabel("Ostermontag", room(11 * 6.1 * 1.35 + 1, 1.35))).toBeNull();
    expect(bandLabel("Ostermontag", room(110, 1.35))).toEqual({ label: "Ostermontag", lines: 1 });
    expect(bandLabel("Ostermontag", room(11 * 6.1 * 1.23 + 1, 1.23))).toBeNull();
    expect(bandLabel("Ostermontag", room(11 * 6.1 * 1.6 + 1, 1.6))).toBeNull();
    // "Himmelfahrt" too, by less; "Karfreitag" is narrower than its ten letters and keeps its name where ten fit.
    expect(bandLabel("Christi Himmelfahrt", room(68))).toBeNull();
    expect(bandLabel("Christi Himmelfahrt", room(72))).toEqual({ label: "Christi Himmelfahrt", lines: 2 });
    expect(bandLabel("Karfreitag", room(10 * 6.1 * 1.35, 1.35))).toEqual({ label: "Karfreitag", lines: 1 });
  });
});
