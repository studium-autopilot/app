/** What "Karte bearbeiten" saves (`CardFormSheet.tsx`) where another device may have changed the card since the form opened. */
import { onlyEdited } from "../../runtime/formEdit";
import type { NoteInput } from "../../state/learning";

/**
 * The card's texts are one choice, as in the merge (core `records.ts`): a question typed here over the answer of a card that became
 * another one meanwhile would be a card nobody wrote. So the student's edit saves the card as their form shows it, which the form
 * checked, and a form they left alone leaves the card as it is now.
 */
const TEXTS: readonly (keyof NoteInput)[] = ["kind", "front", "back"];

export const editedCard = (typed: NoteInput, opened: NoteInput, now: NoteInput): NoteInput =>
  onlyEdited(typed, opened, now, [TEXTS]);
