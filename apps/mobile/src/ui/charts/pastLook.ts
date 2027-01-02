/** How a week draws the sessions of the days gone by. */
import { mix } from "../tokens/colour";

/**
 * A box's fill and edge in paler colours, solid as before: see-through, the hour lines would cross its words. Its text steps
 * back to the muted tone, which still reads.
 */
export function pastLook(card: string): { fill: (colour: string) => string; edge: (colour: string) => string } {
  const paler = (share: number) => (colour: string) => (colour === "transparent" ? colour : mix(colour, card, share));
  return { fill: paler(0.55), edge: paler(0.6) };
}
