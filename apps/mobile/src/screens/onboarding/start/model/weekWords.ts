import { semesterOfDate, semesterWeeks, type IsoDate, type SemesterCalendar } from "@studium-autopilot/core";
import { longDay, monthName } from "../../../../ui/text";
import type { RoadWeek } from "../world/roadModel";

/** What the line under the title says about the week before the student's feet. */
function wordsOf(week: RoadWeek, lectureWeek: number | null, today: IsoDate): string {
  if (week.index === 0) return longDay(today);
  const [, month = "1", day = "1"] = week.monday.split("-");
  const date = `ab ${Number(day)}. ${monthName(Number(month))}`;
  if (week.kind === "exam") return `Prüfungen, ${date}`;
  if (week.kind === "break") return `${week.word ?? "Pause"}, ${date}`;
  if (week.kind === "free") return `vorlesungsfrei, ${date}`;
  return lectureWeek ? `${lectureWeek}. Vorlesungswoche, ${date}` : date;
}

/** The same for every week of a road, by its distance from this one. */
export function weekWords(
  weeks: readonly RoadWeek[],
  calendar: SemesterCalendar,
  today: IsoDate,
): ReadonlyMap<number, string> {
  const { weeks: numbered } = semesterWeeks(calendar, semesterOfDate(today));
  const numbers = new Map(numbered.map((one) => [one.monday, one.lectureWeek]));
  return new Map(weeks.map((one) => [one.index, wordsOf(one, numbers.get(one.monday) ?? null, today)]));
}
