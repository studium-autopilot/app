import { lastDay, type EmptyWeek, type IsoDate, type QuietWeek, type StudyEvent } from "@studium-autopilot/core";
import { dateRange, joinParts, shortDate } from "../../ui/text";
import { breakName } from "../model/calendarNames";

const SITTING = { main: "Haupttermin", resit: "Nachholtermin" } as const;

/**
 * A week without sessions in the week card's words: what the week is (`title`: "Vorlesungsfrei", "Weihnachtspause",
 * "Vorlesungen ab Mo 12.10.") and what the calendar says about it (`meta`, empty when nothing): the break's dates, the exam
 * period it lies in as the semester strip marks it ("Prüfungsphase Nachholtermin 30.03. – 10.04. (geschätzt)"), and after the
 * lectures when they begin again. "vorlesungsfrei" alone told a student nothing they could plan by (Philip, 18.11.). `shared`:
 * another university teaches part of the degree, so a week without sessions is one only as far as Alma knows.
 */
export function quietWeekText(
  empty: EmptyWeek,
  quiet: QuietWeek,
  today: IsoDate,
  shared = false,
): { title: string; meta: string } {
  const period = quiet.examPeriod;
  const exams = period
    ? `Prüfungsphase ${SITTING[period.sitting]} ${dateRange(period.start, period.end, today)}${period.estimated ? " (geschätzt)" : ""}`
    : null;
  switch (empty.kind) {
    case "break": {
      const title = breakName(empty.break) ?? "Vorlesungsfrei";
      return { title, meta: joinParts(dateRange(empty.break.start, empty.break.end, today), exams) };
    }
    case "beforeLectures":
      return { title: `Vorlesungen ab ${shortDate(empty.lectureStart, today)}`, meta: joinParts(exams) };
    case "lectureFree": {
      const from = quiet.lecturesFrom;
      return {
        title: "Vorlesungsfrei",
        meta: joinParts(exams, `Vorlesungen ab ${shortDate(from.date, today)}${from.estimated ? " (geschätzt)" : ""}`),
      };
    }
    case "noSessions":
      return { title: `Keine Lehrveranstaltungen${shared ? " laut Alma" : ""}`, meta: joinParts(exams) };
  }
}

/**
 * The break's own entry in the dates ("Weihnachtspause", 23.12. – 06.01.), which the heading names with its days already: a row
 * under it said the same again (re-review 18.11.). Only with the same days; an entry with other days keeps its row.
 */
export function repeatsHeading(event: StudyEvent, empty: EmptyWeek): boolean {
  if (empty.kind !== "break" || event.category !== "lectureFree") return false;
  return event.start === empty.break.start && lastDay(event) === empty.break.end;
}
