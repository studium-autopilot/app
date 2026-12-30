/** The words of the Lernplan's lock: on its first page (`PlanSetupOffer`) and while an assistant fills it (`PlanSetupAsked`). */
import { count } from "../../ui/text";
import type { LinkedAssistant } from "./assistantHandoff";

/**
 * The button that hands the Lernplan over, the same words wherever it stands: with the assistant's name where only one can be meant.
 * `begun`: linking that one was started and not finished.
 */
export function unlockLabel(linked: readonly Pick<LinkedAssistant, "name">[], begun: string | null = null): string {
  if (!linked.length && begun) return `${begun} fertig verbinden`;
  const only = linked.length === 1 ? linked[0]!.name : null;
  return only ? `Mit ${only} freischalten` : "Mit KI freischalten";
}

/** Whose turn it is, then how much stands; `entered` of the student's `all` modules. */
export function askedHeadline(name: string | null, entered: number, all: number): string {
  if (!entered) return `${name ?? "Deine KI"} ist dran.`;
  if (entered >= all) return "Alles steht.";
  return `${entered} von ${count(all, "Modul", "Modulen")} ${entered === 1 ? "steht" : "stehen"}.`;
}
