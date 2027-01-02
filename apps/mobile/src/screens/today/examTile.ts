import {
  daysBetween,
  isStateExamDate,
  oralExamWeeks,
  type Exam,
  type IsoDate,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { distance, guessWord, joinParts, time } from "../../ui/text";

/** The weeks of an oral state exam where they begin before the next exam with a day: then they are what comes next. */
export function oralWeeksFirst(study: StudyData, exam: Exam | undefined, today: IsoDate): StudyEvent | undefined {
  const weeks = oralExamWeeks(study, today).sort((a, b) => a.start.localeCompare(b.start))[0];
  return weeks && (!exam || weeks.start <= exam.date) ? weeks : undefined;
}

export const nextExamLabel = (event: StudyEvent | undefined): string =>
  event && isStateExamDate(event) ? "Nächste Staatsprüfung" : "Nächste Prüfung";

/**
 * The time of the next exam, on the exam day and the day before: then it is the one fact that matters ("Mo 08.02. · heute ·
 * 12:00"; the tile said "heute" without it, review o2). Further ahead the date and the distance say enough.
 */
export function examTileTime(exam: Pick<Exam, "date" | "startMinute">, today: IsoDate): string | null {
  const days = daysBetween(today, exam.date);
  return exam.startMinute !== undefined && days >= 0 && days <= 1 ? time(exam.startMinute) : null;
}

/**
 * The line under an iPad tile's date: which exam it is, by its module's code and short name ("B290 Global Strategy"; the code
 * alone said little beside the iPhone's "Klausur Global Strategy", review o3), the distance, the time when it is near, the sitting, and whether the date is estimated.
 */
export function examTileSub(
  exam: Pick<Exam, "date" | "startMinute" | "estimated" | "unofficial">,
  name: string,
  sitting: string | null,
  today: IsoDate,
): string {
  return joinParts(name, distance(exam.date, today), examTileTime(exam, today), sitting, guessWord(exam));
}
