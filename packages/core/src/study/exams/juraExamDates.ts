/**
 * The days of law's two exams as their offices print them, never worked out from a rule: the Staatsprüfung's from the
 * Landesjustizprüfungsamt's Terminübersichten, the Universitätsprüfung's from the faculty's Prüfungsamt. Checked 2027-01-02. Once
 * the last ones are past, the app says what the ordinance says and gives no day.
 */
import type { IsoDate } from "../../time/isoDate";

/** An exam campaign: in spring at the end of a winter semester, in autumn at the end of a summer semester. */
export interface Sitting {
  season: "spring" | "autumn";
  year: number;
}

export interface StateExamDates extends Sitting {
  /** The last day the Landesjustizprüfungsamt takes an application. */
  applyBy: IsoDate;
  written: readonly [IsoDate, IsoDate];
  oralFrom: IsoDate;
}

export interface UniversityExamDates extends Sitting {
  /** The last day to register, for the Klausur with the oral part or, after a Studienarbeit, for the oral part alone. */
  applyBy: IsoDate;
  /** The last day a Studienarbeit can be handed out for this campaign. */
  paperBy: IsoDate;
  written: IsoDate;
  /** "voraussichtlich" */
  oral: readonly [IsoDate, IsoDate];
}

export const STATE_EXAMS: readonly StateExamDates[] = [
  {
    season: "spring",
    year: 2027,
    applyBy: "2026-10-31",
    written: ["2027-03-03", "2027-03-11"],
    oralFrom: "2027-06-21",
  },
  {
    season: "autumn",
    year: 2027,
    applyBy: "2027-04-30",
    written: ["2027-09-08", "2027-09-16"],
    oralFrom: "2028-01-07",
  },
];

export const UNIVERSITY_EXAMS: readonly UniversityExamDates[] = [
  {
    season: "spring",
    year: 2027,
    applyBy: "2026-12-15",
    paperBy: "2027-02-15",
    written: "2027-03-16",
    oral: ["2027-06-07", "2027-06-18"],
  },
  {
    season: "autumn",
    year: 2027,
    applyBy: "2027-06-30",
    paperBy: "2027-07-31",
    written: "2027-09-21",
    oral: ["2027-12-06", "2027-12-22"],
  },
];

/** The next Universitätsprüfung a student can still register for, of those printed. */
export function nextUniversityExam(today: IsoDate): UniversityExamDates | null {
  return UNIVERSITY_EXAMS.find((exam) => exam.applyBy >= today) ?? null;
}

/** The printed campaigns that aren't over: one a student may be registered for already, and the next to register for. */
export function universityExams(today: IsoDate): readonly UniversityExamDates[] {
  return UNIVERSITY_EXAMS.filter((exam) => exam.oral[1] >= today);
}
