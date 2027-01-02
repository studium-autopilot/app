/** Where a registration window leads, on its own page and on its row in Termine: both named the window and no way to register (UI review 22.12.). */
import { isAllowedLink, SOURCE_LINK_DOMAINS, type Registration, type StudyEvent } from "@studium-autopilot/core";
import { ALMA_ORIGIN, ILIAS_ORIGIN } from "@studium-autopilot/uni";
import { ALMA_START } from "./almaLinks";
import type { RegistrationChecklist } from "./registrationChecklist";

export type WindowLink = { kind: "checklist" } | { kind: "alma" | "ilias" | "source"; url: string };

export const WINDOW_LINK_LABEL: Readonly<Record<WindowLink["kind"], string>> = {
  checklist: "Zu deinen Prüfungen",
  alma: "In Alma öffnen",
  ilias: "In ILIAS öffnen",
  source: "Quelle öffnen",
};

/**
 * An exam registration leads to Prüfungen's checklist while that lists its window; any other window one registers for in Alma to
 * Alma, at the course's own page where the window names it; one in an ILIAS course to that course. None once closed, nor for one
 * elsewhere (a form), whose link is its source's. `row`: the window as Termine lists it (`registrationRow`).
 */
export function windowLink(
  event: StudyEvent,
  row: Registration | undefined,
  checklist: RegistrationChecklist | null,
): WindowLink | null {
  if (event.category !== "deadline" || !row || row.phase === "closed") return null;
  // The checklist may list a shared window under another of its subjects than its page does, once one of them is ticked off.
  const ids = event.sharedBy?.map((entry) => entry.event.id) ?? [event.id];
  const listed =
    checklist !== null &&
    [checklist.window, ...checklist.items.map((item) => item.ownWindow)].some((w) => w && ids.includes(w.event.id));
  if (listed) return { kind: "checklist" };
  if (/\bilias\b/i.test(row.place ?? "") && event.sourceUrl?.startsWith(`${ILIAS_ORIGIN}/`))
    return { kind: "ilias", url: event.sourceUrl };
  if (!/\balma\b/i.test(row.place ?? "")) return null;
  return { kind: "alma", url: event.sourceUrl?.startsWith(`${ALMA_ORIGIN}/`) ? event.sourceUrl : ALMA_START };
}

/** Its row's button in Termine: the same, else the source's page, where the form is; none before the window opens. */
export function rowLink(
  date: StudyEvent,
  window: Registration,
  checklist: RegistrationChecklist | null,
): WindowLink | null {
  if (window.phase !== "open") return null;
  const url = date.sourceUrl;
  return (
    windowLink(date, window, checklist) ??
    (url && isAllowedLink(url, SOURCE_LINK_DOMAINS) ? { kind: "source", url } : null)
  );
}
