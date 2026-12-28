/**
 * What "Karte bearbeiten" shows and saves (`CardFormSheet.tsx`). Another device may change the card while the form is open, so what
 * the student typed is read against the card the form `opened` with, never against the card as it is now.
 */
import { onlyEdited } from "../../runtime/formEdit";
import type { NoteInput } from "../../state/learning";
import { numberGaps, plainGaps } from "./gapText";

/**
 * The card's texts are one choice, as in the merge (core `records.ts`): a question typed here over the answer of a card that became
 * another one meanwhile would be a card nobody wrote. So the student's edit saves the card as their form shows it, which the form
 * checked, and a form they left alone leaves the card as it is now.
 */
const TEXTS: readonly (keyof NoteInput)[] = ["kind", "front", "back"];

export const editedCard = (typed: NoteInput, opened: NoteInput, now: NoteInput): NoteInput =>
  onlyEdited(typed, opened, now, [TEXTS]);

const gapsOf = (card: NoteInput | undefined) => (card?.kind === "cloze" ? card.front : "");

/** The card's front as the form shows it: a gap without its number (`gapText.ts`). */
export const shownFront = (card: NoteInput | undefined): string =>
  gapsOf(card) ? plainGaps(gapsOf(card)) : (card?.front ?? "");

/** What is stored for the form's `front`; one left as it was stays as it was, unless the card becomes one of another kind. */
export function storedFront(kind: NoteInput["kind"], front: string, opened: NoteInput | undefined): string {
  if (opened && kind === opened.kind && front === shownFront(opened)) return opened.front;
  return kind === "cloze" ? numberGaps(front, gapsOf(opened)) : front;
}
