/**
 * The last day to withdraw from a registered exam without a reason, and its words, for every place that says it (Prüfungen' rows
 * and deadlines, Heute's exam time, the exam page's switch): one rule, so they never disagree.
 */
import {
  daysBetween,
  examWithdrawal,
  type Exam,
  type ExamProcedure,
  type IsoDate,
  type ProgrammeCatalog,
  type WithdrawalDay,
} from "@studium-autopilot/core";
import { shortDate } from "../../ui/text";

/**
 * While it is ahead: the day for a registered exam still to write, with a published date (before registering there is nothing
 * to withdraw from, and an estimated date gives no day); null where the rules give none for its form or programme. Of an exam
 * that may be written or oral the earlier day, and once that is over the other form's: then it isn't too late yet.
 */
export function withdrawDay(
  procedure: ExamProcedure | null,
  catalog: ProgrammeCatalog,
  exam: Exam,
  registered: boolean,
  today: IsoDate,
): WithdrawalDay | null {
  if (!procedure || !registered || !exam.open || exam.interimTest || exam.estimated) return null;
  const by = examWithdrawal(procedure, exam.event, catalog);
  if (!by || by.day >= today) return by;
  return by.later && by.later >= today ? { day: by.later, onlyIf: by.onlyIf === "oral" ? "written" : "oral" } : null;
}

const until = (day: IsoDate, today: IsoDate) => {
  const days = daysBetween(today, day);
  return `bis ${days === 0 ? "heute" : days === 1 ? "morgen" : shortDate(day, today)}`;
};

/** The condition of a day that holds for one form only: "falls mündlich, sonst bis Di 09.02."; null for a day that is certain. */
export const withdrawalCondition = ({ onlyIf, later }: WithdrawalDay, today: IsoDate): string | null =>
  onlyIf
    ? `falls ${onlyIf === "oral" ? "mündlich" : "schriftlich"}${later ? `, sonst ${until(later, today)}` : ""}`
    : null;

/** "abmelden bis Fr 29.01.", "bis heute", "bis morgen"; "abmelden bis Di 02.02., falls mündlich, sonst bis Di 09.02.". */
export function withdrawText(by: WithdrawalDay, today: IsoDate): string {
  const condition = withdrawalCondition(by, today);
  return `abmelden ${until(by.day, today)}${condition ? `, ${condition}` : ""}`;
}
