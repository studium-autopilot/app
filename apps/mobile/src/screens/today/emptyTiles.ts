/** What Heute's tiles say when they have nothing to show: that there is nothing, or that the app doesn't know yet (`missingData`). */
import type { MissingData } from "./dataState";

export const NOT_LOADED = "Noch nicht geladen";

/** No deadline: unknown before the first data; without the Uni-Login ILIAS's are missing, and the tile says so. */
export function noDeadline(missing: MissingData & { login: boolean }): { value: string; sub?: string } {
  if (missing.dates) return { value: NOT_LOADED };
  return { value: "keine", sub: missing.login ? "in den nächsten Wochen" : "ohne Abgaben aus ILIAS" };
}

/** No exam with a date: the exam plan, once it was loaded, doesn't have it yet. */
export function noExam(missing: Pick<MissingData, "central">): string {
  return missing.central ? NOT_LOADED : "Termin folgt";
}
