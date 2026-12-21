/**
 * Estimates for semesters the university hasn't published yet. Lectures start on the first Monday from 10 October / 10 April
 * (moved to Tuesday when that Monday is Easter Monday) and end on the Saturday of week 17 (winter) or 15 (summer); breaks and
 * days off follow the pattern of the published years 2026–2029. The rule is wrong for several older semesters (WS 2022/23
 * started on 17 October), which is why published semesters always come from the data, and every estimate is flagged.
 */
import { addDays, isoFromParts, weekday, type IsoDate } from "../../time/isoDate";
import type { DayOff, DayOffKind, LectureBreak, SemesterDates } from "./calendar";
import { parseSemesterName, semesterBounds, type SemesterName } from "./semesterName";

/** Easter Sunday (Gregorian), by the anonymous Gregorian algorithm. */
export function easterSunday(year: number): IsoDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoFromParts(year, month, day);
}

/** Lecture-free public holidays in Baden-Württemberg that can fall into a lecture period. */
export function holidays(year: number): readonly { kind: DayOffKind; date: IsoDate }[] {
  const easter = easterSunday(year);
  return [
    { kind: "goodFriday", date: addDays(easter, -2) },
    { kind: "easterMonday", date: addDays(easter, 1) },
    { kind: "labourDay", date: isoFromParts(year, 5, 1) },
    { kind: "ascension", date: addDays(easter, 39) },
    { kind: "corpusChristi", date: addDays(easter, 60) },
    { kind: "allSaints", date: isoFromParts(year, 11, 1) },
  ];
}

function firstMondayFrom(date: IsoDate): IsoDate {
  return addDays(date, (8 - weekday(date)) % 7);
}

export function estimateSemester(name: SemesterName): SemesterDates {
  const id = parseSemesterName(name);
  if (!id) throw new Error(`Not a semester name: ${name}`);
  const { start, end } = semesterBounds(name);
  const winter = id.term === "winter";
  const monday = firstMondayFrom(isoFromParts(id.year, winter ? 10 : 4, 10));
  const lectureEnd = addDays(monday, winter ? 7 * 16 + 5 : 7 * 14 + 5);
  const easterMonday = addDays(easterSunday(id.year), 1);
  const lectureStart = !winter && monday === easterMonday ? addDays(monday, 1) : monday;
  const breaks: LectureBreak[] = winter
    ? [
        {
          kind: "christmas",
          start: isoFromParts(id.year, 12, 23),
          end: isoFromParts(id.year + 1, 1, 6),
          estimated: true,
        },
      ]
    : [
        {
          kind: "whitsun",
          start: addDays(easterSunday(id.year), 50),
          end: addDays(easterSunday(id.year), 55),
          estimated: true,
        },
      ];
  const inBreak = (date: IsoDate) => breaks.some((b) => b.start <= date && date <= b.end);
  const daysOff: DayOff[] = [...holidays(id.year), ...holidays(id.year + 1)]
    .filter((h) => lectureStart <= h.date && h.date <= lectureEnd && !inBreak(h.date))
    .map((h) => ({ ...h, estimated: true }));
  return { name, start, end, lectureStart, lectureEnd, breaks, daysOff, estimated: true };
}
