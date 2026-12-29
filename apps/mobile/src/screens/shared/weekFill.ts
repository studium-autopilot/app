/** The tallest an hour gets where the card has a height to fill. */
const MAX_HOUR_HEIGHT = 96;
/** Under the head: the room over the first hour, under the last, and the card's padding. */
const BELOW_HEAD = 34;

/**
 * The height the week's hours fill in a card `cardHeight` points tall (Heute in iPad landscape: the card down to the bottom
 * margin), or undefined: the hours fill the card only where each keeps its usual height (`hourHeight`) at least. A card shorter
 * than that would end the grid below the screen anyway (an iPad Air's 820 pt: filled at 44 pt an hour, its week still ran past
 * the card, review 17.11.), so the week takes its own scale (`crowdedScale`) and the page scrolls. `head`: how tall
 * the card's head is (`WeekHead`), with the exercise groups still to choose, whose buttons may take two lines.
 */
export function weekFill(input: {
  cardHeight: number | undefined;
  hours: number;
  hourHeight: number;
  head: number;
}): number | undefined {
  if (input.cardHeight === undefined) return undefined;
  const fill = Math.min(input.hours * MAX_HOUR_HEIGHT, input.cardHeight - input.head - BELOW_HEAD);
  return fill >= input.hours * input.hourHeight ? fill : undefined;
}
