/**
 * Every date, time, number and grade the app shows, in German ("Words"). Screens never format on their own.
 * Berlin wall time through `core/time`; no `Intl`, no `toLocale*`, no `Date` parsing.
 */
import {
  addDays,
  daysBetween,
  formatClock,
  parseIsoDate,
  toBerlin,
  truncateDecimals,
  weekday,
  type IsoDate,
} from "@studium-autopilot/core";
import { count, joinParts } from "./words";

const WEEKDAYS_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const WEEKDAYS_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const MONTHS = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

const pad = (n: number) => String(n).padStart(2, "0");

function parts(date: IsoDate): { year: number; month: number; day: number } {
  const p = parseIsoDate(date);
  if (!p) throw new Error(`not an ISO date: ${date}`);
  return p;
}

export function weekdayShort(date: IsoDate): string {
  return WEEKDAYS_SHORT[weekday(date) - 1] ?? "";
}

export function weekdayLong(date: IsoDate): string {
  return WEEKDAYS_LONG[weekday(date) - 1] ?? "";
}

export function monthName(month: number): string {
  return MONTHS[month - 1] ?? "";
}

/** "Jan", "Mär", "Dez": a month on an axis. */
export function monthShort(month: number): string {
  return monthName(month).slice(0, 3);
}

/** The study year around today: 1 October to 30 September. Inside it dates go without the year. */
function studyYear(today: IsoDate): { start: IsoDate; end: IsoDate } {
  const { year, month } = parts(today);
  const first = month >= 10 ? year : year - 1;
  return { start: `${first}-10-01`, end: `${first + 1}-09-30` };
}

function inStudyYear(date: IsoDate, today: IsoDate): boolean {
  const { start, end } = studyYear(today);
  return date >= start && date <= end;
}

/** "19.10." */
export function dayMonth(date: IsoDate): string {
  const { month, day } = parts(date);
  return `${pad(day)}.${pad(month)}.`;
}

/** "06.02.2028" */
export function fullDate(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${pad(day)}.${pad(month)}.${year}`;
}

/** "Mo 19.10.", outside the current study year "06.02.2028". */
export function shortDate(date: IsoDate, today: IsoDate): string {
  return inStudyYear(date, today) ? `${weekdayShort(date)} ${dayMonth(date)}` : fullDate(date);
}

/** How far before the study year a day that is over still goes without its year. */
const RECENT_DAYS = 183;

/**
 * A day that is over, as a file's: "Di 15.09." also for the half year before today, since a course's first files are put up
 * before the semester begins. In one list "15.09.2026" stood beside "Mi 07.10." for files of the same course (module page
 * declutter, round 3). Further back, and for a day to come outside the study year, as `shortDate`.
 */
export function pastDate(date: IsoDate, today: IsoDate): string {
  const back = daysBetween(date, today);
  return back >= 0 && back <= RECENT_DAYS ? `${weekdayShort(date)} ${dayMonth(date)}` : shortDate(date, today);
}

/** "heute", "morgen", "gestern", "in 5 Tagen", "vor 3 Tagen". */
export function distance(date: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, date);
  if (days === 0) return "heute";
  if (days === 1) return "morgen";
  if (days === -1) return "gestern";
  return days > 0 ? `in ${count(days, "Tag", "Tagen")}` : `vor ${count(-days, "Tag", "Tagen")}`;
}

/** "Mo 19.10. · in 5 Tagen" */
export function dateWithDistance(date: IsoDate, today: IsoDate): string {
  return joinParts(shortDate(date, today), distance(date, today));
}

/** "10:00" */
export function time(minute: number): string {
  return formatClock(Math.max(0, Math.min(1440, minute)) === 1440 ? 1439 : minute);
}

/** "10:00–12:00", or only the start. */
export function timeRange(start: number | undefined, end: number | undefined): string {
  if (start === undefined) return end === undefined ? "" : `bis ${time(end)}`;
  return end === undefined || end === start ? time(start) : `${time(start)}–${time(end)}`;
}

/** "19.–25.10.", "12.10. – 06.02.", with the year when outside the study year. */
export function dateRange(start: IsoDate, end: IsoDate, today: IsoDate): string {
  if (start === end) return shortDate(start, today);
  const a = parts(start);
  const b = parts(end);
  const withYear = !inStudyYear(start, today) || !inStudyYear(end, today);
  if (withYear) return `${fullDate(start)} – ${fullDate(end)}`;
  if (a.month === b.month && a.year === b.year) return `${pad(a.day)}.–${pad(b.day)}.${pad(b.month)}.`;
  return `${dayMonth(start)} – ${dayMonth(end)}`;
}

/** "Montag, 9. November": the large title of Heute. */
export function longDay(date: IsoDate): string {
  const { month, day } = parts(date);
  return `${weekdayLong(date)}, ${day}. ${monthName(month)}`;
}

/** "Montag, 9. November 2026" for the event detail. */
export function longDayWithYear(date: IsoDate): string {
  return `${longDay(date)} ${parts(date).year}`;
}

/** "November 2026" */
export function monthYear(year: number, month: number): string {
  return `${monthName(month)} ${year}`;
}

/** "9." */
export function dayOfMonth(date: IsoDate): string {
  return `${parts(date).day}`;
}

/** "14:32" in Berlin for an instant (ms). Today's instants only show the time; older ones "Mo 09.11., 14:32". */
export function instant(ms: number, today: IsoDate): string {
  const berlin = toBerlin(ms);
  const clock = formatClock(berlin.minute);
  if (berlin.date === today) return clock;
  if (berlin.date === addDays(today, -1)) return `gestern, ${clock}`;
  return `${shortDate(berlin.date, today)}, ${clock}`;
}

/** "Stand 08:12", "Stand gestern, 22:10": how old what a page shows is. */
export function asOf(ms: number, today: IsoDate): string {
  return `Stand ${instant(ms, today)}`;
}

/** Weekdays of a weekly schedule (1 = Monday): three or more in a row as a range ("Mo–Fr"), else listed ("Di, Fr"). */
export function weekdayList(days: readonly number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const day of sorted) {
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1] === day - 1) run.push(day);
    else runs.push([day]);
  }
  const name = (day: number) => WEEKDAYS_SHORT[day - 1] ?? "";
  return runs
    .flatMap((run) => (run.length >= 3 ? [`${name(run[0] ?? 0)}–${name(run[run.length - 1] ?? 0)}`] : run.map(name)))
    .join(", ");
}

/** Opening hours: "10:00–12:00", "08:00–24:00", or "ab 20:15" for a meeting without an end. */
export function hoursRange(start: number, end?: number): string {
  return end === undefined ? `ab ${formatClock(start)}` : `${formatClock(start)}–${formatClock(end)}`;
}

/**
 * One line of weekly hours as a unit that never breaks inside: "Di, Mi 10:00–12:00" read as a dangling "Mo–Fr 08:00–" when
 * "24:00" began the next line.
 */
export function weeklyHours(weekdays: readonly number[], start: number, end?: number): string {
  return `${weekdayList(weekdays)} ${hoursRange(start, end)}`.replace(/ /g, "\u00a0").replace(/–/g, "\u2060–\u2060");
}

/** "3,70 €" */
export function euro(cents: number): string {
  return `${Math.floor(cents / 100)},${pad(cents % 100)} €`;
}

/** Decimal comma, at most `decimals` digits, no trailing zeros unless `fixed`. */
export function decimal(value: number, decimals = 1, fixed = false): string {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  const text = fixed ? rounded.toFixed(decimals) : String(rounded);
  return text.replace(".", ",");
}

/** A module grade "2,3", or an overall grade with two decimals "1,85". */
export function grade(value: number, decimals: 1 | 2 = 1): string {
  return decimal(value, decimals, true);
}

/**
 * A grade average (the Gesamtnote, a group's mean, the mean a Zielnote needs) as the regulations write it: `decimals` places,
 * the rest cut, never rounded, "1,7666…" → "1,76" (BRPO 2021 § 19 Abs. 3 Satz 3: "alle weiteren Stellen werden ohne Rundung
 * gestrichen"; for the Gesamtnote with § 35 Abs. 2; Philip, 12.11.). `grade` alone would round.
 */
export function averageGrade(value: number, decimals: number = 2): string {
  const places = decimals === 1 ? 1 : 2;
  return grade(truncateDecimals(value, places), places);
}

/** A grade the student typed with up to two decimals (Zielnote, a recognised grade), as typed: "2,0", "1,85", "2,4". */
export function freeGrade(value: number): string {
  return grade(value, Math.round(value * 100) % 10 === 0 ? 1 : 2);
}

/** "6 ECTS", "4,5 ECTS" */
export function ects(value: number): string {
  return `${decimal(value)} ECTS`;
}

/** "34 %" */
export function percent(share: number): string {
  return `${Math.round(share * 100)} %`;
}

/** "1,2 MB", "340 KB"; under a kilobyte "1 KB", so a list never mixes "968 Bytes" with "3 KB" (review o3). */
export function fileSize(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${decimal(bytes / 1_000_000)} MB`;
}

/** "S. 5–7, 12" */
export function pageRanges(ranges: readonly (readonly [number, number])[]): string {
  const text = ranges.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(", ");
  return `S. ${text}`;
}

/** The handbook's assessment text with one unit format: "Klausur 60-90 min" → "Klausur 60–90 Min." */
export function assessment(text: string): string {
  return text
    .replace(/(\d+)\s*(?:-|–|bis)\s*(\d+)\s*(?:min|Min)\b\.?/g, "$1–$2 Min.")
    .replace(/(\d+)\s*(?:min|Min)\b\.?/g, "$1 Min.");
}

/** "45 Min.", "1 Std. 30 Min.", "2 Std." */
export function minutes(total: number): string {
  const rounded = Math.round(total);
  if (rounded < 60) return `${rounded} Min.`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours} Std.` : `${hours} Std. ${rest} Min.`;
}

/** Each unit's word for one and for more. */
type UnitWords = readonly [one: string, many: string];
type IntervalWords = Record<"minute" | "hour" | "day" | "month" | "year", UnitWords>;

const SHORT_UNITS: IntervalWords = {
  minute: ["Min.", "Min."],
  hour: ["Std.", "Std."],
  day: ["Tag", "Tage"],
  month: ["Mon.", "Mon."],
  year: ["J.", "J."],
};
/** Heard, not seen: spelt out, and in the dative after "in". */
const SPOKEN_UNITS: IntervalWords = {
  minute: ["Minute", "Minuten"],
  hour: ["Stunde", "Stunden"],
  day: ["Tag", "Tagen"],
  month: ["Monat", "Monaten"],
  year: ["Jahr", "Jahren"],
};

/** The next interval under a rating button: "1 Min.", "10 Min.", "1 Tag", "4 Tage", "3 Mon.", "1,2 J." */
export function interval(ms: number): string {
  return spellInterval(ms, SHORT_UNITS);
}

/** The same after "in" for a rating's VoiceOver label: "in 10 Minuten", "in 1 Tag", "in 4 Tagen", "in 1,2 Jahren". */
export function inInterval(ms: number): string {
  return `in ${spellInterval(ms, SPOKEN_UNITS)}`;
}

function spellInterval(ms: number, words: IntervalWords): string {
  const amount = (value: string, [one, many]: UnitWords) => `${value} ${value === "1" ? one : many}`;
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return amount(String(min), words.minute);
  const hours = Math.round(min / 60);
  if (hours < 24) return amount(String(hours), words.hour);
  const days = Math.round(min / 1440);
  if (days < 31) return amount(String(days), words.day);
  const months = days / 30.4;
  if (months < 12) return amount(decimal(months, months < 10 ? 1 : 0), words.month);
  return amount(decimal(days / 365, 1), words.year);
}

/**
 * A deck's or all decks' cards for today, one phrase on every page that names them (review o1 #17: "3 fällig", "6 für heute"
 * and "6 Karten für heute" stood for one deck): "6 Karten für heute". Their split follows as `cardKinds`.
 */
export function cardsForToday(n: number): string {
  return `${count(n, "Karte", "Karten")} für heute`;
}

/** Today's cards split as Anki splits them: "2 neu · 1 lernen · 3 fällig", zeros left out ("fällig" are the reviews). */
export function cardKinds(due: { new: number; learning: number; review: number }): string {
  return joinParts(
    due.new ? `${due.new} neu` : null,
    due.learning ? `${due.learning} lernen` : null,
    due.review ? `${due.review} fällig` : null,
  );
}

/** "Lade 3 von 12 …" */
export function progressText(done: number, total: number): string {
  return `Lade ${done} von ${total} …`;
}

export { pad as twoDigits };

export { breakJoints, keepParts, keepRoom, keepsWhole, wholeWords } from "./keep";
export { count, joinParts, listed, partAfter, partRuns, plural, sharedRegistration, type Part } from "./words";
