/**
 * The card atop Heute that asks a student without a linked assistant to link one (Philip, 05.12.): every 14 days, never on a device
 * that can't link (no App Attest, the Windows app), never before ILIAS's documents are there, which it is about (Philip, 23.12.:
 * without the Uni-Login it advertised questions to documents that didn't exist), never while a link exists or "Alle trennen und löschen" waits, and never in the
 * demo App Review and the screenshots see (the web harness's `saReminder` shows it there). Per device,
 * as the link is.
 */

/** Days between two showings: the student put it away with Später or opened the linking from it. */
export const REMINDER_DAYS = 14;

const DAY_MS = 86_400_000;

/** What decides the card on this device; null: it never shows here now. */
export interface AssistantReminder {
  /** When the student last put it away; null: never, so it shows at once. */
  putAwayAt: number | null;
}

/** Whether the card may show on this device at all, from the connector's state. */
export function reminderOffered(input: {
  available: boolean;
  linked: boolean;
  deleting: boolean;
  demo: boolean;
  demoShows: boolean;
  documents: boolean;
}): boolean {
  return input.available && input.documents && !input.linked && !input.deleting && (!input.demo || input.demoShows);
}

/** Whether the card shows now: offered, and never put away or put away at least `REMINDER_DAYS` ago. */
export function reminderDue(reminder: AssistantReminder | null, now: number): boolean {
  if (!reminder) return false;
  return reminder.putAwayAt === null || now - reminder.putAwayAt >= REMINDER_DAYS * DAY_MS;
}
