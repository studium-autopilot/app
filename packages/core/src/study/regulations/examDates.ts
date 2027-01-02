/**
 * The dates an exam's rules give, from its day and the general part: the last day to withdraw without a reason, the last day
 * for the certificate after falling ill and the latest semester of the first retake. Berlin wall time;
 * a date the rules don't give, or give unconfirmed, is null, never a guess.
 */
import type { StudyEvent } from "../../events/types";
import { addDays, type IsoDate } from "../../time/isoDate";
import { catalogModule } from "../catalog/lookup";
import type { ProgrammeCatalog } from "../rules/types";
import { nextSemester, type SemesterName } from "../semester/semesterName";
import type { ExamProcedure } from "./types";
import { workingDaysFrom } from "./workingDays";

export type ExamForm = "written" | "oral" | "other";

const WRITTEN =
  /^(?:schriftlich|written)$|klausur|take-home|written\s+exam|written\s*(?:\/|\s+(?:and\/or|or|and)\s+)\s*oral|oral\s*(?:\/|\s+(?:and\/or|or|and)\s+)\s*written|schriftlich(?:e[nr]?)?\s+(?:(?:modul|abschluss|teil|artenkenntnis)?prüfung|prüfungsleistung)|schriftlich(?:e[nr]?)?\s*(?:\/|\s+(?:und\/oder|oder|und)\s+)\s*mündlich|mündlich(?:e[nr]?)?\s*(?:\/|\s+(?:und\/oder|oder|und)\s+)\s*schriftlich/i;
const ORAL = /oral|mündlich|\bmdl\b/i;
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
 * What still leads to an exam among the wordings `examForm` calls "other": an exam named beside another form ("Hausarbeit oder
 * mündliche Prüfung"), or a form the handbook leaves open ("je nach Veranstaltung", "Wird noch bekannt gegeben").
 */
const EXAM_POSSIBLE =
  /mündlich\S*\s+\S*prüfung|oral\s+exam|vorlesungsprüfung|praktische\s+prüfung|multimediale\s+prüfung|zwei\s+prüfungen|schriftlichen\s+teilen|lehrprobe|oder\s+testat|leistungsnachweis|prüfungsform|prüfungsleistung(?:en)?\s+(?:nach|in)\s|je\s+nach|nach\s+deren|gemäß|abhängig|^depends\b|table:[^)]*\bw\b|bekannt\s?gegeben|ergänzt|^tbd$|nicht\s+im\s+modulhandbuch/i;

/** An exam the faculty's plan names by its subject or its kind ("Prüfung Biologie", "Theorie Chirurgie", "OSCE 1 Teil Chirurgie"). */
const NAMED_EXAM = /(?:^|[,;]\s)(?:prüfung|theorie|osce)\b/i;

/** Whether the module can get an exam date. In doubt yes: a row too many costs a student less than an exam they never see. */
export function mayHaveExamDate(assessment: string): boolean {
  const text = assessment.trim();
  return examForm(text) !== "other" || EXAM_POSSIBLE.test(text) || NAMED_EXAM.test(text);
}

/** What Alma writes where it names no form: that it isn't known, or only that it is an exam ("Modulprüfung"). */
const NO_FORM =
  /unbekannt|bekannt\s?gegeben|festgelegt|^(?:tbd|n\.\s?n\.|k\.\s?a\.|offen|(?:elektronische\s+)?(?:modul|abschluss|teil)?prüfung(?:sleistung)?)$/i;

/** A form the app knows counts whatever else is said beside it ("Mündliche Prüfung, Termin wird noch bekannt gegeben"). */
const namesNoForm = (form: string) => examForm(form) === "other" && NO_FORM.test(form.trim());

/** Whether the form Alma names for one exam is an exam; null for a word the app doesn't know, where the module's catalog decides. */
export function namesExam(form: string): boolean | null {
  if (namesNoForm(form)) return null;
  return mayHaveExamDate(form) || (NON_ORAL.test(form) ? false : null);
}

/**
 * The form an exam is taken in: the one Alma names for it, since a module that allows a written and an oral exam has another last
 * day to withdraw for each; else what the module's catalog says. A word the app doesn't know is "other": no last day to withdraw
 * is better than one too late.
 */
export function examFormOf(event: Pick<StudyEvent, "alma" | "moduleCode">, catalog: ProgrammeCatalog): ExamForm {
  const module = event.moduleCode === undefined ? undefined : catalogModule(catalog, event.moduleCode);
  const named = event.alma?.form;
  return examForm(named === undefined || namesNoForm(named) ? (module?.assessment ?? "") : named);
}

/** The last day to withdraw from an exam (`withdrawalDeadline`), by Alma's form and by the earlier day where Alma names another. */
export function examWithdrawal(
  procedure: ExamProcedure,
  event: Pick<StudyEvent, "alma" | "moduleCode" | "start">,
  catalog: ProgrammeCatalog,
): IsoDate | null {
  const { alma, start } = event;
  return withdrawalDeadline(procedure, alma && alma.day < start ? alma.day : start, examFormOf(event, catalog));
}

/**
 * The last day to withdraw without a reason ("bis einschließlich einen Werktag vor dem ersten Tag des Prüfungstermins"); null
 * where the rule has no number for the form, the form is `"other"`, or the rule isn't confirmed for the student's exams.
 */
export function withdrawalDeadline(procedure: ExamProcedure, date: IsoDate, form: ExamForm): IsoDate | null {
  const { writtenWorkingDays, oralWorkingDays, saturdayCounts, unconfirmed, oralUnconfirmed } = procedure.withdrawal;
  if (unconfirmed || form === "other" || (form === "oral" && oralUnconfirmed)) return null;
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
