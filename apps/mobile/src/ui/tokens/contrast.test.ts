import { describe, expect, it } from "vitest";
import { contrast } from "./colour";
import { LOOKS, PALETTES } from "./palette";
import { themeFor } from "./theme";

/**
 * The pairs the screens draw together, in all four looks (docs/design.md › Colours): every text tone ≥ 4.5:1 on every surface,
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
  return [...text, ...marks];
});

describe("the colours the screens draw together", () => {
  it.each(pairs)("$look: $what", ({ ratio, least }) => {
    expect(ratio).toBeGreaterThanOrEqual(least);
  });
});
