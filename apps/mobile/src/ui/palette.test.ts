import { describe, expect, it } from "vitest";
import { chroma, contrast, hue, luminance, mix, okLabDistance, toOkLab } from "./colour";
import { CATEGORY_COLOURS, EVENT_KIND_COLOURS, MODULE_COLOURS, PALETTES, tint, type Scheme } from "./theme";

const SCHEMES: readonly Scheme[] = ["light", "dark"];

// What the palette is for (Philip, 12.11.: "clean modern but with color. No underground vibe but professional"): quiet surfaces
// with a trace of the accent's blue, and clear colour kept for what it means. Readability and the distances between colours are
// in theme.test.ts; these hold the character.
describe.each(SCHEMES)("the palette (%s)", (scheme) => {
  const p = PALETTES[scheme];
  const { neutral, ...categories } = CATEGORY_COLOURS[scheme];
  const modules = MODULE_COLOURS[scheme];
  const meanings = [...Object.values(categories), EVENT_KIND_COLOURS[scheme].event, ...modules, p.good];

  it("keeps surfaces and text tones quiet and on the blue side, never warm", () => {
    for (const colour of [p.bg, p.card, p.surface2, p.border, p.borderStrong, p.text, p.muted, p.faint, neutral]) {
      expect(chroma(colour), colour).toBeLessThanOrEqual(0.05);
      // OKLab b: yellow above zero, blue below. A white card sits at zero.
      expect(toOkLab(colour).b, colour).toBeLessThan(0.001);
    }
    // The night is a slate, not a blue: its surfaces stay well under the colour of anything that means something.
    if (scheme === "dark") for (const colour of [p.bg, p.card, p.surface2, p.border, p.borderStrong]) expect(chroma(colour), colour).toBeLessThanOrEqual(0.025);
  });

  it("lifts a card off the page: surfaces get lighter from back to front in dark, and the card is the lightest in light", () => {
    const steps = [p.bg, p.surface2, p.border, p.borderStrong].map(luminance);
    const sorted = [...steps].sort((a, b) => (scheme === "dark" ? a - b : b - a));
    expect(steps).toEqual(sorted);
    expect(luminance(p.card)).toBeGreaterThan(luminance(p.bg));
    if (scheme === "dark") expect(luminance(p.surface2)).toBeGreaterThan(luminance(p.card));
  });

  it("marks a surface on the page once: a line round the white card in light, the fill's step alone in dark", () => {
    if (scheme === "light") {
      expect(p.frame).toBe(p.border);
      expect(contrast(p.frame, p.bg)).toBeGreaterThanOrEqual(1.2);
      return;
    }
    expect(p.frame).toBe(p.card);
    // Without a line the card stands by its fill: a clear step above the page, as today's column is above the card.
    expect(contrast(p.card, p.bg)).toBeGreaterThanOrEqual(1.15);
    const today = mix(p.accentText, p.card, Number(/([\d.]+)\)$/.exec(p.todaySoft)?.[1]));
    expect(contrast(today, p.card)).toBeGreaterThanOrEqual(1.14);
  });

  it("has one blue accent: the fill and its text tone share the icon's hue", () => {
    for (const colour of [p.accent, p.accentText]) {
      expect(hue(colour), colour).toBeGreaterThanOrEqual(250);
      expect(hue(colour), colour).toBeLessThanOrEqual(272);
    }
    expect(chroma(p.accent)).toBeGreaterThanOrEqual(0.15);
  });

  it("gives every category, kind, module and state a clear colour, none of them neon", () => {
    for (const colour of [...meanings, p.accentText]) expect(chroma(colour), colour).toBeGreaterThanOrEqual(0.08);
    // Light colours on a dark page glare from about 0.2.
    if (scheme === "dark") for (const colour of [...meanings, p.accentText]) expect(chroma(colour), colour).toBeLessThanOrEqual(0.18);
  });

  it("fills the week's lectures with colour, every box equally heavy whatever its hue", () => {
    const fills = modules.map((colour) => tint(scheme, colour, "lecture"));
    for (const fill of fills) expect(chroma(fill), fill).toBeGreaterThanOrEqual(scheme === "light" ? 0.045 : 0.05);
    const lightness = fills.map((fill) => toOkLab(fill).l);
    expect(Math.max(...lightness) - Math.min(...lightness)).toBeLessThanOrEqual(0.02);
    // A deep block in dark is still a block of colour: several times the card's trace of blue, and seen on page and card.
    if (scheme === "dark") for (const fill of fills) expect(chroma(fill), fill).toBeGreaterThanOrEqual(2.5 * chroma(p.card));
    for (const fill of fills) for (const surface of [p.bg, p.card]) expect(okLabDistance(fill, surface), fill).toBeGreaterThanOrEqual(0.1);
  });

  it("keeps a week of lectures quieter than the page's words in dark: a deep block, not a lit one", () => {
    if (scheme !== "dark") return;
    for (const colour of modules) {
      const fill = tint(scheme, colour, "lecture");
      expect(contrast(fill, p.card), fill).toBeLessThanOrEqual(1.6);
      expect(luminance(fill), fill).toBeLessThan(luminance(p.borderStrong));
    }
    // At that depth the blocks still say which module: on average they carry more colour than a lecture's pastel in light.
    const mean = (fills: readonly string[]) => fills.reduce((sum, fill) => sum + chroma(fill), 0) / fills.length;
    expect(mean(modules.map((colour) => tint(scheme, colour, "lecture")))).toBeGreaterThan(mean(MODULE_COLOURS.light.map((colour) => tint("light", colour, "lecture"))));
  });

  // On the deeper page these fills, mixed over it, came out darker than the card (an exercise) or level with it (a changed session).
  it("lifts the week's outlined and changed boxes off the card in dark, the changed one by a clear step", () => {
    if (scheme !== "dark") return;
    for (const colour of modules) expect(luminance(tint(scheme, colour, "outlined")), colour).toBeGreaterThan(luminance(p.card));
    expect(contrast(tint(scheme, p.warn, "exception"), p.card)).toBeGreaterThanOrEqual(1.2);
  });

  it("fills amber as a yellow in light and as a lifted surface in dark, never beige, brown or a warm grey", () => {
    const fills = [tint(scheme, p.warn, "soft", p.card), tint(scheme, p.warn, "exception"), tint(scheme, p.warn, "chip", p.card), tint(scheme, p.warn, "lecture", p.card)];
    for (const fill of fills) {
      if (scheme === "dark") {
        // As quiet as the surfaces and in their hue, and lighter than what it lies on.
        expect(chroma(fill), fill).toBeLessThanOrEqual(0.05);
        expect(Math.abs(hue(fill) - hue(p.card)), fill).toBeLessThanOrEqual(15);
        expect(toOkLab(fill).l, fill).toBeGreaterThan(toOkLab(p.card).l);
        continue;
      }
      expect(chroma(fill), fill).toBeGreaterThanOrEqual(0.035);
      expect(hue(fill), fill).toBeGreaterThanOrEqual(85);
      expect(hue(fill), fill).toBeLessThanOrEqual(105);
    }
  });

  it("draws amber as a bar lighter than it writes in light, 3:1 on the card and on a track, and in the text amber in dark", () => {
    if (scheme === "dark") {
      expect(p.warnBar).toBe(p.warn);
      return;
    }
    expect(luminance(p.warnBar)).toBeGreaterThan(luminance(p.warn));
    expect(Math.abs(hue(p.warnBar) - hue(p.warn))).toBeLessThanOrEqual(5);
    for (const surface of [p.card, p.surface2]) expect(contrast(p.warnBar, surface), surface).toBeGreaterThanOrEqual(3);
  });

  // Light's bar amber is too light for a line: a planned range's dashed outline stood 2.7:1 on the band it crosses.
  it("draws amber as a line in the amber that writes, 3:1 on a track and on the band of a range", () => {
    for (const surface of [p.surface2, p.border]) expect(contrast(p.warn, surface), surface).toBeGreaterThanOrEqual(3);
  });

  // Review o3 (12.11.): dark's switches were tracks in the text green, the brightest objects on Einstellungen.
  it("draws a switch that is on in the done green, deep enough for the white thumb and dimmer than the page's words", () => {
    expect(Math.abs(hue(p.switchOn) - hue(p.good))).toBeLessThanOrEqual(5);
    expect(chroma(p.switchOn)).toBeGreaterThanOrEqual(0.1);
    expect(contrast("#ffffff", p.switchOn)).toBeGreaterThanOrEqual(4.5);
    for (const surface of [p.card, p.bg, p.surface2]) expect(contrast(p.switchOn, surface), surface).toBeGreaterThanOrEqual(3);
    if (scheme === "light") expect(p.switchOn).toBe(p.good);
    else expect(luminance(p.switchOn)).toBeLessThan(luminance(p.faint));
  });

  // Light's chosen label stood 5.9:1 on its fill beside unselected labels at 6.2:1 on the track.
  it("writes the chosen segment's label stronger on its fill than the others on the track", () => {
    expect(contrast(p.onSelection, p.selection)).toBeGreaterThan(contrast(p.muted, p.surface2));
    if (scheme === "light") expect(Math.abs(hue(p.onSelection) - hue(p.accent))).toBeLessThanOrEqual(5);
  });

  it("keeps a symbol 3:1 on its own soft tint, as in date blocks and symbol circles", () => {
    for (const colour of [...meanings, neutral]) expect(contrast(colour, tint(scheme, colour, "soft", p.card)), colour).toBeGreaterThanOrEqual(3);
  });
});
