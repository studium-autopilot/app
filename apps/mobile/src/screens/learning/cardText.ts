/**
 * A card's row in a list of cards (`DeckScreen`, `SentDeckSheet`'s first cards): its question, a cloze without its gaps, and under
 * it its kind or answer. Formulas are written on the line ("x̄ = (x₁ + x₂)/2"), since a row draws none.
 */
import { clozePlain, plainRichText, type Note } from "@studium-autopilot/core";
import { joinParts, keepParts } from "../../ui/text";

const KIND = { basic: "", reversed: "beidseitig", cloze: "Lückentext" } as const;

export function noteTitle(note: Pick<Note, "kind" | "front">): string {
  return plainRichText(note.kind === "cloze" ? clozePlain(note.front) : note.front);
}

/** "Lückentext"; "beidseitig · Antwort"; the answer alone for a basic card. */
export function noteMeta(note: Pick<Note, "kind" | "back">): string {
  return keepParts(note.kind === "cloze" ? KIND.cloze : joinParts(KIND[note.kind], plainRichText(note.back)));
}
