import type { IsoDate } from "@studium-autopilot/core";
import type { LearningSessionSnapshot, MoreCards, SessionMode } from "../../state/learning";
import { count, interval, joinParts, minutes, percent } from "../../ui/text";
import { nextDayText } from "./cardStatsModel";

const MODE_WORD: Readonly<Record<SessionMode, string | null>> = { learn: null, practice: "Üben", check: "Abfragen" };

/** The session's progress line: "12 / 40", in Üben "Üben · 3 / 14", and "Üben" alone while nothing is left to learn. */
export function sessionProgress(mode: SessionMode, done: number, total: number): string {
  return joinParts(MODE_WORD[mode], total ? `${done} / ${total}` : null);
}

/** What the session went through: with one deck or module done, others may still wait today. */
export type SessionScope = "deck" | "module" | "all";

type Done = Pick<LearningSessionSnapshot, "mode" | "done" | "waiting" | "summary" | "forgotten">;

/** The head of a session without a card left. */
export function doneHead(snapshot: Done, scope: SessionScope): string {
  if (snapshot.mode === "check") return snapshot.done ? "Abfrage fertig." : "Gerade ist nichts abzufragen.";
  if (snapshot.mode === "practice") return snapshot.done ? "Fertig geübt." : "Keine Karten zum Üben.";
  if (snapshot.waiting) return "Gerade nichts fällig.";
  if (!snapshot.done) return "Heute nichts zu lernen.";
  if (scope === "all") return "Fertig für heute.";
  return scope === "deck" ? "Dieser Stapel ist fertig für heute." : "Dieses Modul ist fertig für heute.";
}

export interface DoneContext {
  scope: SessionScope;
  now: number;
  today: IsoDate;
  goalReached: boolean;
  /** Cards still due today in the whole collection. */
  elsewhere: number;
  /** The next day that brings cards. */
  next: { date: IsoDate; count: number } | null;
}

/**
 * Under the head: what was done ("12 Karten gelernt · 88 % gewusst · 6 Min."), what became learnt, and when it goes on: the next
 * step today, the cards other decks still have today, else the next day with cards.
 */
export function doneLines(snapshot: Done, context: DoneContext): string[] {
  const { mode, done, waiting, summary, forgotten } = snapshot;
  if (mode === "check") {
    if (!done) return ["Gelernte Karten, die du heute noch nicht hattest, kommen hier dran."];
    return [checkResult(done, forgotten)];
  }
  if (mode === "practice")
    return done ? [joinParts(`${count(done, "Karte", "Karten")} geübt`, `${summary.correct} gleich gewusst`)] : [];
  const lines: string[] = [];
  if (summary.answers)
    lines.push(
      joinParts(
        done ? `${count(done, "Karte", "Karten")} gelernt` : null,
        `${percent(summary.correct / summary.answers)} gewusst`,
        minutes(Math.max(1, summary.timeMs / 60_000)),
        context.goalReached ? "Tagesziel erreicht" : null,
      ),
    );
  if (summary.learnt)
    lines.push(
      `${count(summary.learnt, "Karte sitzt", "Karten sitzen")} jetzt und ${summary.learnt === 1 ? "kommt" : "kommen"} nur noch beim Abfragen.`,
    );
  if (waiting) lines.push(`Nächste Karte in ${interval(Math.max(60_000, waiting.nextAt - context.now))}`);
  else if (context.scope !== "all" && context.elsewhere)
    lines.push(
      `In anderen Stapeln ${context.elsewhere === 1 ? "wartet" : "warten"} heute noch ${count(context.elsewhere, "Karte", "Karten")}.`,
    );
  else lines.push(`Weiter geht es ${nextDayText(context.next, context.today)}.`);
  return lines;
}

/** What a finished check says under its head: "20 abgefragt · 3 vergessen, wieder bei Lernen". */
export function checkResult(done: number, forgotten: number): string {
  return joinParts(
    `${count(done, "Karte", "Karten")} abgefragt`,
    forgotten ? `${forgotten} vergessen, wieder bei Lernen` : "alle gewusst",
  );
}

/** The button that goes on: "Noch 10 neue Karten", "Noch 20 abfragen". */
export function moreLabel(more: MoreCards): string {
  return more.kind === "new" ? `Noch ${count(more.count, "neue Karte", "neue Karten")}` : `Noch ${more.count} abfragen`;
}
