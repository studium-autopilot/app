/** The tallest an hour gets where the card has a height to fill. */
const MAX_HOUR_HEIGHT = 96;
/** Card padding, label line, day header and the space under the last hour line: `cardHeight` minus this is for the hours. */
const CARD_CHROME = 94;
/** The "Übungsgruppe fehlt" line (small buttons) with the card's gap under it. */
const MISSING_LINE = 40;

/**
 * The height the week's hours fill in a card `cardHeight` points tall (Heute in iPad landscape: the card down to the bottom
 * margin), or undefined: the hours fill the card only where each keeps its usual height (`hourHeight`) at least. A card shorter
 * than that would end the grid below the screen anyway (an iPad Air's 820 pt: filled at 44 pt an hour, its week still ran past
 * the card, review 17.11.), so the week takes its own scale (`crowdedScale`) and the page scrolls. `missing`: the card shows the
 * line of missing exercise groups above the grid.
 */
export function weekFill(input: {
  cardHeight: number | undefined;
  hours: number;
  hourHeight: number;
  missing: boolean;
}): number | undefined {
  if (input.cardHeight === undefined) return undefined;
  const fill = Math.min(
    input.hours * MAX_HOUR_HEIGHT,
    input.cardHeight - CARD_CHROME - (input.missing ? MISSING_LINE : 0),
  );
  return fill >= input.hours * input.hourHeight ? fill : undefined;
}
