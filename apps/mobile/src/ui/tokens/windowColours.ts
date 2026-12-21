/**
 * An open window's bar on Anmeldungen in two parts: what is left of it from today on in the state's colour (amber open, `good`
 * one the student is in), the part behind today moved toward the card until the two stand 3:1 apart. So the gone part is the
 * quieter one in both palettes, lighter on the white card and darker on the night, and the legend can name it by that role
 * ("vor heute blasser"; review o2: "vor heute heller" held in light only). It keeps the state's hue, except amber in dark, which
 * never fills there (design.md, `WARN_FILL`: a brown slab on the night reads as switched off): its gone part is the slate.
 * Amber as a bar in light is a mid tone (`warnBar`; the text amber read brown, review o3), and nothing 3:1 paler shows on the
 * track: its gone part is as pale as the track allows, and today's line parts the two.
 *
 * The Obsidian set draws what is left in its state's colour as the template has it, and the gone part as the template shows
 * what lies behind: the same colour at 38 % on the card (`OBSIDIAN_STRIP.past`).
 */
import { atLuminance, luminance, mix } from "./colour";
import { OBSIDIAN_STRIP } from "./obsidianPalette";
import { PALETTES, WARN_FILL, colourSetOf, perLook, type Look } from "./theme";

/** Neighbouring marks part by 3:1 (design.md, Marks), with room for the rounding to a hex colour. */
const APART = 3.1;
/** The least the gone part stands from the track it lies on. */
const ON_TRACK = 1.52;

export interface WindowColours {
  /** From today to the window's end. */
  ahead: string;
  /** From the window's start to today. */
  behind: string;
}

function parts(look: Look, registered: boolean): WindowColours {
  const palette = PALETTES[look];
  const ahead = registered ? palette.good : palette.warnBar;
  if (colourSetOf(look) === "obsidian") return { ahead, behind: mix(ahead, palette.card, OBSIDIAN_STRIP.past) };
  const level = luminance(ahead) + 0.05;
  const track = luminance(palette.surface2) + 0.05;
  const target =
    luminance(palette.card) > luminance(ahead)
      ? Math.min(APART * level, track / ON_TRACK)
      : Math.max(level / APART, ON_TRACK * track);
  const base = look === "dark" && !registered ? WARN_FILL.dark : ahead;
  return { ahead, behind: atLuminance(base, target - 0.05) };
}

/** Worked out once: a bar is drawn per row and per legend swatch. */
const WINDOW_COLOURS = perLook((look) => [parts(look, false), parts(look, true)] as const);

export function windowColours(look: Look, registered: boolean): WindowColours {
  return WINDOW_COLOURS[look][registered ? 1 : 0];
}
