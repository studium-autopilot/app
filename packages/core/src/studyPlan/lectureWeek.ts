/**
 * A week of the lecture as a chapter ("Vorlesung ab 12.10."), for a module with no outline to go by (`lectureWeekSuggestion`). The
 * title is where the week is kept: it survives the chapter sheet's text and every device's sync as it is, and a student who gives
 * the line a topic of its own makes it an ordinary chapter.
 */
import { semesterOfDate, type SemesterName } from "../study/semester/semesterName";
import { addDays, isIsoDate, type IsoDate } from "../time/isoDate";

const TITLE = /^Vorlesung ab (\d{2})\.(\d{2})\.$/;

export const lectureWeekTitle = (monday: IsoDate): string =>
  `Vorlesung ab ${monday.slice(8, 10)}.${monday.slice(5, 7)}.`;

/** Whether a chapter is a week of the lecture, not a topic. */
export const isLectureWeek = (title: string): boolean => TITLE.test(title.trim());

/** The Monday such a title names in the list's semester; null for any other title. */
export function lectureWeekOf(title: string, semester: SemesterName): IsoDate | null {
  const [, day, month] = TITLE.exec(title.trim()) ?? [];
  const year = Number(/\d{4}/.exec(semester)?.[0]);
  if (!day || !month || !year) return null;
  for (const y of [year, year + 1]) {
    const date = `${y}-${month}-${day}`;
    // The first lecture week may begin in the days before its semester does.
    if (isIsoDate(date) && semesterOfDate(addDays(date, 6)) === semester) return date;
  }
  return null;
}
