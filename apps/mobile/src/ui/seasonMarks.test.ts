import { describe, expect, it } from "vitest";
import { contrast } from "./colour";
import { examColours, type MarkState } from "./examSeason";
import { legendKinds, legendLabel, markInk, markLook } from "./seasonMarks";
import { seasonLanes } from "./seasonLanes";
import { LOOKS, themeFor } from "./theme";

const KINDS: readonly { state: MarkState; interim: boolean; name: string }[] = [
  { state: "open", interim: false, name: "exam" },
  { state: "open", interim: true, name: "interim test" },
  { state: "past", interim: false, name: "written" },
  { state: "passed", interim: false, name: "passed" },
  { state: "other", interim: false, name: "other sitting" },
  { state: "missed", interim: false, name: "past, not registered" },
];

describe.each(LOOKS)("the season card's marks (%s)", (look) => {
  const theme = themeFor(look);
  const { colors } = theme;
  const c = examColours(theme);
  const card = colors.card;

  // Review V2: the other sitting's tick in `c.other` stood 1.35–1.47:1 on the band and 1.65–1.72:1 on the card.
  it.each(KINDS)("stands 3:1 on the card and on a period's band: $name", (kind) => {
    const ink = markInk(markLook(kind, c, card, 6, 1.5));
    expect(contrast(ink, card)).toBeGreaterThanOrEqual(3);
    expect(contrast(ink, c.period)).toBeGreaterThanOrEqual(3);
  });

  it("parts a mark from a registration bar it stands on by its halo, the card's colour", () => {
    for (const bar of [c.window, c.windowPast]) expect(contrast(card, bar)).toBeGreaterThanOrEqual(3);
  });

  it("keeps bars, bands, their dashed estimates and today's line 3:1 on the card, and today's line on a band", () => {
    // Bars (open, closed, an estimate's dashed outline), a published band's edge, an estimated band's dashed edge.
    for (const edge of [c.window, c.windowPast, c.periodEdge, c.exam]) expect(contrast(edge, card)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.exam, c.period)).toBeGreaterThanOrEqual(3);
    // Today's line; where it crosses a bar its edges of the card's colour part it from the bar.
    expect(contrast(colors.accentText, card)).toBeGreaterThanOrEqual(3);
    expect(contrast(colors.accentText, c.period)).toBeGreaterThanOrEqual(3);
    // The legend's dashed swatch for "geschätzt".
    expect(contrast(colors.faint, card)).toBeGreaterThanOrEqual(3);
  });

  it("draws an exam and its legend swatch in one shape: a filled dot, an interim test a ring, the other sitting a hollow square", () => {
    const [exam, interim, written, , other] = KINDS.map((kind) => markLook(kind, c, card, 6, 1.5));
    expect([exam?.edgeWidth, exam?.fill, exam?.square]).toEqual([0, c.exam, false]);
    // Review 06.12.: the other sitting's ring differed from the interim test's by hue alone; now by shape.
    expect([interim?.edgeWidth, interim?.square, other?.edgeWidth, other?.fill, other?.square]).toEqual([1.5, false, 1.5, card, true]);
    expect(written?.size).toBeLessThan(exam?.size ?? 0);
  });

  it("tells a past exam not registered for from a written one by its hollow (review X1)", () => {
    const [, , written, , , missed] = KINDS.map((kind) => markLook(kind, c, card, 6, 1.5));
    expect([written?.edgeWidth, written?.fill]).toEqual([0, c.past]);
    expect([missed?.edgeWidth, missed?.fill, missed?.edge, missed?.square]).toEqual([1.5, card, c.past, false]);
  });
});

describe("legendLabel", () => {
  it("calls the other sitting 'anderer Termin', never a sitting's name, which names a period (review 06.12.)", () => {
    expect(legendLabel("other")).toBe("anderer Termin");
  });

  it("calls a past exam not registered for 'vorbei', never 'geschrieben' (review X1)", () => {
    expect(legendLabel("missed")).toBe("vorbei");
  });
});

describe("legendKinds", () => {
  it("names what is drawn, each once", () => {
    const season = {
      from: "2026-12-01",
      to: "2027-04-16",
      windows: [],
      marks: [],
      periods: [{ period: { semester: "WS 2026/27", sitting: "resit" as const, start: "2027-03-30", end: "2027-04-10", estimated: true }, registration: null, exams: [], from: 0.8, to: 0.9 }],
    };
    expect(legendKinds(seasonLanes(season, "2026-12-05"))).toEqual(["estimated"]);
  });
});
