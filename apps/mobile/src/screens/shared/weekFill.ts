/** The tallest an hour gets where the card has a height to fill. */
const MAX_HOUR_HEIGHT = 96;
/** Under the head: the days' line, the room around the hours, and the card's padding and frame. */
const BELOW_HEAD = 74;
/** The line under the hours where the head has no room for it (`WeekCard`). */
const FOOT = 26;

/**
 * The height the week's hours fill in a card `cardHeight` points tall (Heute in iPad landscape: the card down to the bottom
 * margin), or undefined: the hours fill the card only where each keeps its usual height (`hourHeight`) at least. A card shorter
 * than that would end the grid below the screen anyway (an iPad Air's 820 pt: filled at 44 pt an hour, its week still ran past
 * the card, review 17.11.), so the week takes its own scale (`crowdedScale`) and the page scrolls. `head`: how tall
 * the card's title line is, with the courses' buttons once opened; `foot`: a line stands under the hours.
 */
export function weekFill(input: {
  cardHeight: number | undefined;
  hours: number;
  hourHeight: number;
  head: number;
  foot?: boolean;
}): number | undefined {
  if (input.cardHeight === undefined) return undefined;
  const fill = Math.min(
    input.hours * MAX_HOUR_HEIGHT,
    input.cardHeight - input.head - BELOW_HEAD - (input.foot ? FOOT : 0),
  );
  return fill >= input.hours * input.hourHeight ? fill : undefined;
}
