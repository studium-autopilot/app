import { daysBetween, isDone, type Exam, type IsoDate, type ModuleState } from "@studium-autopilot/core";
import { examFact } from "./studyModel";

/**
 * The one fact a module page leads with, where the module stands, in the order a student asks it (Philip, 13.11.: "Es ist immer
 * noch nicht genug Hierarchie da"; a line of small properties left nothing to land on):
 * - done with a grade: the grade ("Note 2,3"); done without one, the status says it all;
 * - an exam ahead, or one written while the module is still open: the exam and its distance ("Prüfung in 88 Tagen");
 * - an exam expected without a date: "Termin folgt";
 * - a module that doesn't run now and is planned: the semester ("Geplant für SS 2027");
 * - else nothing, and the status stands alone.
 */
export type ModuleHeadline =
  | { kind: "grade"; grade: number }
  | { kind: "exam"; exam: Exam }
  | { kind: "pending" }
  | { kind: "planned"; semester: string }
  | { kind: "none" };

export function moduleHeadline(
  state: ModuleState | undefined,
  exam: Exam | null,
  examExpected: boolean,
  running: boolean,
): ModuleHeadline {
  const status = state?.status ?? "open";
  if (isDone(status)) return state?.grade !== undefined ? { kind: "grade", grade: state.grade } : { kind: "none" };
  const fact = examFact(exam, status, examExpected);
  if (exam && fact === "next") return { kind: "exam", exam };
  if (!running && state?.plannedSemester) return { kind: "planned", semester: state.plannedSemester };
  if (fact === "pending") return { kind: "pending" };
  return { kind: "none" };
}

/**
 * Whether the header's line ends in the module's status as a word. Not "läuft": a page with this week's classes says that, and
 * right over "läuft bis 09:45" it read as the exam running, in a colour that looked like a link (module page declutter, round
 * 3). Nor "geplant" after "Geplant für SS 2027". Every other status says what a student did or has to do ("angemeldet",
 * "nicht bestanden", "offen"). The status itself is Modulinfo's and the ⋯ menu's.
 */
export function statusInHeader(status: ModuleState["status"], headline: ModuleHeadline): boolean {
  if (status === "running") return false;
  return !(status === "planned" && headline.kind === "planned");
}

/** From this many days before it an exam leads its module's page again. */
const EXAM_NEAR_DAYS = 21;

/**
 * Whether the fact leads the page as its one statement in the serif, or stands as a line under the title (module page
 * declutter, round 2: "Prüfung in 74 Tagen" as the page's largest words outweighed today's class): a grade does, and an exam
 * from three weeks before it until its day. Everything else is a line: an exam further away, one without a date, a planned
 * semester.
 */
export function headlineLeads(headline: ModuleHeadline, today: IsoDate): boolean {
  if (headline.kind === "grade") return true;
  if (headline.kind !== "exam") return false;
  const days = daysBetween(today, headline.exam.date);
  return days >= 0 && days <= EXAM_NEAR_DAYS;
}
