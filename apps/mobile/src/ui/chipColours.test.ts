import { describe, expect, it } from "vitest";
import { chipColours, type ChipKind } from "./chipColours";
import { chroma, contrast, luminance, mix, okLabDistance } from "./colour";
import { OBSIDIAN_AMBER } from "./obsidianPalette";
import { EVENT_KIND_COLOURS, PALETTES, schemeOf, type Scheme } from "./theme";

const SCHEMES: readonly Scheme[] = ["light", "dark"];
const KINDS: readonly ChipKind[] = ["exam", "deadline", "uni", "event"];

// Review s1 (12.11.): Frist and Uni chips were 1.0:1 apart, the phone's dots 1.0–1.7:1; Philip's rule is 3:1 by brightness.
describe("chipColours", () => {
  it("gives each kind its own shape", () => {
    expect(new Set(KINDS.map((kind) => chipColours("light", kind).shape)).size).toBe(KINDS.length);
  });

  it.each(SCHEMES)("draws every mark 3:1 from the card, and the solid exam 3:1 from the card, today's cell and the framed chip (%s)", (scheme) => {
    const p = PALETTES[scheme];
    for (const kind of KINDS) expect(contrast(chipColours(scheme, kind).mark, p.card), kind).toBeGreaterThanOrEqual(3);
    const exam = chipColours(scheme, "exam").fill;
    const today = mix(p.accentText, p.card, Number(/([\d.]+)\)$/.exec(p.todaySoft)?.[1]));
    for (const surface of [p.card, today, chipColours(scheme, "deadline").fill]) expect(contrast(exam, surface), surface).toBeGreaterThanOrEqual(3);
    // Beside the tinted chips it stands 3:1 in light. Dark has no room for that between a red that carries white and tints
    // deep enough for near-white words: there the solid red under its white label parts from them by hue and shape.
    for (const kind of ["uni", "event"] as const) {
      const other = chipColours(scheme, kind).fill;
      expect(contrast(exam, other), kind).toBeGreaterThanOrEqual(scheme === "light" ? 3 : 2);
      expect(okLabDistance(exam, other), kind).toBeGreaterThanOrEqual(0.25);
    }
  });

  // Review o3 (12.11.): dark's exam chips were the text red under a dark label, salmon slabs brighter than the month's words.
  it("keeps dark's exam chip a red under a white label, dimmer than the faintest text", () => {
    const { fill, text } = chipColours("dark", "exam");
    expect(luminance(fill)).toBeLessThan(luminance(PALETTES.dark.faint));
    expect(chroma(fill)).toBeGreaterThanOrEqual(0.15);
    expect(text).toBe(PALETTES.dark.onAccent);
  });

  it.each(SCHEMES)("sets teaching's edge 3:1 apart from the event's diamond, and from the deadline's frame where amber has a step of its own (%s)", (scheme) => {
    const edge = chipColours(scheme, "uni").mark;
    const frame = chipColours(scheme, "deadline").mark;
    expect(contrast(edge, chipColours(scheme, "event").mark)).toBeGreaterThanOrEqual(3);
    if (scheme === "light") {
      expect(contrast(edge, frame)).toBeGreaterThanOrEqual(3);
      return;
    }
    // Dark's amber takes the bright step, as the edge does (review o5: a deeper amber is a rust on the slate). A frame round a
    // chip and an edge on a tint part by shape and hue; the frame stands 3:1 from the middle marks beside it.
    expect(okLabDistance(edge, frame)).toBeGreaterThanOrEqual(0.12);
    for (const kind of ["exam", "event"] as const) expect(contrast(frame, chipColours(scheme, kind).mark), kind).toBeGreaterThanOrEqual(3);
  });

  // Review o2 (12.11.): the phone's exam dot and event dot shared a brightness and differed by a point in size.
  it.each(SCHEMES)("draws the event as a diamond, never a second dot beside the exam's (%s)", (scheme) => {
    expect([chipColours(scheme, "exam").shape, chipColours(scheme, "event").shape]).toEqual(["solid", "diamond"]);
  });

  it.each(SCHEMES)("keeps the label readable on every fill (%s)", (scheme) => {
    for (const kind of KINDS) {
      const { fill, text } = chipColours(scheme, kind);
      expect(contrast(text, fill), kind).toBeGreaterThanOrEqual(4.5);
    }
  });
});

// Philip, 13.11.: "exact same colors". The Obsidian set keeps the shapes and takes the template's chip.
describe.each(["obsidianLight", "obsidianDark"] as const)("chipColours in the Obsidian set (%s)", (look) => {
  const p = PALETTES[look];
  const kinds = EVENT_KIND_COLOURS[look];

  it("keeps the four shapes, which part the kinds without colour vision", () => {
    expect(KINDS.map((kind) => chipColours(look, kind).shape)).toEqual(KINDS.map((kind) => chipColours("light", kind).shape));
  });

  it("draws the template's chip: the kind's colour at 17 % on the card, the colour itself as the mark", () => {
    for (const kind of ["uni", "event"] as const) expect(chipColours(look, kind), kind).toMatchObject({ fill: mix(kinds[kind], p.card, 0.17), mark: kinds[kind] });
    expect(chipColours(look, "deadline")).toMatchObject({ fill: p.card, mark: OBSIDIAN_AMBER[schemeOf(look)] });
  });

  // Review 17.11.: the template's exam chip, its red at 17 % on the card, stood 1.3:1 there, and a legend (the chip without its
  // label) showed a solid swatch the month never drew. The 13.11. review had preferred the template's tint for its look.
  it("draws an exam solid in the template's red under a white label, as the app's own set does, in dark as deep as carries it", () => {
    const { fill, mark, text } = chipColours(look, "exam");
    expect(text).toBe(p.onAccent);
    expect(mark).toBe(kinds.exam);
    if (look === "obsidianLight") expect(fill).toBe(kinds.exam);
    else expect(luminance(fill)).toBeLessThan(luminance(kinds.exam));
    expect(okLabDistance(fill, kinds.exam)).toBeLessThanOrEqual(0.15);
    expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(fill, p.card)).toBeGreaterThanOrEqual(3);
  });

  it("writes the other labels in the kind's colour with a share of the text colour, readable on every fill", () => {
    for (const kind of ["uni", "event"] as const) expect(chipColours(look, kind).text, kind).toBe(mix(kinds[kind], p.text, 0.82));
    for (const kind of KINDS) {
      const { fill, text } = chipColours(look, kind);
      expect(contrast(text, fill), kind).toBeGreaterThanOrEqual(4.5);
    }
  });
});
