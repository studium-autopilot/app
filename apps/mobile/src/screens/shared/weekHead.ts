import { ICON, SPACE, TAP, TYPE } from "../../ui/tokens";
import { capsHeadBeside, textWidth } from "../../ui/text";

/** ‹ and › as `WeekSwitch` draws them, the last one's touch square reaching past the card's padding. */
const STEPS = 2 * TAP - (TAP - ICON.bar) / 2;

/**
 * Whether the week card's head on a phone holds the button that opens the missing groups beside its label and ‹ ›: at large text
 * sizes, and with "Heute" in the head once another week is shown, it pushed the arrows out of the card. Else it takes a line of
 * its own under the head.
 */
export function groupsInHead(input: {
  /** The card's label ("Woche", "KW 48"). */
  label: string;
  /** The button's words ("Übungsgruppe wählen (3)"). */
  words: string;
  /** Another week than Heute's is shown: "Heute" stands before the arrows. */
  away: boolean;
  /** The card's inner width in points. */
  room: number;
  /** How far a text of this kind grows with Dynamic Type. */
  scale: (variant: "caps" | "meta") => number;
}): boolean {
  const { label, words, away, room, scale } = input;
  const metaSize = TYPE.meta * scale("meta");
  const home = away ? textWidth("Heute", "semibold", metaSize) + 2 * SPACE.m : 0;
  // The words are semibold and carry a chevron.
  const extra = textWidth(words, "semibold", metaSize) - textWidth(words, "regular", metaSize) + SPACE.xs + ICON.inline;
  return capsHeadBeside({
    label,
    meta: words,
    room: room - STEPS - home - extra - SPACE.s,
    labelSize: TYPE.caps * scale("caps"),
    metaSize,
  });
}
