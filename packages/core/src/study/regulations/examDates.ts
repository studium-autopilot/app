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

/** The short forms Alma and the handbooks write, spelled out for the patterns below ("Klausur oder mündl. Prüfung", "schriftl."). */
const spelledOut = (text: string) =>
  text
    .replace(/\b(?:mündl|münd|mdl)\b\.?\s*/gi, "mündlich ")
    .replace(/\b(?:schriftl|schr)\b\.?\s*/gi, "schriftlich ")
    .trim();

const WRITTEN =
  /^(?:schriftlich|written)$|klausur|take-home|written\s+exam|written\s*(?:\/|\s+(?:and\/or|or|and)\s+)\s*oral|oral\s*(?:\/|\s+(?:and\/or|or|and)\s+)\s*written|schriftlich(?:e[nr]?)?\s+(?:(?:modul|abschluss|teil|artenkenntnis)?prüfung|prüfungsleistung)|schriftlich(?:e[nr]?)?\s*(?:\/|\s+(?:und\/oder|oder|und)\s+)\s*mündlich|mündlich(?:e[nr]?)?\s*(?:\/|\s+(?:und\/oder|oder|und)\s+)\s*schriftlich/i;
const ORAL = /oral|mündlich/i;
const WORK =
  /hausarbeit|essay|portfolio|referat|term\s*paper|assignment|presentation|präsentation|vortrag|projekt|bericht|protokoll|bachelorarbeit|masterarbeit|abschlussarbeit|thesis|exposé|werkstück|dokumentation/i;
const NON_ORAL = new RegExp(`${WORK.source}|keine`, "i");
/** An oral exam, not a course or a talk ("Oral Communication", "mündliche Präsentation"). */
const ORAL_EXAM = /oral(?!\s+(?:communication|presentation))|mündlich(?!\S*\s+(?:präsentation|\S*vortr))/i;

/**
 * Classifies an assessment as `"written"`, `"oral"`, or `"other"`: written when it allows a written exam, also beside an oral one
 * (`examFormsOf` names both) and for an empty assessment, where nothing rules an exam out; oral only when it names an oral exam
 * without other non-oral forms (so "Hausarbeit oder mündliche Prüfung" stays `"other"`), and `"other"` for non-exam forms like
 * Hausarbeit, Portfolio or "keine".
 */
export function examForm(assessment: string): ExamForm {
  const text = spelledOut(assessment);
  if (text === "") return "written";
  if (WRITTEN.test(text)) return "written";
  if (ORAL.test(text) && !NON_ORAL.test(text)) return "oral";
  return "other";
}

/**
 * What still leads to an exam among the wordings `examForm` calls "other": an exam named beside another form ("Hausarbeit oder
 * mündliche Prüfung"), a test or an exam whose kind isn't said ("Test (90 Min.)", "Prüfung auf dem Niveau HSK 4"), or a form the
 * handbook leaves open ("je nach Veranstaltung", "Wird noch bekannt gegeben").
 */
const EXAM_POSSIBLE =
  /\btests?\b|^prüfung\b|mündlich\S*\s+\S*prüfung|oral\s+exam|vorlesungsprüfung|praktische\s+prüfung|multimediale\s+prüfung|zwei\s+prüfungen|schriftlichen\s+teilen|lehrproben?\b|oder\s+testat|leistungsnachweis|prüfungsform|prüfungsleistung(?:en)?\s+(?:nach|in)\s|je\s+nach|nach\s+deren|gemäß|abhängig|^depends\b|table:[^)]*\bw\b|bekannt\s?gegeben|ergänzt|^tbd$|nicht\s+im\s+modulhandbuch/i;

/** Whether the module can get an exam date. In doubt yes: a row too many costs a student less than an exam they never see. */
export function mayHaveExamDate(assessment: string): boolean {
  return examForm(assessment) !== "other" || EXAM_POSSIBLE.test(spelledOut(assessment));
}

/** What Alma writes where it names no form: that it isn't known, or only that it is an exam ("Modulprüfung"). */
const NO_FORM =
  /unbekannt|bekannt\s?gegeben|festgelegt|^(?:tbd|n\.\s?n\.|k\.\s?a\.|offen|(?:elektronische\s+)?(?:modul|abschluss|teil)?prüfung(?:sleistung)?)$/i;

/** A form the app knows counts whatever else is said beside it ("Mündliche Prüfung, Termin wird noch bekannt gegeben"). */
const namesNoForm = (form: string) => examForm(form) === "other" && NO_FORM.test(form.trim()) && !WORK.test(form);

/** Whether the form Alma names for one exam is an exam; null for a word the app doesn't know, where the module's catalog decides. */
export function namesExam(form: string): boolean | null {
  if (namesNoForm(form)) return null;
  // What is still open beside a form is its topic or day: "Hausarbeit, Thema wird noch bekannt gegeben" is a Hausarbeit.
  return mayHaveExamDate(form.replace(/bekannt\s?gegeben/i, "")) || (NON_ORAL.test(form) ? false : null);
}

type DatedExam = Pick<StudyEvent, "alma" | "moduleCode" | "source" | "start" | "startMinute">;

/** The central exam plan's exams are written, except the chairs', for which it names neither a time nor a form. */
const inWrittenPlan = ({ source, startMinute }: DatedExam) => source === "central" && startMinute !== undefined;

/**
 * The forms an exam can be taken in: the one Alma names for it, else what the module's catalog says. Two where that names a
 * written and an oral exam, as a choice or as two parts, or where neither names any (a module outside the catalog), and nothing
 * says which one the date is for: the plan does, unless Alma books the student for another day. A word the app doesn't know is
 * "other": no last day to withdraw is better than one too late.
 */
export function examFormsOf(event: DatedExam, catalog: ProgrammeCatalog): readonly ExamForm[] {
  const module = event.moduleCode === undefined ? undefined : catalogModule(catalog, event.moduleCode);
  const named = event.alma?.form;
  const text = spelledOut(named === undefined || namesNoForm(named) ? (module?.assessment ?? "") : named);
  const form = examForm(text);
  const planned = inWrittenPlan(event) && (!event.alma || event.alma.day === event.start);
  return form === "written" && (text === "" || ORAL_EXAM.test(text)) && !planned ? ["written", "oral"] : [form];
}

/** The last day to withdraw from an exam. Where it may be written or oral: the earlier day, the form it holds for, the other's day. */
export interface WithdrawalDay {
  day: IsoDate;
  onlyIf?: ExamForm;
  later?: IsoDate;
}

/**
 * The last day to withdraw from an exam (`withdrawalDeadline`), by its form and by the earlier day where Alma names another. Of an
 * exam that may be either the plan's day is the written one's, so if it is oral, Alma's counts. Null as soon as the rules leave
 * one possible form open, since the other's day could be too late.
 */
export function examWithdrawal(
  procedure: ExamProcedure,
  event: DatedExam,
  catalog: ProgrammeCatalog,
): WithdrawalDay | null {
  const { alma, start } = event;
  const forms = examFormsOf(event, catalog);
  const dayOf = (form: ExamForm) =>
    alma && (alma.day < start || (form === "oral" && forms.length > 1 && inWrittenPlan(event))) ? alma.day : start;
  const days = forms.map((form) => ({
    form,
    day: withdrawalDeadline(procedure, dayOf(form), form),
  }));
  const [first, second = first] = days.sort((a, b) => ((a.day ?? "") < (b.day ?? "") ? -1 : 1));
  if (!first?.day || !second?.day) return null;
  return first.day === second.day ? { day: first.day } : { day: first.day, onlyIf: first.form, later: second.day };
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
  if (!Number.isInteger(attempt) || attempt < 1 || attempt >= maxAttempts) return null;
  if (attempt > 1 && !fromPrevious) return null;
  const within = withinSemesters[attempt - 1];
  return within === undefined ? null : nextSemester(failedIn, within);
}
