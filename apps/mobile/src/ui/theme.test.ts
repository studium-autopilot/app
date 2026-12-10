import { describe, expect, it } from "vitest";
import { atLuminance, chroma, contrast, hue, luminance, mix, okLabDistance, shade, toOkLab } from "./colour";
import { CATEGORY_COLOURS, EVENT_KIND_COLOURS, MARK_COLOURS, MARK_LUMINANCE, MODULE_COLOURS, PALETTES, edgeColour, ink, leadColour, markStep, softFrame, tint, type Look, type MarkKey, type Palette, type Scheme } from "./theme";

const SCHEMES: readonly Scheme[] = ["light", "dark"];
const LOOKS: readonly Look[] = ["light", "dark", "obsidianLight", "obsidianDark"];

const pairs = <T>(list: readonly T[]): [T, T][] => list.flatMap((a, i) => list.slice(i + 1).map((b): [T, T] => [a, b]));

const alpha = (rgba: string) => Number(/([\d.]+)\)$/.exec(rgba)?.[1]);

/** A selected row or a "recommended" button on a surface: `accentSoft` is the accent's text tone at an alpha. */
const selectedRow = (p: Palette, surface: string) => mix(p.accentText, surface, alpha(p.accentSoft));

/** Today's column in the week grid, on the card. */
const todayColumn = (p: Palette) => mix(p.accentText, p.card, alpha(p.todaySoft));

describe.each(SCHEMES)("theme (%s)", (scheme) => {
  const p = PALETTES[scheme];
  const kinds = Object.values(EVENT_KIND_COLOURS[scheme]);
  const modules = MODULE_COLOURS[scheme];
  const { neutral, ...categories } = CATEGORY_COLOURS[scheme];
  /** Every soft tint a caption can sit on: tiles, date blocks, a module's block. */
  const softTints = [...Object.values(categories), neutral, ...kinds, ...modules, p.good].map((colour) => tint(scheme, colour, "soft", p.card));

  it("keeps text, muted, faint and links readable on page, card and the second surface", () => {
    for (const surface of [p.bg, p.card, p.surface2]) {
      for (const colour of [p.text, p.muted, p.faint, p.accentText]) expect(contrast(colour, surface), `${colour} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("puts white text on the accent fill at 4.5:1 or more, and the fill 3:1 on page and card (a main button, the Studienreise's pin)", () => {
    expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
    for (const surface of [p.bg, p.card]) expect(contrast(p.accent, surface), surface).toBeGreaterThanOrEqual(3);
  });

  it("tells a chosen chip from a recommended button and a selected row beside it (OKLab ≥ 0.09)", () => {
    expect(okLabDistance(p.selection, selectedRow(p, p.card))).toBeGreaterThanOrEqual(0.09);
  });

  it("fills a chosen segment or chip in a tone of the accent: readable, apart from its track and the card, quieter than the accent's fill", () => {
    expect(contrast(p.onSelection, p.selection)).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(hue(p.selection) - hue(p.accent))).toBeLessThanOrEqual(5);
    for (const surface of [p.surface2, p.card]) {
      expect(okLabDistance(p.selection, surface), surface).toBeGreaterThanOrEqual(0.09);
      // The accent's fill is for a screen's one main action; a chosen segment stands at most half as far from the surface.
      expect(okLabDistance(p.selection, surface), surface).toBeLessThanOrEqual(okLabDistance(p.accent, surface) * 0.6);
    }
  });

  it("tells event kinds apart at a glance (OKLab ≥ 0.2)", () => {
    for (const [a, b] of pairs(kinds)) expect(okLabDistance(a, b), `${a} ${b}`).toBeGreaterThanOrEqual(0.2);
  });

  it("keeps module colours apart (≥ 0.1) and away from warn (≥ 0.12)", () => {
    for (const [a, b] of pairs(modules)) expect(okLabDistance(a, b), `${a} ${b}`).toBeGreaterThanOrEqual(0.1);
    for (const colour of modules) expect(okLabDistance(colour, p.warn), colour).toBeGreaterThanOrEqual(0.12);
  });

  it("draws edges that stand out against the card (≥ 3:1)", () => {
    for (const colour of [...modules, ...kinds, p.warn]) expect(contrast(colour, p.card), colour).toBeGreaterThanOrEqual(3);
  });

  it("draws a framing line (a tile's edge, an outlined box's frame) 3:1 on page, card and today's column: the colour itself in light, quieter than its label in dark", () => {
    for (const colour of [...Object.values(categories), neutral, ...modules]) {
      const line = edgeColour(scheme, colour);
      for (const surface of [p.bg, p.card, todayColumn(p)]) expect(contrast(line, surface), `${colour} on ${surface}`).toBeGreaterThanOrEqual(3);
      if (scheme === "light") {
        expect(line).toBe(colour);
        continue;
      }
      // Well under the label's brightness, and still that colour.
      expect(contrast(colour, line), colour).toBeGreaterThanOrEqual(1.5);
      if (colour !== neutral) expect(Math.abs(hue(line) - hue(colour)), colour).toBeLessThanOrEqual(8);
    }
    // An outlined box's frame also stands 3:1 on the box's own fill.
    for (const colour of modules) expect(contrast(edgeColour(scheme, colour), tint(scheme, colour, "outlined")), colour).toBeGreaterThanOrEqual(3);
  });

  it("writes a week box's first line in the text colour in light, and in dark in the module's colour, brighter than the room under it", () => {
    for (const colour of modules) {
      const written = leadColour(scheme, colour);
      if (scheme === "light") {
        expect(written).toBe(p.text);
        continue;
      }
      expect(Math.abs(hue(written) - hue(colour)), colour).toBeLessThanOrEqual(2);
      // Lifted, a blue or a violet pales; 0.08 is still that colour, not a grey.
      expect(chroma(written), colour).toBeGreaterThanOrEqual(0.08);
      // On a lecture's block, an outlined box and a widget's block (on the card).
      for (const fill of [tint(scheme, colour, "lecture"), tint(scheme, colour, "outlined"), tint(scheme, colour, "lecture", p.card)]) {
        expect(contrast(written, fill), `${colour} on ${fill}`).toBeGreaterThanOrEqual(5.5);
        // The line in colour leads: a clear step above the muted line below it.
        expect(contrast(written, fill) / contrast(p.muted, fill), `${colour} on ${fill}`).toBeGreaterThanOrEqual(1.15);
      }
    }
  });

  it("keeps a lecture's room readable on its fill: the text colour on the pastel in light, muted on the deep block in dark", () => {
    const room = scheme === "light" ? p.text : p.muted;
    for (const colour of modules) expect(contrast(room, tint(scheme, colour, "lecture")), colour).toBeGreaterThanOrEqual(4.5);
  });

  it("shows a selected row against page and card (OKLab ≥ 0.06) and keeps its words readable", () => {
    for (const surface of [p.bg, p.card]) {
      const row = selectedRow(p, surface);
      expect(okLabDistance(row, surface), surface).toBeGreaterThanOrEqual(0.06);
      for (const colour of [p.text, p.muted, p.accentText]) expect(contrast(colour, row), `${colour} on ${row}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps text readable on every tint (≥ 4.5:1)", () => {
    const tints = [
      ...modules.flatMap((colour) => [tint(scheme, colour, "lecture"), tint(scheme, colour, "outlined"), tint(scheme, colour, "chip", p.card)]),
      ...kinds.flatMap((colour) => [tint(scheme, colour, "chip", p.card), tint(scheme, colour, "lecture", p.card)]),
      ...[...Object.values(categories), p.good].map((colour) => tint(scheme, colour, "chip", p.card)),
      tint(scheme, p.accentText, "soft", p.card),
      tint(scheme, p.warn, "exception"),
      ...softTints,
    ];
    for (const surface of tints) expect(contrast(p.text, surface), surface).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps muted and faint captions readable on every soft tint, and muted on an outlined box", () => {
    for (const surface of softTints) {
      for (const colour of [p.muted, p.faint]) expect(contrast(colour, surface), `${colour} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const colour of modules) expect(contrast(p.muted, tint(scheme, colour, "outlined")), colour).toBeGreaterThanOrEqual(4.5);
  });

  it("writes a date block's day and a module's code 4.5:1 on the block's own tint, in the block's hue", () => {
    // What a date block or a code block can stand for: a kind of date, a state of a change, a module, or nothing (text).
    for (const colour of [...kinds, p.warn, p.info, p.good, p.text, ...modules]) {
      const fill = tint(scheme, colour, "soft", p.card);
      const written = ink(scheme, colour, fill);
      expect(contrast(written, fill), colour).toBeGreaterThanOrEqual(4.5);
      // Moved in brightness only as far as needed: still the colour of the edge and the chip beside it.
      expect(okLabDistance(written, colour), colour).toBeLessThanOrEqual(0.1);
    }
  });

  it("leaves a colour as it is wherever it already stands 4.5:1 on the fill", () => {
    for (const colour of [kinds[0]!, p.warn, p.text]) expect(ink(scheme, colour, tint(scheme, colour, "soft", p.card))).toBe(colour);
  });

  it("keeps a changed session's amber words readable on its fill in the week grid", () => {
    expect(contrast(p.warn, tint(scheme, p.warn, "exception"))).toBeGreaterThanOrEqual(4.5);
  });

  it("tells the categories apart (OKLab ≥ 0.1) and keeps them and neutral readable as labels on page, card and their own tint", () => {
    for (const [a, b] of pairs(Object.values(categories))) expect(okLabDistance(a, b), `${a} ${b}`).toBeGreaterThanOrEqual(0.1);
    for (const colour of [...Object.values(categories), neutral]) {
      for (const surface of [p.bg, p.card, tint(scheme, colour, "soft", p.card)]) expect(contrast(colour, surface), `${colour} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the accent apart from every category (OKLab ≥ 0.1), so a selection never reads as a kind of thing", () => {
    for (const colour of Object.values(categories)) expect(okLabDistance(p.accentText, colour), colour).toBeGreaterThanOrEqual(0.1);
  });

  it("keeps the status colours readable as text on the card (≥ 4.5:1)", () => {
    for (const colour of [p.good, p.warn, p.bad, p.info]) expect(contrast(colour, p.card), colour).toBeGreaterThanOrEqual(4.5);
  });

  it("sets marks 3:1 from the card and 3:1 between the strong and the middle step", () => {
    const marks = Object.entries(MARK_COLOURS[scheme]) as [MarkKey, string][];
    for (const [key, colour] of marks) expect(contrast(colour, p.card), key).toBeGreaterThanOrEqual(3);
    const strong = marks.filter(([key]) => markStep(key, scheme) === "strong");
    const middle = marks.filter(([key]) => markStep(key, scheme) === "middle");
    // Amber changes sides in dark: between the card and the bright step it is a brown.
    expect(strong.map(([key]) => key).sort()).toEqual(scheme === "light" ? ["good", "teaching"] : ["deadline", "good", "teaching", "warn"]);
    for (const [a, x] of strong) for (const [b, y] of middle) expect(contrast(x, y), `${a} ${b}`).toBeGreaterThanOrEqual(3);
  });

  it("keeps a mark's hue: marks of one step stay told apart by hue (OKLab ≥ 0.08, amber from the greens ≥ 0.12)", () => {
    const { exam, deadline, teaching, good } = MARK_COLOURS[scheme];
    expect(okLabDistance(exam, deadline)).toBeGreaterThanOrEqual(0.08);
    expect(okLabDistance(exam, teaching)).toBeGreaterThanOrEqual(0.08);
    // Dark's amber shares the bright step with the greens.
    for (const green of [teaching, good]) expect(okLabDistance(deadline, green), green).toBeGreaterThanOrEqual(0.12);
  });

  // Review o3 (12.11.): the amber marks were the text ambers' shades, a caramel in light and a mustard olive in dark. Review o5
  // (13.11.): dark's own start, at the step nearer the card, was a burnt orange.
  it("draws the amber marks as a clear amber: light's from its own start, dark's the text amber at the bright step", () => {
    const { deadline, warn } = MARK_COLOURS[scheme];
    expect(deadline).toBe(warn);
    // The bright step holds less chroma than a mark's depth: sRGB's amber thins toward white.
    expect(chroma(warn)).toBeGreaterThanOrEqual(scheme === "light" ? 0.15 : 0.125);
    if (scheme === "light") {
      expect(hue(warn)).toBeGreaterThanOrEqual(50);
      expect(hue(warn)).toBeLessThanOrEqual(68);
      return;
    }
    expect(Math.abs(hue(warn) - hue(p.warn))).toBeLessThanOrEqual(3);
    expect(luminance(warn)).toBeCloseTo(MARK_LUMINANCE.dark.strong, 2);
  });
});

describe.each(LOOKS)("a row with something new (%s)", (look) => {
  const p = PALETTES[look];
  const row = tint(look, p.info, "row", p.card);

  it("keeps every word of a document's row readable on its tint: title, meta, faint end, neu, links", () => {
    for (const colour of [p.text, p.muted, p.faint, p.info, p.accentText]) expect(contrast(colour, row), `${colour} on ${row}`).toBeGreaterThanOrEqual(4.5);
  });

  it("reads as its colour, not grey: a thin blue over the Obsidian cream card was #eff0ef, a pressed row", () => {
    expect(chroma(row), row).toBeGreaterThanOrEqual(0.012);
    expect(Math.abs(hue(row) - hue(p.info)), row).toBeLessThan(25);
  });

  it("stands apart from the card, and a diff's new words apart from it, so a changed sentence reads on a tinted row", () => {
    expect(okLabDistance(row, p.card)).toBeGreaterThanOrEqual(0.015);
    expect(okLabDistance(tint(look, p.info, "soft", p.card), row)).toBeGreaterThanOrEqual(0.015);
  });
});

describe("softFrame", () => {
  it("frames dark's amber fill, a slate that can't say amber, in the amber that writes on it: 3:1 on the fill and the card", () => {
    const p = PALETTES.dark;
    const frame = softFrame("dark", p.warn);
    expect(frame).toBe(p.warn);
    for (const surface of [tint("dark", p.warn, "soft", p.card), p.card]) expect(contrast(p.warn, surface), surface).toBeGreaterThanOrEqual(3);
  });

  it.each(LOOKS)("draws no line where the fill says its colour (%s)", (look) => {
    const p = PALETTES[look];
    const colours = [...Object.values(EVENT_KIND_COLOURS[look]), ...MODULE_COLOURS[look], p.good, p.bad, p.info, p.text, ...(look === "dark" ? [] : [p.warn])];
    for (const colour of colours) expect(softFrame(look, colour), colour).toBeNull();
  });
});

describe("colour arithmetic", () => {
  it("mixes and measures as expected", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(okLabDistance("#ffffff", "#ffffff")).toBe(0);
    expect(chroma("#808080")).toBeCloseTo(0, 3);
    expect(hue("#0000ff")).toBeCloseTo(264, 0);
  });

  it("shades a colour to a lightness, keeping its hue and the chroma sRGB has there", () => {
    for (const [colour, lightness] of [["#b71920", 0.72], ["#b71920", 0.3], ["#80d9f7", 0.55], ["#1b56ca", 0.95]] as const) {
      const result = shade(colour, lightness);
      expect(toOkLab(result).l, result).toBeCloseTo(lightness, 2);
      expect(Math.abs(hue(result) - hue(colour)), result).toBeLessThan(2);
      expect(chroma(result), result).toBeLessThanOrEqual(chroma(colour) + 0.005);
    }
    // In gamut, the chroma stays whole; a grey stays grey.
    expect(chroma(shade("#80d9f7", 0.55))).toBeCloseTo(chroma("#80d9f7"), 2);
    expect(shade("#808080", 0.4)).toBe("#484848");
  });

  it("moves a colour to a luminance as a shade, not as a paler mix toward black or white", () => {
    expect(luminance(atLuminance("#b42318", 0.27))).toBeCloseTo(0.27, 2);
    expect(luminance(atLuminance("#357a3a", 0.045))).toBeCloseTo(0.045, 2);
    expect(chroma(atLuminance("#b42318", 0.27))).toBeGreaterThanOrEqual(0.15);
  });
});
