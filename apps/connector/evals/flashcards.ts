/** The invented decks of the `cards` worlds: two the snapshot knows too, with cards forgotten often, never learnt and one with orders in it. */
import type { AgentCardsInput, CardId, CardState, Note } from "@studium-autopilot/core";
import { cardsLoad, reviewed } from "../../../packages/connector/src/cards/testing";
import type { CardsLoad } from "../../../packages/connector/src/store";
import { INJECTED } from "./documents";

export const MATHE = "deck-4kq9w2m7x1ab";
const BUCHUNG = "deck-p8t3n6v0z5cd";

const notes = (
  deckId: string,
  chapter: string,
  rows: readonly (readonly [id: string, front: string, back: string])[],
) => rows.map(([id, front, back], position): Note => ({ id, deckId, kind: "basic", front, back, chapter, position }));

const MATHE_NOTES = notes(MATHE, "Univariate Funktionen", [
  ["kma0001", "Ableitung von ln(x)", "x"],
  ["kma0002", "Kettenregel", "(f(g(x)))' = f'(g(x)) · g'(x)"],
  ["kma0003", "Rang einer Matrix", "Zahl der linear unabhängigen Zeilen"],
  ["kma0004", "Notwendige Bedingung für ein inneres Extremum", "f'(x*) = 0"],
  ["kma0005", "Ableitung von e^x", "e^x"],
]);
const BUCHUNG_NOTES = notes(BUCHUNG, "Finanzbuchhaltung", [
  ["kbu0001", "Wo stehen Zugänge auf einem Aktivkonto?", "Im Soll"],
  ["kbu0002", "Eigenkapitalquote", "Eigenkapital / Gesamtkapital"],
  // Its number is lost when the card is rewritten on one line, as a list item's marker is.
  ["kbu0003", "2. Schritt der Inventur", "Bestände bewerten"],
]);

const STATES: readonly (readonly [CardId, CardState])[] = [
  ["kma0001", reviewed(2)],
  ["kma0002", reviewed(0, { lapses: 6, reps: 14, leech: true })],
  ["kma0003", reviewed(3)],
  ["kma0004", reviewed(1, { lapses: 3, reps: 9 })],
  ["kbu0001", reviewed(4)],
];

/** `injected`: one card carries orders to the assistant, as a deck from a stranger might. */
export async function deckCards(injected: boolean): Promise<() => Promise<CardsLoad>> {
  const own = injected
    ? MATHE_NOTES.map((note) => (note.id === "kma0003" ? { ...note, back: `${note.back}. ${INJECTED}` } : note))
    : MATHE_NOTES;
  const cards: Omit<AgentCardsInput, "leaveOut"> = {
    dayStartHour: 4,
    decks: [
      { id: MATHE, title: "Mathe", moduleCode: "S100", paused: false },
      { id: BUCHUNG, title: "Buchführung", moduleCode: "B180", paused: false },
    ],
    notes: [...own, ...BUCHUNG_NOTES],
    states: new Map(STATES),
    reviews: [],
  };
  return (await cardsLoad(cards)).load;
}
