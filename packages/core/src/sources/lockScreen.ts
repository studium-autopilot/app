/**
 * What may appear on the lock screen and in notifications, where anyone near the phone reads along. Course and assignment titles
 * never: they can carry a course's join password. Central titles are public and checked, and the student's own titles are theirs;
 * a central one may name its course, as an exam's does (Philip, 02.01.2027). A central registration window of a course bears the course's title
 * (`course`, or `enrollsIn` for "Belegfrist <Code> <Titel>"), so it never shows either.
 * For everything else the app says module code and kind ("B110 · Abgabe 3", with `submissionNumber`).
 */
import type { StudyEvent } from "../events/types";

export function lockScreenTitle(event: StudyEvent): string | null {
  if (event.course || event.enrollsIn) return null;
  return event.source === "central" || event.source === "own" ? event.title : null;
}
