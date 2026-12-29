import { expect, it } from "vitest";
import type { LearningSnapshot } from "../../state/learning";
import { cardToEdit, editedCard, formDeck, shownFront, storedFront } from "./cardInput";

const opened = { kind: "basic", front: "Frage", back: "Antwort" } as const;

it("saves the card as the form shows it once the student edited it, never their question over another card's answer", () => {
  const typed = { ...opened, front: "Bessere Frage" };
  expect(editedCard(typed, opened)).toEqual(typed);
});

it("says nothing of the chapter beside a new text, and nothing of the text beside a new chapter", () => {
  const was = { ...opened, chapter: "Alt" };
  expect(editedCard({ ...was, back: "Getippt" }, was)).toEqual({ ...opened, back: "Getippt" });
  expect(editedCard({ ...was, chapter: null }, was)).toEqual({ chapter: null });
});

it("finds the card in the deck another device moved it to while the form was open", () => {
  const moved = { ...opened, id: "n1", chapter: null };
  const learning = {
    decks: [{ deck: { id: "alt" } }, { deck: { id: "neu" } }],
    notes: (deckId: string) => (deckId === "neu" ? [moved] : []),
  } as unknown as LearningSnapshot;
  expect(cardToEdit(learning, "alt", "n1")).toBe(moved);
  expect(cardToEdit(learning, "alt", "weg")).toBeUndefined();
});

it("moves a card only to a deck the student chose, also back to the one the form was opened from", () => {
  // Opened from "a"; another device moved the card to "b" meanwhile.
  expect(formDeck(null, "b", "a")).toEqual({ shown: "b", moveTo: undefined });
  expect(formDeck("a", "b", "a")).toEqual({ shown: "a", moveTo: "a" });
  expect(formDeck(null, undefined, "a")).toEqual({ shown: "a", moveTo: undefined });
});

it("doesn't take another device's new question for the student's edit: an open form left alone changes nothing", () => {
  for (const was of [opened, { kind: "cloze", front: "{{c2::Wort}}", back: "" } as const]) {
    const typed = (back: string) => ({ kind: was.kind, front: storedFront(was.kind, shownFront(was), was), back });
    expect(editedCard(typed(was.back), was)).toEqual({});
    // With an answer typed, the question it was typed for.
    expect(editedCard(typed("Getippt"), was)).toEqual({ ...was, back: "Getippt" });
  }
});
