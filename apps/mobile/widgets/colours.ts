/**
 * The theme's colours resolved for the widgets (light and dark, in the student's colour set), so the layouts in the widget
 * extension stay free of colour logic. Tints are laid over the widget's `card` background, the way the week grid sits in a card
 * in the app. The extension only reads the colours, so a palette change reaches the widgets without a native build.
 */
import {
  CATEGORY_COLOURS,
  type ColourSet,
  colourSetOf,
  DEFAULT_COLOUR_SET,
  DISPLAY_FONT,
  EVENT_KIND_COLOURS,
  ink,
  leadColour,
  type Look,
  lookOf,
  mix,
  MODULE_COLOURS,
  PALETTES,
  roomColour,
  tint,
} from "../src/ui/tokens";
import type { SchemeColours, Swatch, SwatchKey, WidgetColours } from "./props";

function lookColours(look: Look): SchemeColours {
  const p = PALETTES[look];
  const kinds = EVENT_KIND_COLOURS[look];
  const obsidian = colourSetOf(look) === "obsidian";
  // A kind's word on its own tint: the colour itself where it reads there (`ink`).
  const tinted = (colour: string, fill: string): Swatch => ({ fill, edge: colour, text: ink(look, colour, fill) });
  const soft = (colour: string): Swatch => tinted(colour, tint(look, colour, "soft", p.card));
  const swatches: Partial<Record<SwatchKey, Swatch>> = {
    deadline: soft(p.warn),
    exam: soft(kinds.exam),
    uni: soft(kinds.uni),
    exception: tinted(p.warn, tint(look, p.warn, "exception", p.card)),
    quiet: { fill: p.surface2, edge: p.borderStrong, text: p.muted },
    // A session without a module (an own entry): neutral, outlined.
    n: { fill: tint(look, p.faint, "outlined", p.card), edge: p.faint, text: p.text },
  };
  MODULE_COLOURS[look].forEach((colour, index) => {
    // A session's title is a week box's first line (`leadColour`).
    const text = leadColour(look, colour);
    swatches[moduleSwatch(index + 1, false)] = { fill: tint(look, colour, "lecture", p.card), edge: colour, text };
    swatches[moduleSwatch(index + 1, true)] = { fill: tint(look, colour, "outlined", p.card), edge: colour, text };
  });
  return {
    card: p.card,
    text: p.text,
    // The layouts write a session's detail in `muted` on its swatch. The Obsidian set's muted text misses 4.5:1 on a lecture's
    // fill, so its widgets take the week box's second line (`roomColour`), the template's tone for exactly that place.
    muted: obsidian ? roomColour(look, true) : p.muted,
    faint: p.faint,
    border: p.border,
    accentText: p.accentText,
    learning: CATEGORY_COLOURS[look].learning,
    // Today's column, opaque, as `todaySoft` lies on the card: the accent at 7 % in light, its light tone at 12 % in dark; the
    // Obsidian set's accent at 6 %.
    today: obsidian
      ? mix(p.accent, p.card, 0.06)
      : look === "light"
        ? mix(p.accent, p.card, 0.07)
        : mix(p.accentText, p.card, 0.12),
    // Complete: the six module colours fill m1–m6 and o1–o6.
    swatches: swatches as Record<SwatchKey, Swatch>,
  };
}

export function widgetColours(colourSet: ColourSet = DEFAULT_COLOUR_SET): WidgetColours {
  return {
    light: lookColours(lookOf("light", colourSet)),
    dark: lookColours(lookOf("dark", colourSet)),
    displayFont: DISPLAY_FONT,
  };
}

/** Swatch key of a module colour index from core (`moduleColours`, 1–6); 0 means no module. */
export function moduleSwatch(colour: number, outlined: boolean): SwatchKey {
  if (colour <= 0) return "n";
  return `${outlined ? "o" : "m"}${(((colour - 1) % 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6}`;
}
