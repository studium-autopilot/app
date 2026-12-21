/**
 * What the connector writes for agents about deleting flashcard decks, in English: the description of `delete_flashcards` and its
 * field, the errors with their recovery step, and the follow-up. Descriptions name the German words students use (Stapel,
 * Karteikarten, löschen), so tool search finds them.
 */

export const DELETE_TOOL_TEXT = {
  delete_flashcards: {
    title: "Delete flashcard decks",
    description:
      "Deletes flashcard decks (Karteikarten-Stapel löschen) with their cards from the student's app. Only when the student asks " +
      "for exactly these decks. Ids from study_plan. The app deletes them on its next sync, shown with undo; learning history stays.",
  },
} as const;

export const DELETE_FIELD_TEXT = {
  decks: "Deck ids from study_plan's decks, comma-separated. At most 20.",
} as const;

/** A deck as an error lists it, so the agent can pick its id: the name, then the id. */
export interface ListedDeck {
  id: string;
  name: string;
}

/** Decks an error lists at most; the rest it counts. */
export const DECKS_SHOWN = 10;

const listed = (decks: readonly ListedDeck[]) =>
  decks
    .slice(0, DECKS_SHOWN)
    .map((deck) => `${JSON.stringify(deck.name)} (${deck.id})`)
    .join(", ") + (decks.length > DECKS_SHOWN ? ` and ${decks.length - DECKS_SHOWN} more` : "");

export const DELETE_ERRORS = {
  required: { message: "decks is required.", hint: "Name the decks to delete by the ids study_plan lists for them." },
  tooManyDecks: (count: number, max: number) => ({
    message: `decks names ${count} ids; at most ${max}.`,
    hint: "Split them into several calls.",
  }),
  badDeckId: (name: string, token: string) => ({
    message: `${name}: ${JSON.stringify(token)} is not a deck id.`,
    hint: "Use the ids study_plan lists for the decks (deck-…), separated by commas, not the decks' names.",
  }),
  noDecks: { message: "The student has no flashcard decks in the app.", hint: "Nothing was changed." },
  noDeckIds: {
    message: "The app hasn't uploaded its decks' ids yet.",
    hint: "Nothing was changed. Ask the student to open Studium Autopilot (and update it); it uploads them within a minute.",
  },
  unknownDecks: (ids: readonly string[], decks: readonly ListedDeck[]) => ({
    message: `No deck has the id ${ids.map((id) => JSON.stringify(id)).join(", ")}. Nothing was changed.`,
    hint: `The student's decks: ${listed(decks)}. Call again with their ids.`,
  }),
} as const;

export const DELETE_NEXT = {
  queued:
    "The app deletes these decks the next time it reaches the server (when the student opens Lernen, or in the background within " +
    "a few hours) and shows them what it deleted, with undo for 7 days; their cards' learning history stays and comes back with " +
    "them. If this connection is new, the student confirms it first. study_plan shows the decks gone after the app's next upload.",
} as const;
