import { describe, expect, it } from "vitest";
import { atLuminance, contrast, toOkLab } from "./colour";
import { FIELD_LUMINANCE, LOOKS, MODULE_COLOURS, ON_FIELD, PALETTES, schemeOf } from "./palette";
import { themeFor } from "./theme";

/**
 * The pairs the screens draw together, in all four looks: every text tone ≥ 4.5:1 on every surface,
 * the marks a student must see (an on switch, a progress bar's fill, the ring round a chosen segment) ≥ 3:1 on what they lie on.
 */
const pairs = LOOKS.flatMap((look) => {
  const p = PALETTES[look];
  const surfaces = { bg: p.bg, card: p.card, surface2: p.surface2 };
  const text = (["text", "muted", "faint"] as const).flatMap((tone) =>
    Object.entries(surfaces).map(([name, surface]) => ({
      look,
      what: `${tone} on ${name}`,
      ratio: contrast(p[tone], surface),
      least: 4.5,
    })),
  );
  const marks = [
    { what: "progress on track", fg: p.progress, bg: p.track },
    { what: "progress on card", fg: p.progress, bg: p.card },
    { what: "switchOn on track", fg: p.switchOn, bg: p.track },
    { what: "switchOn on card", fg: p.switchOn, bg: p.card },
    { what: "selectionRing on surface2", fg: themeFor(look).selectionRing, bg: p.surface2 },
    { what: "selectionRing on card", fg: themeFor(look).selectionRing, bg: p.card },
  ].map(({ what, fg, bg }) => ({ look, what, ratio: contrast(fg, bg), least: 3 }));
  const stage = [
    { look, what: "onStage on stage", ratio: contrast(p.onStage, p.stage), least: 4.5 },
    { look, what: "onStageMuted on stage", ratio: contrast(p.onStageMuted, p.stage), least: 4.5 },
    { look, what: "a step done beside one to come", ratio: contrast(p.onStage, p.stageTrack), least: 3 },
  ];
  return [...text, ...marks, ...stage];
});

describe("a chosen segment or chip", () => {
  it.each(LOOKS)("%s: blue, not grey (it read as switched off), its label 4.5:1", (look) => {
    const { selection, onSelection } = PALETTES[look];
    const { a, b } = toOkLab(selection);
    expect(Math.hypot(a, b)).toBeGreaterThan(0.02);
    expect(b).toBeLessThan(0);
    expect(contrast(onSelection, selection)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("a page's own field in a module's colour", () => {
  it.each(LOOKS)("%s: words and an amber change on it 4.5:1, print on a plate too", (look) => {
    for (const colour of MODULE_COLOURS[look]) {
      const field = atLuminance(colour, FIELD_LUMINANCE[schemeOf(look)]);
      expect(contrast(ON_FIELD.ink, field)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ON_FIELD.amber, field)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(field, ON_FIELD.paper)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("the colours the screens draw together", () => {
  it.each(pairs)("$look: $what", ({ ratio, least }) => {
    expect(ratio).toBeGreaterThanOrEqual(least);
  });
});
