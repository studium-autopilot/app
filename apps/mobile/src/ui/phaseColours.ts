/**
 * How Termine's month draws a phase of the semester under its days, in the drawings the app has for them already:
 * - an exam period as Prüfungen' season timeline draws one: the exam colour's faint fill (the fill alone stands 1.2:1 on the card)
 *   in a 1 pt edge in the exam colour, solid while published and dashed while estimated, so only the dash tells an estimate. Its
 *   label in the exam colour on that fill. A single exam stays the solid red chip or dot, so the period is the ground and the
 *   exam the thing on it;
 * - a time without lectures hatched, as the semester strip and the plan's chart draw a break: on an iPad's band in `border` under
 *   its label in `muted`, framed in `faint`; on a phone's thin rail, which has no label, in `faint` (an estimated rail as the band).
 * Each edge stands 3:1 on the card and on today's cell, which a band crosses as well (review 22.11.: the exam's mark and the
 * neutral mark, the middle step, stood 2.7–2.9:1 on today's cell in the app's colours, and in light the published period's mark
 * read lighter than the estimated one's dashed exam colour). The two part by shape (a filled band, a hatched one) and by hue, so
 * they part without colour vision too.
 */
import { PALETTES, EVENT_KIND_COLOURS, ink, tint, type Look } from "./theme";

export interface PhaseColours {
  examPeriod: {
    fill: string;
    /** The edge, solid while published and dashed while estimated. */
    edge: string;
    text: string;
  };
  lectureFree: {
    fill: string;
    /** The stripes under a band's label. */
    hatch: string;
    /** A band's and an estimated rail's edge, and the stripes of a published phone's rail. */
    edge: string;
    text: string;
  };
}

export function phaseColours(look: Look): PhaseColours {
  const palette = PALETTES[look];
  const exam = EVENT_KIND_COLOURS[look].exam;
  const fill = tint(look, exam, "soft", palette.card);
  return {
    examPeriod: { fill, edge: exam, text: ink(look, exam, fill) },
    lectureFree: { fill: palette.card, hatch: palette.border, edge: palette.faint, text: palette.muted },
  };
}
