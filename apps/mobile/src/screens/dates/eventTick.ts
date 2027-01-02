/**
 * The detail screen's "Erledigt" for one submission that the lists show more than once (`sameSubmission`): the central data's
 * and ILIAS's (`submissionTwins`), and a sheet's date per tutorial weekday while the student's group isn't known
 * (`unsureSiblings`). Termine strikes all of them when any is ticked, so the switch shows that shared tick, and switching it off
 * clears every one: a tick left on another entry would keep the rows struck and the reminders off, and undoing it would take
 * finding that row. Switching it on ticks the sheet's weekday dates too, so the tick outlasts the student picking their group,
 * which leaves only that group's date. Switching it off after that clears the dates the list no longer shows as well, with their
 * twins: left ticked, they would silence the sheet again once the group changes or Alma cancels it.
 */
import {
  eventStateOf,
  forMyGroups,
  sameSubmission,
  submissionTwins,
  type EventState,
  type StudyEvent,
} from "@studium-autopilot/core";
import { windowsWidgetBoard } from "../../native/desktopPlatform";
import type { DeviceWord } from "../settings/storageText";

export interface EventTick {
  done: boolean;
  /** Ticked through the other half only, so the switch can say where. */
  viaTwin?: StudyEvent;
  /** What switching it on ticks: the event, and the other weekdays' dates of its sheet while the group isn't known. */
  ticks: string[];
  /** What switching it off clears: the event, and every other entry of its submission that is ticked, listed or not. */
  clears: string[];
}

/**
 * `events` as Termine lists them (`calendarEvents`), so the switch pairs what Termine strikes; `groupDates` every weekday's date
 * of the sheets before the list kept the student's group's (`StudyData.groupDates`).
 */
export function eventTick(
  event: StudyEvent,
  events: readonly StudyEvent[],
  states: readonly EventState[],
  groupDates: readonly StudyEvent[] = [],
): EventTick {
  const twin = submissionTwins(events).get(event.id);
  const others = sameSubmission(events)(event);
  const ticked = (other: StudyEvent) => eventStateOf(states, other.id)?.done === true;
  // The submission as it stood while the group wasn't known: every weekday's date of each sheet, with the twins they had then.
  // From ILIAS's row too, which is no sheet's date itself but pairs with one of them.
  const dates = forMyGroups(groupDates, new Map());
  const unknown = [...events.filter((other) => !dates.some((date) => date.id === other.id)), ...dates];
  const self = unknown.find((other) => other.id === event.id);
  const before = self ? sameSubmission(unknown)(self) : [];
  const own = ticked(event);
  const twinDone = twin !== undefined && ticked(twin);
  // The twin keeps its own tick, as before: it is ticked through this one.
  const sheet = others.filter((other) => other.forGroups?.unsure && other !== twin);
  return {
    done: own || others.some(ticked),
    ...(!own && twinDone ? { viaTwin: twin } : {}),
    ticks: [event.id, ...sheet.map((other) => other.id)],
    clears: [...new Set([event.id, ...[...others, ...before].filter(ticked).map((other) => other.id)])],
  };
}

/**
 * Where a ticked event no longer shows. On Windows 11 the Store app has widgets (`windowsWidgetBoard`). Android has none, since
 * expo-widgets there can neither open the app from a widget nor keep a timeline.
 */
const TICK_HIDES: Readonly<Record<DeviceWord, () => string>> = {
  iPhone: () => "Heute, Erinnerungen und Widgets",
  iPad: () => "Heute, Erinnerungen und Widgets",
  Android: () => "Heute und Erinnerungen",
  PC: () => (windowsWidgetBoard() ? "Heute, Erinnerungen und Widgets" : "Heute und Erinnerungen"),
};

/** The switch's line: what a tick does, and through which half it came. */
export function tickDetail(tick: EventTick, device: DeviceWord): string {
  if (!tick.done) return "offen";
  const via = tick.viaTwin
    ? tick.viaTwin.source === "ilias"
      ? "mit der ILIAS-Abgabe abgehakt"
      : "mit der Frist der zentralen Daten abgehakt"
    : "abgehakt";
  return `${via}, nicht mehr in ${TICK_HIDES[device]()}`;
}
