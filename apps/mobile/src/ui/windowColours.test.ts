import { describe, expect, it } from "vitest";
import { chroma, contrast, hue, luminance, mix } from "./colour";
import { OBSIDIAN_AMBER } from "./obsidianPalette";
import { PALETTES, WARN_FILL, schemeOf, type Scheme } from "./theme";
import { windowColours } from "./windowColours";

const CASES = (["light", "dark"] as const).flatMap((scheme: Scheme) => [
  { scheme, registered: false },
  { scheme, registered: true },
]);

// Review o2 (12.11.): the legend said "vor heute heller", but the dark palette drew the part before today darker.
describe("windowColours", () => {
  it.each(CASES)("draws the part behind today nearer the card than the rest ($scheme, registered: $registered)", ({ scheme, registered }) => {
    const { card } = PALETTES[scheme];
    const { ahead, behind } = windowColours(scheme, registered);
    expect(Math.abs(luminance(behind) - luminance(card))).toBeLessThan(Math.abs(luminance(ahead) - luminance(card)));
  });

  it.each(CASES)("sets the two parts 3:1 apart (light's amber 2:1, as far as the track allows), the gone part visible on the track ($scheme, registered: $registered)", ({ scheme, registered }) => {
    const { surface2 } = PALETTES[scheme];
    const { ahead, behind } = windowColours(scheme, registered);
    expect(contrast(behind, surface2)).toBeGreaterThanOrEqual(1.5);
    // Light's amber bar is a mid tone, and nothing 3:1 paler shows on the track: as far apart as the track allows.
    expect(contrast(ahead, behind)).toBeGreaterThanOrEqual(scheme === "light" && !registered ? 2 : 3);
    expect(contrast(ahead, surface2)).toBeGreaterThanOrEqual(3);
  });

  // Review o3 (12.11.): light's open windows were bars in the text amber, a brown on the cool white.
  it("draws an open window in a clear amber in light, not in the text colour", () => {
    const { ahead } = windowColours("light", false);
    expect(luminance(ahead)).toBeGreaterThanOrEqual(1.5 * luminance(PALETTES.light.warn));
    expect(chroma(ahead)).toBeGreaterThanOrEqual(0.14);
    expect(contrast(ahead, PALETTES.light.card)).toBeGreaterThanOrEqual(3);
  });

  it.each(CASES)("keeps the state's colour for what is left, and its hue for what is gone ($scheme, registered: $registered)", ({ scheme, registered }) => {
    const palette = PALETTES[scheme];
    const { ahead, behind } = windowColours(scheme, registered);
    expect(ahead).toBe(registered ? palette.good : palette.warnBar);
    // Amber never fills in dark (design.md, WARN_FILL): its gone part takes the slate's hue instead.
    const own = scheme === "dark" && !registered ? WARN_FILL.dark : ahead;
    expect(Math.abs(hue(behind) - hue(own))).toBeLessThan(20);
  });
});

describe.each(["obsidianLight", "obsidianDark"] as const)("windowColours in the Obsidian set (%s)", (look) => {
  it.each([false, true])("draws what is left in the template's colour and what is gone at 38 %% on the card (registered: %s)", (registered) => {
    const p = PALETTES[look];
    const { ahead, behind } = windowColours(look, registered);
    expect(ahead).toBe(registered ? p.good : OBSIDIAN_AMBER[schemeOf(look)]);
    expect(behind).toBe(mix(ahead, p.card, 0.38));
    expect(Math.abs(luminance(behind) - luminance(p.card))).toBeLessThan(Math.abs(luminance(ahead) - luminance(p.card)));
    expect(contrast(ahead, p.track)).toBeGreaterThanOrEqual(3);
  });
});
