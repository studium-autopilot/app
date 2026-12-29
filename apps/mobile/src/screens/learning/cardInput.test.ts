import { expect, it } from "vitest";
import { editedCard, shownFront, storedFront } from "./cardInput";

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

it("doesn't take another device's new question for the student's edit: an open form left alone changes nothing", () => {
  for (const [was, now] of [
    [opened, { kind: "basic", front: "Neue Frage", back: "Neue Antwort" }],
    [
      { kind: "cloze", front: "{{c2::Wort}}", back: "" },
      { kind: "cloze", front: "{{c3::Anderes}}", back: "" },
    ],
  ] as const) {
    const typed = (back: string) => ({ kind: was.kind, front: storedFront(was.kind, shownFront(was), was), back });
    expect(editedCard(typed(was.back), was, now)).toEqual(now);
    // With an answer typed, the question it was typed for.
    expect(editedCard(typed("Getippt"), was, now)).toEqual({ ...was, back: "Getippt" });
  }
});
