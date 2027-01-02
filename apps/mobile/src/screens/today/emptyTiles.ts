/** What Heute's tiles say when they have nothing to show: that there is nothing, or that the app doesn't know yet (`missingData`). */
import { learningTile, type PlanTotals } from "../learning/todayModel";
import type { MissingData } from "./dataState";

export const NOT_LOADED = "Noch nicht geladen";

/** No deadline: unknown before the first data; without the Uni-Login ILIAS's are missing, and the tile says so. */
export function noDeadline(missing: MissingData & { login: boolean }): { value: string; sub?: string } {
  if (missing.dates) return { value: NOT_LOADED };
  return { value: "keine", sub: missing.login ? "in den nächsten Wochen" : "ohne Abgaben aus ILIAS" };
}

/** No exam with a date: the exam plan, once it was loaded, doesn't have it yet, or the faculty's own portal has it (`portal`). */
export function noExam(missing: Pick<MissingData, "central">, portal?: string): string {
  if (portal !== undefined) return `siehe ${portal}`;
  return missing.central ? NOT_LOADED : "Termin folgt";
}

/**
 * `learningTile`, which without the chapter lists of the central data can't say that nothing is planned, and before the student
 * said where they stand (`asks`) has nothing to say but that.
 */
export function learnTile(
  plan: PlanTotals,
  cards: number,
  missing: Pick<MissingData, "central">,
  asks = false,
): { value: string; sub?: string } {
  const idle = !plan.today.length && plan.spent === 0 && cards === 0;
  if (idle && missing.central) return { value: NOT_LOADED };
  return idle && asks ? { value: "einrichten", sub: "Wo stehst du?" } : learningTile(plan, cards);
}
