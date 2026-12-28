import { expect, it } from "vitest";
import { editedCard } from "./cardInput";

const opened = { kind: "basic", front: "Frage", back: "Antwort" } as const;

it("saves the card as the form shows it once the student edited it, never their question over another card's answer", () => {
  const typed = { ...opened, front: "Bessere Frage" };
  const cloze = { kind: "cloze", front: "{{c1::Wort}}", back: "" } as const;
  expect(editedCard(typed, opened, cloze)).toEqual(typed);
  expect(editedCard(typed, opened, { ...opened, back: "Vom Handy" })).toEqual(typed);
});

it("leaves the card as it is now where the student changed nothing", () => {
  const now = { ...opened, back: "Vom Handy" };
  expect(editedCard({ ...opened }, opened, now)).toEqual(now);
});
