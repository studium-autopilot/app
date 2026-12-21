import type { WeekLook } from "../../ui/charts/pure";
import {
  atLuminance,
  colourSetOf,
  type Look,
  MARK_LUMINANCE,
  mix,
  OBSIDIAN_STRIP,
  PALETTES,
  schemeOf,
} from "../../ui/tokens";
import type { StripKind } from "./semesterStrip";

/**
 * The semester strip's colours, set by brightness first and hue second (Philip, 11.11.: "Semesterverlauf: Farben haben keinen
 * Kontrast"; the dark green, grey and dark red sat at one brightness). The weeks a semester consists of are filled. Lecture
 * weeks, most of the strip, take the step nearer the card: a mid green in light, a deep one in dark, where the bright step made
 * the strip the brightest area on Heute (review o3). Exam weeks take the step far from the card, 3:1 from the lecture weeks they
 * follow: the few cells a semester is counted toward, and the strip's strongest. The weeks without teaching are lines in the
 * neutral tone: a break outlined and hatched (as a break in the plan's chart), vorlesungsfrei a line through the week's middle
 * and no box. Filled, a break was the strip's strongest cell, for the one week in which nothing happens.
 *
 * A lecture or exam week that is over keeps its colour as a line and loses its fill. A paler green behind stood 1.7:1 from the
 * green ahead, so only their place told the two apart (review o5); hollow, a week parts from the ones to come 3:1 by its inside
 * and by its shape. An empty box is such a week alone: a lecture-free week as an outline read as one that is over.
 *
 * So no two drawings part by hue alone: each differs from every other in shape, or stands 3:1 from it.
 *
 * The Obsidian set has the template's strip instead (`OBSIDIAN_STRIP`), whatever colours the caller names: each kind a share of
 * one of its colours on the card, a lecture-free week a faint fill, not an outline, and every week behind faded, whatever its
 * kind. Its kinds part by hue; the template's colours come before the steps there (Philip, 13.11.: "exact same colors").
 */
export interface StripColours {
  /** This week and the weeks to come. */
  ahead: Readonly<Record<StripKind, WeekLook>>;
  behind: Readonly<Record<StripKind, WeekLook>>;
}

export function stripColours(look: Look, colours: { lecture: string; exam: string; neutral: string }): StripColours {
  if (colourSetOf(look) === "obsidian") return obsidianStrip(look);
  const { strong, middle } = MARK_LUMINANCE[schemeOf(look)];
  const lecture = atLuminance(colours.lecture, middle);
  const exam = atLuminance(colours.exam, strong);
  const line = atLuminance(colours.neutral, middle);
  const ahead = {
    lecture: { fill: lecture },
    exam: { fill: exam },
    break: { outline: line, hatch: line },
    free: { rule: line },
  };
  return {
    ahead,
    behind: { ...ahead, lecture: { outline: lecture, heavy: true }, exam: { outline: exam, heavy: true } },
  };
}

function obsidianStrip(look: Look): StripColours {
  const { card, accentText, bad, info, text } = PALETTES[look];
  const on = (colour: string, share: number) => mix(colour, card, share);
  const fills = {
    lecture: on(accentText, OBSIDIAN_STRIP.lecture),
    break: on(info, OBSIDIAN_STRIP.break),
    exam: on(bad, OBSIDIAN_STRIP.exam),
    free: on(text, OBSIDIAN_STRIP.free),
  };
  const weeks = (fill: (kind: StripKind) => string) => ({
    lecture: { fill: fill("lecture") },
    break: { fill: fill("break") },
    exam: { fill: fill("exam") },
    free: { fill: fill("free") },
  });
  return { ahead: weeks((kind) => fills[kind]), behind: weeks((kind) => on(fills[kind], OBSIDIAN_STRIP.past)) };
}
