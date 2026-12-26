import { mix, PALETTES, SHADOW_BLACK, themeFor, tint, type Theme } from "../../../ui";

/**
 * The slate page's theme: one deep field from edge to edge, its slabs a step lighter, everything chosen and the main button in the
 * paper's ivory. In dark the field is the app's own page, so the first start and Heute share one night. The marks and module
 * colours are the dark look's, whatever the appearance: they stand on a dark ground here.
 */
export function coverTheme(own: Theme): Theme {
  const dark = themeFor(own.colourSet === "app" ? "dark" : "obsidianDark");
  const night = own.scheme === "dark";
  const page = PALETTES[own.look];
  const ground = night ? page.bg : page.stage;
  const paper = page.onStage;
  const step = (share: number) => mix(paper, ground, share);
  /** A slab keeps the slate's own blue; paper mixed in would grey it. */
  const slab = (share: number) => mix(page.stageTrack, ground, share);
  const colors: Theme["colors"] = {
    ...dark.colors,
    bg: ground,
    card: night ? page.surface2 : slab(0.55),
    surface2: night ? page.border : slab(0.95),
    border: night ? page.borderStrong : slab(1),
    borderStrong: step(0.42),
    frame: night ? page.surface2 : slab(0.55),
    text: paper,
    muted: step(0.76),
    faint: step(0.62),
    accent: paper,
    accentText: paper,
    accentSoft: step(0.17),
    onAccent: mix(SHADOW_BLACK, ground, 0.25),
    selection: paper,
    onSelection: mix(SHADOW_BLACK, ground, 0.25),
    stage: ground,
    stageTrack: step(0.24),
  };
  return {
    ...dark,
    colors,
    selectionRing: paper,
    tint: (colour, kind, base) => tint(dark.look, colour, kind, base ?? ground),
  };
}
