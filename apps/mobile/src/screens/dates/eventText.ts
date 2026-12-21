/** The event detail's lines that read the event's state. */
import { closingDay, phaseOf, type IsoDate, type Registration, type StudyEvent } from "@studium-autopilot/core";
import { fullDate, joinParts } from "../../ui/text";
import type { TextTone } from "../../ui/tokens";

/**
 * The registration window in words, ending on the day it closes (`closingDay`: a talk's window that names only its opening
 * closes with the talk), amber only while it is open or coming and the student isn't in yet: green "angemeldet" for an ILIAS
 * group they are in, muted once it closed. With the event's `row` in Anmeldungen (`registrationRow`) its end and phase are the
 * row's, so a talk's "Anmeldestart" entry, which knows no end, closes with the talk as Anmeldungen says.
 */
export function registrationLine(
  event: StudyEvent,
  today: IsoDate,
  row?: Registration,
): { text: string; tone: TextTone } | null {
  const window = event.registration;
  if (!window || (!window.from && !window.until)) return null;
  const closes = row ? row.closes : closingDay(event);
  const span = [window.from ? `ab ${fullDate(window.from)}` : null, closes ? `bis ${fullDate(closes)}` : null]
    .filter(Boolean)
    .join(" ");
  if (window.registered) return { text: joinParts("angemeldet", `Anmeldung ${span}`), tone: "good" };
  return { text: `Anmeldung ${span}`, tone: (row ? row.phase : phaseOf(event, today)) === "closed" ? "muted" : "warn" };
}
