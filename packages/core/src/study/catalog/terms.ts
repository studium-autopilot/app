/** The term a module runs in against a study semester of the model plans, which all begin in the winter semester. */
import type { ModuleFacts } from "../rules/types";

/** Whether the module begins in study semester `studySemester`; yes where its source names no term. */
export function offeredIn({ offered }: Pick<ModuleFacts, "offered">, studySemester: number): boolean {
  return offered.length === 0 || offered.includes(studySemester % 2 === 1 ? "winter" : "summer");
}
