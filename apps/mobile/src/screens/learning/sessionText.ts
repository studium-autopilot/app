import type { SessionMode } from "../../state/learning";
import { count, joinParts } from "../../ui/text";

const MODE_WORD: Readonly<Record<SessionMode, string | null>> = { learn: null, practice: "Üben", check: "Abfragen" };

/** The session's progress line: "12 / 40", in Üben "Üben · 3 / 14", and "Üben" alone while nothing is left to learn. */
export function sessionProgress(mode: SessionMode, done: number, total: number): string {
  return joinParts(MODE_WORD[mode], total ? `${done} / ${total}` : null);
}

/** What a finished check says under its head: "20 abgefragt · 3 vergessen, wieder bei Lernen". */
export function checkResult(done: number, forgotten: number): string {
  return joinParts(
    `${count(done, "Karte", "Karten")} abgefragt`,
    forgotten ? `${forgotten} vergessen, wieder bei Lernen` : "alle gewusst",
  );
}
