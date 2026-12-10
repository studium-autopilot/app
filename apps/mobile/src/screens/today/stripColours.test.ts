import { describe, expect, it } from "vitest";
import { contrast, luminance, mix } from "../../ui/colour";
import { EVENT_KIND_COLOURS, PALETTES, type Scheme } from "../../ui/theme";
import type { WeekLook } from "../../ui/WeekBox";
import { stripColours } from "./stripColours";

/** What a week is drawn with, whatever its colours. */
const shape = (week: WeekLook) => [week.fill && "fill", week.outline && "outline", week.hatch && "hatch", week.rule && "rule"].filter(Boolean).join("+");
const tone = (week: WeekLook) => week.fill ?? week.outline ?? week.rule ?? "";

describe("stripColours", () => {
  for (const scheme of ["light", "dark"] as Scheme[]) {
    const palette = PALETTES[scheme];
    const kinds = EVENT_KIND_COLOURS[scheme];
    const { ahead, behind } = stripColours(scheme, { lecture: kinds.uni, exam: kinds.exam, neutral: palette.muted });
    const lecture = ahead.lecture.fill!;
    const exam = ahead.exam.fill!;
    const line = ahead.break.outline!;

    it(`sets every fill and line from this week on 3:1 against the card (${scheme})`, () => {
      for (const colour of [lecture, exam, line]) expect(contrast(colour, palette.card), colour).toBeGreaterThanOrEqual(3);
      // The ring of this week, in the text colour on a gap of card colour.
      expect(contrast(palette.text, palette.card)).toBeGreaterThanOrEqual(3);
    });

    // Review o3 (12.11.): dark's lecture weeks took the bright step, 10:1 on the card, the brightest area on Heute.
    it(`keeps the lecture weeks, most of the strip, the step nearer the card, and the exam weeks 3:1 from them (${scheme})`, () => {
      expect(ahead.lecture).toEqual({ fill: lecture });
      expect(ahead.exam).toEqual({ fill: exam });
      expect(contrast(lecture, palette.card)).toBeLessThanOrEqual(3.5);
      expect(contrast(lecture, exam)).toBeGreaterThanOrEqual(3);
      if (scheme === "dark") expect(luminance(lecture)).toBeLessThan(luminance(palette.faint));
    });

    // Module page, 13.11.: a break, filled at the far step, was the strip's strongest cell.
    it(`draws the weeks without teaching as lines in one neutral tone, a break a hatched box, a lecture-free week a rule (${scheme})`, () => {
      expect(ahead.break).toEqual({ outline: line, hatch: line });
      expect(ahead.free).toEqual({ rule: line });
      expect([behind.break, behind.free]).toEqual([ahead.break, ahead.free]);
    });

    // Review o5 (13.11.): the weeks behind were a paler green, 1.7:1 from the green ahead; only their place told them apart.
    it(`keeps a lecture or exam week behind as a line in its colour, an empty box (${scheme})`, () => {
      expect(behind.lecture).toEqual({ outline: lecture, heavy: true });
      expect(behind.exam).toEqual({ outline: exam, heavy: true });
    });

    // Reviewer, 13.11.: a lecture-free week as an outline stood 1.0:1 from the line of a week behind, a grey beside a green.
    it(`parts any two drawings by shape, or 3:1 by brightness, never by hue alone (${scheme})`, () => {
      const drawings = [ahead.lecture, ahead.exam, ahead.break, ahead.free, behind.lecture, behind.exam];
      expect(new Set(drawings.map(shape))).toEqual(new Set(["fill", "outline", "outline+hatch", "rule"]));
      for (const [i, a] of drawings.entries()) {
        for (const b of drawings.slice(i + 1)) {
          if (shape(a) === shape(b)) expect(contrast(tone(a), tone(b)), `${tone(a)} ${tone(b)}`).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }
});

describe.each(["obsidianLight", "obsidianDark"] as const)("stripColours in the Obsidian set (%s)", (look) => {
  const p = PALETTES[look];
  const { ahead, behind } = stripColours(look, { lecture: "#ff0000", exam: "#00ff00", neutral: "#0000ff" });
  const fills = { lecture: mix(p.accentText, p.card, 0.48), break: mix(p.info, p.card, 0.3), exam: mix(p.bad, p.card, 0.3), free: mix(p.text, p.card, 0.07) };
  const kindsOf = Object.keys(fills) as (keyof typeof fills)[];

  it("draws the template's strip whatever colours the caller names: each kind a share of one of its colours on the card", () => {
    for (const kind of kindsOf) expect(ahead[kind], kind).toEqual({ fill: fills[kind] });
  });

  it("fades every week behind to 38 %, whatever its kind, where the app's own set draws a line", () => {
    for (const kind of kindsOf) expect(behind[kind], kind).toEqual({ fill: mix(fills[kind], p.card, 0.38) });
  });
});
