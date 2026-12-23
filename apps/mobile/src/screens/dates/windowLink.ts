/** Where a registration window's own page leads: it named the window and no way to register (UI review 22.12.). */
import type { Registration, StudyEvent } from "@studium-autopilot/core";
import { ALMA_ORIGIN } from "@studium-autopilot/uni";
import { ALMA_START } from "./almaLinks";
import type { RegistrationChecklist } from "./registrationChecklist";

export type WindowLink = { kind: "checklist" } | { kind: "alma"; url: string };

/**
 * An exam registration leads to Prüfungen's checklist while that lists its window; any other window one registers for in Alma to
 * Alma, at the course's own page where the window names it. None once closed, nor for one elsewhere (an ILIAS course, a form),
 * whose link is its source's. `row`: the window as Anmeldungen lists it (`registrationRow`).
 */
export function windowLink(
  event: StudyEvent,
  row: Registration | undefined,
  checklist: RegistrationChecklist | null,
): WindowLink | null {
  if (event.category !== "deadline" || !row || row.phase === "closed") return null;
  const listed =
    checklist !== null &&
    [checklist.window, ...checklist.items.map((item) => item.ownWindow)].some((w) => w?.event.id === event.id);
  if (listed) return { kind: "checklist" };
  if (!/\balma\b/i.test(row.place ?? "")) return null;
  return { kind: "alma", url: event.sourceUrl?.startsWith(`${ALMA_ORIGIN}/`) ? event.sourceUrl : ALMA_START };
}
