/**
 * Until which Staatsprüfung a failed first attempt would count as none (Freiversuch, § 22 JAPrO) and a passed one could be
 * repeated for a better grade (Notenverbesserung, § 23): the one that begins at the end of the 8th or 10th semester. These are
 * not the app's study semesters: leave counts too, except for the reasons of § 22 Abs. 2, which only the Landesjustizprüfungsamt
 * judges. So the limit counts every semester since the study start, and `withoutLeave` says where it would lie if none of the
 * student's leave counted. Semesters the app knows nothing of (a Moot Court, a committee) can only move it later.
 */
import type { IsoDate } from "../../time/isoDate";
import { STATE_EXAMS, type Sitting } from "../exams/juraExamDates";
import type { StudyProfile } from "../profile";
import { compareSemesters, nextSemester, parseSemesterName, type SemesterName } from "../semester/semesterName";

const FREE_ATTEMPT_SEMESTERS = 8;
const IMPROVEMENT_SEMESTERS = 10;

/** § 67 Abs. 3 JAPrO: nobody's count has the first three; the fourth is left out for those who began in one of its starts. */
const UNCOUNTED: readonly SemesterName[] = ["SS 2020", "WS 2020/21", "SS 2021"];
const UNCOUNTED_FOR_BEGINNERS: SemesterName = "WS 2021/22";
const BEGINNERS: readonly SemesterName[] = ["WS 2020/21", "SS 2021", "WS 2021/22"];

export interface ExamLimit extends Sitting {
  /** The last day to apply for it, where it is printed. */
  applyBy: IsoDate | null;
  /** Whether a student can still apply for it; where no day is printed, whether it hasn't begun. */
  open: boolean;
}

export interface AttemptLimits {
  start: SemesterName;
  freeAttempt: ExamLimit;
  improvement: ExamLimit;
  /** The leave semesters the count includes, and the limits if none of them counted; null without leave. */
  leave: readonly SemesterName[];
  withoutLeave: { freeAttempt: ExamLimit; improvement: ExamLimit } | null;
}

function counts(name: SemesterName, start: SemesterName): boolean {
  if (UNCOUNTED.includes(name)) return false;
  return !(name === UNCOUNTED_FOR_BEGINNERS && BEGINNERS.includes(start));
}

function limit(start: SemesterName, n: number, skipped: readonly SemesterName[], today: IsoDate): ExamLimit {
  let name = start;
  let count = 0;
  for (;;) {
    if (counts(name, start) && !skipped.includes(name)) count++;
    if (count >= n) break;
    name = nextSemester(name);
  }
  const { term, year } = parseSemesterName(name) ?? { term: "winter", year: 0 };
  const sitting: Sitting = term === "winter" ? { season: "spring", year: year + 1 } : { season: "autumn", year };
  const printed = STATE_EXAMS.find((exam) => exam.season === sitting.season && exam.year === sitting.year);
  // The papers are written in March and September.
  const begins = `${sitting.year}-${sitting.season === "spring" ? "03" : "09"}-01`;
  return { ...sitting, applyBy: printed?.applyBy ?? null, open: (printed?.applyBy ?? begins) >= today };
}

/** Null until the study start is entered. */
export function attemptLimits(profile: StudyProfile, today: IsoDate): AttemptLimits | null {
  const start = profile.studyStart;
  if (start === null) return null;
  const limits = (skipped: readonly SemesterName[]) => ({
    freeAttempt: limit(start, FREE_ATTEMPT_SEMESTERS, skipped, today),
    improvement: limit(start, IMPROVEMENT_SEMESTERS, skipped, today),
  });
  const leave = [...new Set(profile.leaveSemesters)]
    .filter((name) => compareSemesters(name, start) > 0 && counts(name, start))
    .sort(compareSemesters);
  return { start, ...limits([]), leave, withoutLeave: leave.length > 0 ? limits(leave) : null };
}
