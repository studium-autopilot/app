import {
  atLuminance,
  contrast,
  EVENING_SKY,
  luminance,
  mix,
  MORNING_SKY,
  RIVER,
  type SkyFrame,
} from "../../../ui/tokens";
import type { Sun } from "./sun";

export interface Light extends Omit<SkyFrame, "altitude"> {
  /** Lamps and lanterns burn. */
  dark: boolean;
  /** The sun is under the horizon and the sky dark enough for the moon and the stars. */
  night: boolean;
  /** The words on the sky. */
  ink: string;
  /** A paint of the picture in this light, `haze` (0 to 1) of the way into the distance. */
  paint(colour: string, haze?: number): string;
}

/** WCAG's contrast for text of the size the card's lines have. */
const TEXT = 4.5;

/**
 * The upper sky and the ink of the words on it. For some minutes at dawn and at dusk the sky is of a middle brightness, on which
 * neither ink reads: it is taken to the nearest brightness that carries one, a step too small to notice.
 */
function readable(sky: string): { top: string; ink: string } {
  const [ink, other] =
    contrast(RIVER.inkDark, sky) >= contrast(RIVER.inkLight, sky)
      ? [RIVER.inkDark, RIVER.inkLight]
      : [RIVER.inkLight, RIVER.inkDark];
  if (contrast(ink, sky) >= TEXT) return { top: sky, ink };
  const lighter = luminance(ink) < luminance(other);
  const goal = lighter ? TEXT * (luminance(ink) + 0.05) - 0.05 : (luminance(ink) + 0.05) / TEXT - 0.05;
  // A hair further than the goal, for the rounding to whole colour steps.
  return { top: atLuminance(sky, lighter ? goal + 0.006 : goal - 0.006), ink };
}

/** The light of the picture with the sun where it is: a mixture of the two frames around its height. */
export function lightAt({ altitude, rising }: Pick<Sun, "altitude" | "rising">): Light {
  const frames = rising ? MORNING_SKY : EVENING_SKY;
  const above = frames.findIndex((frame) => frame.altitude >= altitude);
  const high = frames[above === -1 ? frames.length - 1 : above] as SkyFrame;
  const low = frames[above === -1 ? frames.length - 1 : Math.max(0, above - 1)] as SkyFrame;
  const span = high.altitude - low.altitude;
  const share = span > 0 ? Math.min(1, Math.max(0, (altitude - low.altitude) / span)) : 1;
  const colour = (key: "top" | "low" | "shade" | "waterTop" | "waterLow" | "orb") => mix(high[key], low[key], share);
  const number = (key: "dim" | "windows") => low[key] + (high[key] - low[key]) * share;
  const { top, ink } = readable(colour("top"));
  const horizon = colour("low");
  const shade = colour("shade");
  const dim = number("dim");
  return {
    top,
    low: horizon,
    shade,
    dim,
    waterTop: colour("waterTop"),
    waterLow: colour("waterLow"),
    orb: colour("orb"),
    windows: number("windows"),
    dark: dim > 0.2,
    night: altitude < -6,
    ink,
    paint: (value, haze = 0) => mix(shade, mix(horizon, value, haze), dim),
  };
}

/** What stands in a room is nearer than any haze and keeps some of its colour at night. */
export const inside = (light: Light, colour: string, lit = 0.35) =>
  light.dark ? mix(colour, light.paint(colour), lit) : light.paint(colour);

/** The ink that reads on a ground. */
export const inkOn = (ground: string) =>
  contrast(RIVER.inkDark, ground) >= contrast(RIVER.inkLight, ground) ? RIVER.inkDark : RIVER.inkLight;
