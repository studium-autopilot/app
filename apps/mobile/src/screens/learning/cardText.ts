/**
 * A card's row in a list of cards (`DeckScreen`, `SentDeckSheet`'s first cards): its question, a cloze without its gaps, and under
 * it its kind or answer.
 */
import { clozePlain, type Note } from "@studium-autopilot/core";
import { joinParts, keepParts } from "../../ui/format";

const KIND = { basic: "", reversed: "beidseitig", cloze: "Lückentext" } as const;

export function noteTitle(note: Pick<Note, "kind" | "front">): string {
  return note.kind === "cloze" ? clozePlain(note.front) : note.front;
}

/** "Lückentext"; "beidseitig · Antwort"; the answer alone for a basic card. */
export function noteMeta(note: Pick<Note, "kind" | "back">): string {
  return keepParts(note.kind === "cloze" ? KIND.cloze : joinParts(KIND[note.kind], note.back));
}
