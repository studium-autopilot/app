/**
 * "Everything understood after 70 % of the time": the date by which every chapter should be understood, so that the rest of the
 * time until the exam is left for exam preparation. The share is the student's choice (60, 70 or 80 %), else it follows the
 * target grade (better grades need more preparation time), else 70 %.
 */
import { addDays, daysBetween, mondayOf, type IsoDate } from "../time/isoDate";

export const TARGET_SHARES: readonly number[] = [0.6, 0.7, 0.8];
export const DEFAULT_SHARE = 0.7;

export type ShareSource = "choice" | "targetGrade" | "default";

export function shareFromTargetGrade(grade: number | null): number {
  if (grade === null || !Number.isFinite(grade) || grade < 1 || grade > 4) return DEFAULT_SHARE;
  return grade <= 1.5 ? 0.6 : grade <= 2.5 ? 0.7 : 0.8;
}

export function chooseShare(
  choicePercent: number | null,
  targetGrade: number | null,
): { share: number; source: ShareSource } {
  if (choicePercent !== null && TARGET_SHARES.some((share) => Math.round(share * 100) === choicePercent)) {
    return { share: choicePercent / 100, source: "choice" };
  }
  const valid = targetGrade !== null && Number.isFinite(targetGrade) && targetGrade >= 1 && targetGrade <= 4;
  return valid
    ? { share: shareFromTargetGrade(targetGrade), source: "targetGrade" }
    : { share: DEFAULT_SHARE, source: "default" };
}

/** Sunday of the week in which `share` of the days from start to exam have passed, at most the Sunday before the exam week. */
export function targetDate(start: IsoDate, exam: IsoDate, share: number): IsoDate {
  const day = addDays(start, Math.round(daysBetween(start, exam) * share));
  const sunday = addDays(mondayOf(day), 6);
  const latest = addDays(mondayOf(exam), -1);
  return sunday < latest ? sunday : latest;
}
