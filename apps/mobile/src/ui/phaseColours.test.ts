import { describe, expect, it } from "vitest";
import { chipColours } from "./chipColours";
import { contrast, okLabDistance, over } from "./colour";
import { examColours } from "./examSeason";
import { phaseColours } from "./phaseColours";
import { LOOKS, PALETTES, themeFor, type Palette } from "./theme";

/** Today's cell in the month: `todaySoft` over the card, in its own colour (the Obsidian set's is its accent, not `accentText`). */
const todayCell = (p: Palette) => over(p.todaySoft, p.card);

// Philip, 22.11.: "Termine Bildschirm soll klausuren und semesterferien eindeutig darstellen." The Klausurphase was a solid red
// bar like an exam's chip, and the Weihnachtspause a teaching bar.
describe.each(LOOKS)("phaseColours (%s)", (look) => {
  const p = PALETTES[look];
  const c = phaseColours(look);

  it("draws an exam period in Prüfungen' faint band, edged in the exam colour that dashes its estimate there", () => {
    const season = examColours(themeFor(look));
    expect(c.examPeriod.fill).toBe(season.period);
    expect(c.examPeriod.edge).toBe(season.exam);
  });

  it("frames each band 3:1 on the card and on today's cell, and writes its label 4.5:1 on its fill", () => {
    // Review 22.11.: on today's cell the middle step's marks stood 2.73–2.91:1 in the app's colours.
    for (const phase of [c.examPeriod, c.lectureFree]) {
      for (const surface of [p.card, todayCell(p), phase.fill]) expect(contrast(phase.edge, surface), surface).toBeGreaterThanOrEqual(3);
      expect(contrast(phase.text, phase.fill)).toBeGreaterThanOrEqual(4.5);
    }
    // The stripes under the label: its words stay readable on them.
    expect(contrast(c.lectureFree.text, c.lectureFree.hatch)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps an exam's solid chip apart from the period it lies in", () => {
    const exam = chipColours(look, "exam").fill;
    expect(okLabDistance(exam, c.examPeriod.fill)).toBeGreaterThanOrEqual(0.2);
    // Measured 22.11.: 5.7 / 5.2:1 in light, 3.1 / 3.0:1 in dark, where the red is as deep as still carries its white label.
    expect(contrast(exam, c.examPeriod.fill)).toBeGreaterThanOrEqual(look === "dark" || look === "obsidianDark" ? 2.9 : 5);
  });
});
