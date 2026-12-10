import { daysBetween, type Exam, type IsoDate } from "@studium-autopilot/core";
import { distance, joinParts, time } from "../../ui/format";
import { guessWord } from "../../ui/unofficial";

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
export function examTileSub(exam: Pick<Exam, "date" | "startMinute" | "estimated" | "unofficial">, name: string, sitting: string | null, today: IsoDate): string {
  return joinParts(name, distance(exam.date, today), examTileTime(exam, today), sitting, guessWord(exam));
}
