/** The tallest an hour gets where the card has a height to fill. */
const MAX_HOUR_HEIGHT = 96;
/** Card padding, label line, day header and the space under the last hour line: `cardHeight` minus this is for the hours. */
const CARD_CHROME = 94;
/** The "Übungsgruppe fehlt" line (small buttons) until it is measured, and the card's gap under it. */
export const MISSING_LINE = 32;
const MISSING_GAP = 8;

/**
 * The height the week's hours fill in a card `cardHeight` points tall (Heute in iPad landscape: the card down to the bottom
 * margin), or undefined: the hours fill the card only where each keeps its usual height (`hourHeight`) at least. A card shorter
 * than that would end the grid below the screen anyway (an iPad Air's 820 pt: filled at 44 pt an hour, its week still ran past
 * the card, review 17.11.), so the week takes its own scale (`crowdedScale`) and the page scrolls. `missing`: how tall the
 * missing exercise groups stand above the grid, 0 for none; beside the sidebar their buttons take two lines, and counted as one
 * they pushed the week past a 13" iPad's edge.
 */
export function weekFill(input: {
  cardHeight: number | undefined;
  hours: number;
  hourHeight: number;
  missing: number;
}): number | undefined {
  if (input.cardHeight === undefined) return undefined;
  const fill = Math.min(
    input.hours * MAX_HOUR_HEIGHT,
    input.cardHeight - CARD_CHROME - (input.missing > 0 ? input.missing + MISSING_GAP : 0),
  );
  return fill >= input.hours * input.hourHeight ? fill : undefined;
}
