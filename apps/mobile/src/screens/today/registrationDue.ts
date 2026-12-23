/** The exams still to register that Heute names above its tiles. */
import { daysBetween, eventStateOf, examOverview, type IsoDate, type StudyData } from "@studium-autopilot/core";
import type { EnrollmentCheck } from "../../state/connections";
import {
  itemWindow,
  openRegistrations,
  registrationChecklist,
  type OpenRegistration,
} from "../dates/registrationChecklist";

/**
 * How long before a window closes Heute names it. A window is open for up to six weeks, and a student who won't take an exam has
 * no way to say so in the checklist: the line would stand there all the while (Philip, 23.12.). Before, the window is under Fristen.
 */
export const REGISTRATION_DAYS = 14;

/**
 * As Prüfungen counts them (`openRegistrations`), in a window's last 14 days; one without an end, whose last days nobody knows,
 * always. Not a window ticked off, whose switch promises it leaves Heute.
 */
export function registrationsDue(
  study: StudyData,
  today: IsoDate,
  enrollments: EnrollmentCheck | null,
): OpenRegistration[] {
  const checklist = registrationChecklist(study, examOverview(study, today), today, enrollments);
  if (!checklist) return [];
  const items = checklist.items.filter(
    (item) => !eventStateOf(study.eventStates, itemWindow(item, checklist).event.id)?.done,
  );
  return openRegistrations({ ...checklist, items }).filter(
    ({ window }) => window.closes === undefined || daysBetween(today, window.closes) <= REGISTRATION_DAYS,
  );
}
