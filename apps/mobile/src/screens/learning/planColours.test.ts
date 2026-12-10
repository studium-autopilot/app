import { describe, expect, it } from "vitest";
import { chipColours } from "../../ui/chipColours";
import { contrast } from "../../ui/colour";
import { OBSIDIAN_AMBER } from "../../ui/obsidianPalette";
import { EVENT_KIND_COLOURS, PALETTES, schemeOf } from "../../ui/theme";
import { planColours, type PlanColours } from "./planColours";

const SCHEMES = ["light", "dark"] as const;

const drawn = (c: PlanColours) => [c.understood, c.overdue, c.open, c.exam];

describe("planColours", () => {
  for (const scheme of SCHEMES) {
    it(`sets every mark and the open outline 3:1 on the card, in ${scheme}`, () => {
      const c = planColours(scheme);
      expect(c.exam).toBe(chipColours(scheme, "exam").fill);
      for (const colour of drawn(c)) expect(contrast(colour, PALETTES[scheme].card), colour).toBeGreaterThanOrEqual(3);
    });
  }

  it("fills overdue in light, 3:1 from understood by brightness", () => {
    const c = planColours("light");
    expect(c.overdueOutlined).toBe(false);
    expect(contrast(c.understood, c.overdue)).toBeGreaterThanOrEqual(3);
  });

  // Review o5 (13.11.): filled a step from understood, dark's overdue was a burnt orange; a clear amber is as bright as the green.
  it("draws overdue as a line in dark, where its amber is as bright as understood, 3:1 brighter than open's line", () => {
    const c = planColours("dark");
    expect(c.overdueOutlined).toBe(true);
    expect(contrast(c.understood, c.overdue)).toBeLessThan(3);
    expect(contrast(c.overdue, c.open)).toBeGreaterThanOrEqual(3);
  });

  // Philip, 13.11.: "exact same colors". There understood and overdue part by hue, and open stays an outline.
  it.each(["obsidianLight", "obsidianDark"] as const)("takes the template's green and amber themselves in the Obsidian set, overdue filled, each 3:1 on the card (%s)", (look) => {
    const p = PALETTES[look];
    const c = planColours(look);
    // An exam's dot is the exam colour itself, as the set's marks are (its chip in dark is a deeper red that carries white).
    expect(c).toEqual({ understood: p.good, overdue: OBSIDIAN_AMBER[schemeOf(look)], overdueOutlined: false, open: p.faint, exam: EVENT_KIND_COLOURS[look].exam });
    for (const colour of drawn(c)) expect(contrast(colour, p.card), colour).toBeGreaterThanOrEqual(3);
  });
});
