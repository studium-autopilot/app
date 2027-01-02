/**
 * Where each notification belongs (`NotificationTarget`): the channel of its switch in Einstellungen › Mitteilungen, and the page
 * it is about, which a tap opens. A reminder and a single moved date open the date; several moved dates Termine;
 * timetable and ILIAS changes the page Änderungen; new documents the page of what's new in Unterlagen.
 */
import type { NotificationTarget } from "../native/notifier";
import { overPage } from "../runtime/pages";
import type { DateChange } from "./dateChanges";

/** The event detail as a path (`eventHref` as a link): `/termine/<id>`, the id escaped as a path segment. */
export const eventRoute = (eventId: string): string => `/termine/${encodeURIComponent(eventId)}`;

export const reminderTarget = (eventId: string): NotificationTarget => ({
  channel: "dates",
  route: eventRoute(eventId),
});

export const dateChangesTarget = (changes: readonly DateChange[]): NotificationTarget => {
  const only = changes.length === 1 ? changes[0] : undefined;
  return { channel: "dates", route: only ? eventRoute(only.item.event.id) : overPage("/termine") };
};

export const TIMETABLE_CHANGES_TARGET: NotificationTarget = { channel: "timetable", route: "/aenderungen" };
export const ILIAS_CHANGES_TARGET: NotificationTarget = { channel: "ilias", route: "/aenderungen" };
export const NEW_DOCUMENTS_TARGET: NotificationTarget = { channel: "documents", route: "/unterlagen/neu" };
