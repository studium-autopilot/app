/**
 * What "Karte bearbeiten" shows and saves (`CardFormSheet.tsx`). Another device may change the card while the form is open, so what
 * the student typed is read against the card the form `opened` with, never against the card as it is now.
 */
import type { DeckId, Note } from "@studium-autopilot/core";
import type { LearningSnapshot, NoteInput } from "../../state/learning";
import { numberGaps, plainGaps } from "./gapText";

/**
 * The card's texts are one choice, as in the merge (core `records.ts`): a question typed here over the answer of a card that became
 * another one meanwhile would be a card nobody wrote. So the student's edit saves the card as their form shows it, which the form
 * checked. What they left alone isn't in the edit at all: the card may still change between their tap and the write.
 */
export function editedCard(typed: NoteInput, opened: NoteInput): Partial<NoteInput> {
  const { kind, front, back, chapter = null } = typed;
  const texts = kind !== opened.kind || front !== opened.front || back !== opened.back;
  return { ...(texts ? { kind, front, back } : {}), ...(chapter !== (opened.chapter ?? null) ? { chapter } : {}) };
}

/** The card the form edits, in whichever deck it is now: one moved on another device meanwhile would otherwise be added a second time. */
export function cardToEdit(
  learning: Pick<LearningSnapshot, "decks" | "notes">,
  deckId: DeckId,
  noteId: string,
): Note | undefined {
  for (const id of [deckId, ...learning.decks.map((row) => row.deck.id)]) {
    const note = learning.notes(id).find((n) => n.id === noteId);
    if (note) return note;
  }
  return undefined;
}

/**
 * The deck the form shows, and the one saving moves the card to: only a deck the student chose, the one the form was opened from
 * included. Until they choose, the card stays where it is `now`, also when another device moves it while the form is open.
 */
export const formDeck = (chosen: DeckId | null, now: DeckId | undefined, openedFrom: DeckId | undefined) => ({
  shown: chosen ?? now ?? openedFrom ?? "",
  moveTo: chosen ?? undefined,
});

const gapsOf = (card: NoteInput | undefined) => (card?.kind === "cloze" ? card.front : "");

/** The card's front as the form shows it: a gap without its number (`gapText.ts`). */
export const shownFront = (card: NoteInput | undefined): string =>
  gapsOf(card) ? plainGaps(gapsOf(card)) : (card?.front ?? "");

/** What is stored for the form's `front`; one left as it was stays as it was, unless the card becomes one of another kind. */
export function storedFront(kind: NoteInput["kind"], front: string, opened: NoteInput | undefined): string {
  if (opened && kind === opened.kind && front === shownFront(opened)) return opened.front;
  return kind === "cloze" ? numberGaps(front, gapsOf(opened)) : front;
}
