/**
 * The flashcards' maturity bar and its legend: one hue in a ramp of brightness from new to learnt, so the four parts stay apart
 * without colour vision and in print. New is an empty frame, learning a pale fill in a strong frame, young the middle step, learnt
 * the darkest in light and the brightest in dark. In the Obsidian set too (Philip, 23.12., an exception for this bar from "exact
 * same colors", 13.11.): its marks keep the template's colours without steps, and there learning, young and learnt were one colour.
 */
import { atLuminance } from "./colour";
import { mark, PALETTES, schemeOf, type Look, type Scheme } from "./theme";

export type MaturityKind = "new" | "learning" | "young" | "mature";

/** The luminance of learning and young: young 3:1 from the card and from learnt, learning between the card and young. */
const LUMINANCE: Readonly<Record<Scheme, { learning: number; young: number }>> = {
  light: { learning: 0.62, young: 0.28 },
  dark: { learning: 0.052, young: 0.146 },
};

export function maturityColours(
  look: Look,
  colour: string,
): Readonly<Record<MaturityKind, { fill: string; edge?: string }>> {
  const { learning, young } = LUMINANCE[schemeOf(look)];
  const strong = mark(look, colour, "strong");
  const middle = atLuminance(colour, young);
  return {
    new: { fill: PALETTES[look].card, edge: middle },
    learning: { fill: atLuminance(colour, learning), edge: strong },
    young: { fill: middle },
    mature: { fill: strong },
  };
}
