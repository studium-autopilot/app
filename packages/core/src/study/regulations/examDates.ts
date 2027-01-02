/**
 * The dates an exam's rules give, from its day and the general part: the last day to withdraw without a reason, the last day
 * for the certificate after falling ill and the latest semester of the first retake. Berlin wall time;
 * a date the rules don't give, or give unconfirmed, is null, never a guess.
 */
import { addDays, type IsoDate } from "../../time/isoDate";
import { nextSemester, type SemesterName } from "../semester/semesterName";
import type { ExamProcedure } from "./types";
import { workingDaysFrom } from "./workingDays";

export type ExamForm = "written" | "oral" | "other";

const WRITTEN =
  /^(?:schriftlich|written)$|klausur|take-home|written\s+exam|written\s*(?:\/|\s+(?:and\/or|or|and)\s+)\s*oral|oral\s*(?:\/|\s+(?:and\/or|or|and)\s+)\s*written|schriftlich(?:e[nr]?)?\s+(?:(?:modul|abschluss|teil|artenkenntnis)?prüfung|prüfungsleistung)|schriftlich(?:e[nr]?)?\s*(?:\/|\s+(?:und\/oder|oder|und)\s+)\s*mündlich|mündlich(?:e[nr]?)?\s*(?:\/|\s+(?:und\/oder|oder|und)\s+)\s*schriftlich/i;
const ORAL = /oral|mündlich/i;
const NON_ORAL =
  /hausarbeit|essay|portfolio|referat|term\s*paper|assignment|presentation|präsentation|vortrag|projekt|bericht|protokoll|bachelorarbeit|masterarbeit|abschlussarbeit|thesis|exposé|werkstück|dokumentation|keine/i;

/**
 * Classifies an assessment as `"written"`, `"oral"`, or `"other"`: written when it allows a written exam (the exam plan lists
 * written exams, and an empty assessment falls back to `"written"` for exams without catalog text), oral only when it names an
 * oral exam without other non-oral forms (so "Hausarbeit oder mündliche Prüfung" stays `"other"`), and `"other"` for non-exam
 * forms like Hausarbeit, Portfolio or "keine".
 */
export function examForm(assessment: string): ExamForm {
  const text = assessment.trim();
  if (text === "") return "written";
  if (WRITTEN.test(text)) return "written";
  if (ORAL.test(text) && !NON_ORAL.test(text)) return "oral";
  return "other";
}

/**
 * The last day to withdraw without a reason ("bis einschließlich einen Werktag vor dem ersten Tag des Prüfungstermins"); null
 * where the rule has no number for the form, the form is `"other"`, the rule isn't confirmed for the student's exams, or `attempt`
 * (1-indexed) is a retake the rule binds the student to.
 */
export function withdrawalDeadline(
  procedure: ExamProcedure,
  date: IsoDate,
  form: ExamForm,
  attempt = 1,
): IsoDate | null {
  const { unconfirmed, writtenWorkingDays, oralWorkingDays, saturdayCounts, calendarDays, retakesBinding } =
    procedure.withdrawal;
  if (unconfirmed || form === "other" || (retakesBinding && attempt > 1)) return null;
  if (calendarDays !== undefined) return addDays(date, -calendarDays);
  const days = form === "oral" ? oralWorkingDays : writtenWorkingDays;
  return days === null ? null : workingDaysFrom(date, days, saturdayCounts);
}

/**
 * The last day the certificate may come in after falling ill on the exam day, null where only "unverzüglich" applies. Calendar
 * days end on the day itself, also on a weekend: the earlier reading, so a student who keeps to it is never late.
 */
export function certificateDeadline(procedure: ExamProcedure, date: IsoDate): IsoDate | null {
  const certificate = procedure.illness.certificate;
  if (!certificate) return null;
  return "calendarDays" in certificate
    ? addDays(date, certificate.calendarDays)
    : workingDaysFrom(date, -certificate.workingDays, procedure.withdrawal.saturdayCounts);
}

/**
 * The latest semester for the next retake after failing `attempt` (1-indexed, defaulting to 1) in `failedIn` (the semester that
 * failed attempt's exam period belongs to): null where no retake remains (`attempt >= maxAttempts`), where the ordinance sets no
 * deadline, or where `attempt > 1` and `fromPrevious` is absent/false (such ordinances count from the first failure or don't say
 * which attempt they count from, so `failedIn` of a later attempt cannot date the retake). When `attempt === 1` or `fromPrevious`
 * is true, counts `withinSemesters[attempt - 1]` semesters from `failedIn`.
 */
export function retakeDeadline(procedure: ExamProcedure, failedIn: SemesterName, attempt = 1): SemesterName | null {
  const { maxAttempts, withinSemesters, fromPrevious } = procedure.retake;
  if (maxAttempts === null || !Number.isInteger(attempt) || attempt < 1 || attempt >= maxAttempts) return null;
  if (attempt > 1 && !fromPrevious) return null;
  const within = withinSemesters[attempt - 1];
  return within === undefined ? null : nextSemester(failedIn, within);
}
