/**
 * The dates an exam's rules give, from its day and the general part: the last day to withdraw without a reason, the last day
 * for the certificate after falling ill and the latest semester of the first retake. Berlin wall time;
 * a date the rules don't give, or give unconfirmed, is null, never a guess.
 */
import { addDays, type IsoDate } from "../../time/isoDate";
import { nextSemester, type SemesterName } from "../semester/semesterName";
import type { ExamProcedure } from "./types";
import { workingDaysFrom } from "./workingDays";

export type ExamForm = "written" | "oral";

/**
 * Written unless the module's assessment names only an oral exam ("Lecture: Oral Exam", "mündliche Prüfung"): the exam plan the
 * dates come from lists written exams, and an assessment that also allows a written one is written there.
 */
export function examForm(assessment: string): ExamForm {
  return /oral|mündlich/i.test(assessment) && !/written|klausur|schriftlich|take-home/i.test(assessment)
    ? "oral"
    : "written";
}

/**
 * The last day to withdraw without a reason ("bis einschließlich einen Werktag vor dem ersten Tag des Prüfungstermins"); null
 * where the rule has no number for the form or isn't confirmed for the student's exams.
 */
export function withdrawalDeadline(procedure: ExamProcedure, date: IsoDate, form: ExamForm): IsoDate | null {
  if (procedure.withdrawal.unconfirmed) return null;
  const { writtenWorkingDays, oralWorkingDays, saturdayCounts } = procedure.withdrawal;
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
 * The latest semester of the first retake after a failed exam of `failedIn` (the semester its exam period belongs to): null where
 * the ordinance sets no deadline. Later retakes stay undated (see `RetakeRule.withinSemesters`).
 */
export function retakeDeadline(procedure: ExamProcedure, failedIn: SemesterName): SemesterName | null {
  const within = procedure.retake.withinSemesters[0];
  return within === undefined || procedure.retake.maxAttempts < 2 ? null : nextSemester(failedIn, within);
}
