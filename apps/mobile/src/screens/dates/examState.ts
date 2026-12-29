/**
 * What Prüfungen says about one exam besides its date: whether the student is registered, how ready they are (study plan and
 * cards), which attempt it is, and the result once it is written, and which of it shows as pills. Only data the app has: module
 * states, the exam registration windows, Alma's page "Belegungen" (`almaEnrollments.ts`), the study plans and the decks.
 */
import type { Exam, ModuleCode, PlanStatusKind, Registration } from "@studium-autopilot/core";
import type { PlanModule } from "../../services/planView";
import type { DeckRow } from "../../state/learning";
import type { Tone } from "../../ui/text";
import type { AlmaExamState } from "./almaEnrollments";

export interface ExamRegistration {
  /** The student set the module to "angemeldet", or Alma's page "Belegungen" lists the exam as registered. */
  registered: boolean;
  /** What Alma's page says about the exam (`almaExamState`); null where it says nothing. */
  alma: AlmaExamState | null;
  /** Not registered although the window is open or over: Alma's page lists nothing for the exam's module that semester. */
  missing: boolean;
  window: Registration | null;
}

/** `alma`: never for an interim test, which no registration in Alma covers. */
export function examRegistration(
  exam: Exam,
  window: Registration | null,
  alma: AlmaExamState | null,
): ExamRegistration {
  const registered = exam.moduleStatus === "registered" || (!exam.interimTest && alma?.kind === "registered");
  const missing =
    !registered &&
    !exam.interimTest &&
    !exam.done &&
    window !== null &&
    window.phase !== "upcoming" &&
    alma?.kind === "absent";
  return { registered, alma: exam.interimTest ? null : alma, missing, window };
}

export interface Readiness {
  /** Share of the module's chapters understood (study plan), null without a plan. */
  understood: number | null;
  status: PlanStatusKind | null;
  /** Cards to study today in the module's decks (new, learning and due, as the decks count them). */
  cards: number;
}

/** How ready the student is for a module's exam; null when the module has neither a plan nor a deck. */
export function examReadiness(
  code: ModuleCode,
  plans: readonly PlanModule[],
  decks: readonly DeckRow[],
): Readiness | null {
  const plan = plans.find((p) => p.moduleCode === code);
  const own = decks.filter((row) => row.deck.moduleCode === code && !row.deck.paused);
  if (!plan && !own.length) return null;
  return {
    understood: plan ? plan.understood : null,
    status: plan ? plan.status.kind : null,
    cards: own.reduce((sum, row) => sum + row.newCount + row.dueCount + row.learningCount, 0),
  };
}

export type ExamResult = "passed" | "failed" | "recognised";

/**
 * The result each written exam carries: a module's status speaks for its latest written exam only, so a failed Haupttermin
 * followed by a passed Nachholtermin shows "bestanden" on the second alone. By event id.
 */
export function examResults(written: readonly Exam[]): ReadonlyMap<string, ExamResult> {
  const latest = new Map<ModuleCode, Exam>();
  for (const exam of written) {
    if (exam.interimTest || exam.moduleCode === undefined) continue;
    const seen = latest.get(exam.moduleCode);
    if (!seen || exam.date >= seen.date) latest.set(exam.moduleCode, exam);
  }
  const results = new Map<string, ExamResult>();
  for (const exam of latest.values()) {
    const status = exam.moduleStatus;
    if (status === "passed" || status === "failed" || status === "recognised") results.set(exam.event.id, status);
  }
  return results;
}

export interface StatePill {
  label: string;
  tone: Tone;
}

const RESULT_PILL: Readonly<Record<ExamResult, StatePill>> = {
  passed: { label: "bestanden", tone: "good" },
  recognised: { label: "anerkannt", tone: "good" },
  failed: { label: "nicht bestanden", tone: "bad" },
};

/**
 * Registered and written (its day passed, or ticked), and no result yet: the row says "Ergebnis offen" and opens the module's
 * status for the grade, instead of "angemeldet" (audit 05.12.: S100 read "angemeldet" two weeks after its exam).
 */
export function resultOpen(exam: Exam, registration: ExamRegistration, result: ExamResult | undefined): boolean {
  return registration.registered && !exam.interimTest && !exam.open && result === undefined;
}

/**
 * The states an exam row shows as pills: the result once written, else "Ergebnis offen" (`resultOpen`), "angemeldet", another
 * status Alma's page gives in Alma's word ("nicht zugelassen"), or "nicht angemeldet" (the module's registration is for the
 * exam, never for an interim test); the attempt on an exam still ahead (an earlier exam of the module
 * was another attempt); "Zwischentest" only where the title doesn't say it.
 */
export function examPills(
  exam: Exam,
  title: string,
  registration: ExamRegistration,
  result: ExamResult | undefined,
  attempt: number | undefined,
  /** Null: the ordinance sets no one number for its exams, so none is marked as the last. */
  maxAttempts: number | null = 3,
): StatePill[] {
  const pills: StatePill[] = [];
  if (result) pills.push(RESULT_PILL[result]);
  else if (resultOpen(exam, registration, result)) pills.push({ label: "Ergebnis offen", tone: "neutral" });
  else if (registration.registered && !exam.interimTest) pills.push({ label: "angemeldet", tone: "good" });
  else if (registration.alma?.kind === "status") pills.push({ label: registration.alma.text, tone: "warn" });
  else if (registration.missing) pills.push({ label: "nicht angemeldet", tone: "warn" });
  if (attempt !== undefined && attempt >= 2 && exam.open && !exam.interimTest) {
    pills.push({
      label: `${attempt}. Versuch`,
      tone: maxAttempts !== null && attempt >= maxAttempts ? "warn" : "neutral",
    });
  }
  if (exam.interimTest && !/zwischentest/i.test(title)) pills.push({ label: "Zwischentest", tone: "info" });
  return pills;
}

/** A pill every row of a group carries says nothing about one row: it belongs in the group's header. */
export function sharedPill(rows: readonly (readonly StatePill[])[]): StatePill | null {
  const [first, ...rest] = rows;
  if (!first || !rest.length) return null;
  return first.find((pill) => rest.every((row) => row.some((other) => other.label === pill.label))) ?? null;
}

/**
 * Where an exam is, for its row: the place without what the date adds in brackets ("online in ILIAS (Prüfungsumgebung)" reads
 * "online in ILIAS"), so three interim tests don't take a line each for it, and nothing for "Raum folgt" (no room yet reads as
 * no room); the event, a tap away, says it in full.
 */
export function examPlace(place: string | undefined): string | null {
  const short = place?.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return short && !/^(Raum|Ort|Räume) folg(t|en)\b/i.test(short) ? short : null;
}
