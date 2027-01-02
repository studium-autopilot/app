/**
 * The last day to withdraw from a registered exam without a reason, and its words, for every place that says it (Prüfungen' rows
 * and deadlines, Heute's exam time, the exam page's switch): one rule, so they never disagree.
 */
import {
  catalogModule,
  daysBetween,
  examForm,
  stateOf,
  withdrawalDeadline,
  type Exam,
  type ExamProcedure,
  type IsoDate,
  type StudyData,
} from "@studium-autopilot/core";
import { shortDate } from "../../ui/text";

/**
 * While it is ahead: the day for a registered exam still to write, with a published date (before registering there is nothing
 * to withdraw from, and an estimated date gives no day); null where the rules give none for its form, its attempt or programme.
 */
export function withdrawDay(
  procedure: ExamProcedure | null,
  { catalog, modules }: Pick<StudyData, "catalog" | "modules">,
  exam: Exam,
  registered: boolean,
  today: IsoDate,
): IsoDate | null {
  if (!procedure || !registered || !exam.open || exam.interimTest || exam.estimated) return null;
  const form = examForm((exam.moduleCode && catalogModule(catalog, exam.moduleCode)?.assessment) || "");
  const attempt = exam.moduleCode ? stateOf(modules, exam.moduleCode)?.attempt : undefined;
  const day = withdrawalDeadline(procedure, exam.date, form, attempt);
  return day && day >= today ? day : null;
}

/** "abmelden bis Fr 29.01.", "bis heute", "bis morgen"; `capital` where it starts a line ("Abmelden bis …"). */
export function withdrawText(day: IsoDate, today: IsoDate, capital = false): string {
  const days = daysBetween(today, day);
  return `${capital ? "Abmelden" : "abmelden"} bis ${days === 0 ? "heute" : days === 1 ? "morgen" : shortDate(day, today)}`;
}
