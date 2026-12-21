/**
 * One tick counts for the whole course (Philip, 17.11.: "angemeldet" for every registration window of it). A student who ticked
 * one of a course's Alma windows off is not reminded of its others: Alma's phases, a group's own window beside the course's, the
 * export's date for a course without a series beside the window its series carries later. A course is its semester, module and
 * title (`StudyEvent.enrollsIn`): B321's two courses share module and semester, so each keeps its own. An ILIAS group's sign-up
 * and an exam registration name no course and count only for themselves.
 */
import type { EventState, StudyEvent } from "../../events/types";
import { titleKey } from "../../text";
import { eventStateOf } from "./relevance";

function courseOf(event: StudyEvent): string | undefined {
  const course = event.enrollsIn;
  return course && event.moduleCode !== undefined
    ? `${course.semester}|${event.moduleCode}|${titleKey(course.title)}`
    : undefined;
}

/** Whether an event is ticked off: itself, or another of `events` that enrolls in the same course. */
export function tickedWindows(
  events: readonly StudyEvent[],
  states: readonly EventState[],
): (event: StudyEvent) => boolean {
  const ticked = (event: StudyEvent) => eventStateOf(states, event.id)?.done === true;
  const courses = new Set(events.filter(ticked).map(courseOf));
  return (event) => {
    const course = courseOf(event);
    return ticked(event) || (course !== undefined && courses.has(course));
  };
}
