/** Deadlines (category `deadline`): open, running or coming, the one that closes first in front. */
import type { StudyEvent } from "../../events/types";
import { addDays, type IsoDate } from "../../time/isoDate";
import { tickedWindows } from "./enrollmentTicks";
import { compareByTime, lastDay, visibleEvents, type EventData } from "./relevance";
import { sameSubmission, submissionTwins } from "./submissionTwins";

export interface Deadline {
  event: StudyEvent;
  start: IsoDate;
  end: IsoDate;
  /** A period that has begun, today included. */
  running: boolean;
  /**
   * The day it is due: a period's last day, also before it opens. Ranked by its opening, the Rückmeldung opening on 15.01. stood
   * before the exam registration closing on 18.01., which costs the semester (UI review 22.12.).
   */
  keyDate: IsoDate;
  keyMinute?: number;
  estimated: boolean;
  /** From the cohort's chat, confirmed by no official source (`StudyEvent.unofficial`). */
  unofficial?: true;
  optional: boolean;
  /** The same submission from the other source (`submissionTwins`), open too: a central deadline's ILIAS submission or the reverse. */
  twin?: StudyEvent;
}

/**
 * Not ticked, not over; `withinDays` keeps only what starts within that many days (a running period always stays). Ticking a
 * deadline in its EventState removes it everywhere, and an enrollment window of a course goes with a tick on any window of that
 * course (`tickedWindows`), Alma's windows of the student's courses (`courseWindows`) included. One submission goes with a tick
 * on any of its entries (`sameSubmission`): the central data's and ILIAS's, and a sheet's weekday dates while the group isn't known.
 */
export function deadlines(data: EventData, today: IsoDate, withinDays?: number): Deadline[] {
  const horizon = withinDays === undefined ? null : addDays(today, withinDays);
  const result = openDeadlineEvents(data, today)
    .filter(({ event }) => lastDay(event) >= today && (horizon === null || event.start <= horizon))
    .map(({ event, twin }) => deadlineAt(event, today, twin));
  return sortDeadlines(result);
}

/**
 * Deadlines whose period overlaps `from`–`to` (a week the week card shows), whatever today is and however far off: a
 * registration that opened before the week and closes in it belongs to it too. Each as it stands on `asOf` (the week's
 * Monday, or today within the week or after it): running then, or over.
 */
export function deadlinesBetween(
  data: EventData,
  today: IsoDate,
  from: IsoDate,
  to: IsoDate,
  asOf: IsoDate,
): Deadline[] {
  const result = openDeadlineEvents(data, today)
    .filter(({ event }) => event.start <= to && lastDay(event) >= from)
    .map(({ event, twin }) => deadlineAt(event, asOf, twin));
  return sortDeadlines(result);
}

/** Visible deadlines the student hasn't ticked, each with its open twin. */
function openDeadlineEvents(data: EventData, today: IsoDate): { event: StudyEvent; twin?: StudyEvent }[] {
  const events = visibleEvents(data, today);
  const ticked = tickedWindows([...events, ...(data.courseWindows ?? [])], data.eventStates);
  const twins = submissionTwins(events);
  const same = sameSubmission(events);
  const open: { event: StudyEvent; twin?: StudyEvent }[] = [];
  for (const event of events) {
    const twin = twins.get(event.id);
    if (event.category !== "deadline" || ticked(event) || same(event).some(ticked)) continue;
    open.push(twin ? { event, twin } : { event });
  }
  return open;
}

function deadlineAt(event: StudyEvent, asOf: IsoDate, twin: StudyEvent | undefined): Deadline {
  const end = lastDay(event);
  // From its first day, as Termine says "läuft · bis …": Heute named a window opening today by its start ("Do 12.11. ·
  // heute") while Termine said "läuft · bis Fr 13.11." (Philip's iPad, 12.11.). Up to its last day: seen after that, a week's
  // window said it still ran (re-review 18.11.).
  const running = end > event.start && event.start <= asOf && asOf <= end;
  const keyMinute = end > event.start ? event.endMinute : event.startMinute;
  return {
    event,
    start: event.start,
    end,
    running,
    keyDate: end,
    ...(keyMinute !== undefined ? { keyMinute } : {}),
    estimated: event.estimated,
    ...(event.unofficial ? { unofficial: true as const } : {}),
    optional: event.optional,
    ...(twin ? { twin } : {}),
  };
}

function sortDeadlines(list: Deadline[]): Deadline[] {
  return list.sort((a, b) =>
    compareByTime(
      { date: a.keyDate, minute: a.keyMinute, title: a.event.title },
      { date: b.keyDate, minute: b.keyMinute, title: b.event.title },
    ),
  );
}
