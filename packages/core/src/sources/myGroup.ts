/**
 * Which parallel group is the student's: ILIAS shows the group they joined with a title such as "Gruppe 4: Dienstag 10 - 12,
 * Hörsaal 11"; the central timetable has each group of the module as a series with its sessions. They are matched by module,
 * semester, weekday and time (`slotDistance`), with the room breaking ties, and never by number: ILIAS and Alma count groups
 * differently. When the text doesn't say enough, the result says so and the student picks.
 */
import type { CourseKind } from "../events/types";
import type { ModuleCode } from "../moduleCode";
import { weekday, type IsoDate } from "../time/isoDate";
import { slotDistance } from "./sameSlot";

/** One parallel exercise or tutorial group of the central timetable, with the slot of its first held session (real times). */
export interface GroupOffer {
  seriesId: string;
  moduleCode: ModuleCode;
  kind: CourseKind;
  semester: string;
  /** Alma's group number, as the central data lists it. */
  group?: string;
  /** ISO weekday, 1 = Monday. */
  weekday: number;
  startMinute: number;
  endMinute: number;
  room?: string;
  /** Alma cancelled this group: it stays on offer, at the slot of its first date, so a student who chose it sees why. */
  cancelled?: true;
}

export interface GroupSlot {
  weekday: number;
  startMinute: number;
  endMinute?: number;
  /** Room number as `roomKey` writes it, when the text names one. */
  room?: string;
}

/** A slot and where its text names it: its first weekday (`from`), its time (`time` up to `to`). */
export interface ReadSlot {
  slot: GroupSlot;
  from: number;
  time: number;
  to: number;
}

export type GroupMatch =
  | { kind: "matched"; seriesId: string }
  | { kind: "ambiguous"; candidates: string[] }
  | { kind: "no-match" }
  | { kind: "no-code" }
  | { kind: "no-time" };

const LONG_DAYS: Readonly<Record<string, number>> = {
  montag: 1,
  dienstag: 2,
  mittwoch: 3,
  donnerstag: 4,
  freitag: 5,
  samstag: 6,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};
const SHORT_DAYS: Readonly<Record<string, number>> = {
  mo: 1,
  di: 2,
  mi: 3,
  do: 4,
  fr: 5,
  sa: 6,
  mon: 1,
  tue: 2,
  tues: 2,
  wed: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  fri: 5,
  sat: 6,
};
const DAY_NAME =
  /(?:Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)s?|\b(?:Mo|Di|Mi|Do|Fr|Sa|Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat)\b\.?/gi;
/** What joins a weekday to the next ("Di/Do 10 Uhr", "Di und Donnerstag"). */
const DAY_JOIN = /^\s?(?:[/+&,–-]|und|and|oder|or|bis|to)\s?$/i;
const SPAN =
  /(\d{1,2})(?:\s?([:.])\s?(\d{2}))?\s*(?:Uhr\s*)?([ap]\.?m\.?)?\s*(?:-|–|—|bis|to)\s*(\d{1,2})(?:\s?([:.])\s?(\d{2}))?(?!\d|\.\d)(?:\s*([ap]\.?m\b)\.?)?/gi;
/** "2 pm", "10 a.m."; not the German "am" ("10:15 am Beispielplatz"), which a place or a date follows. */
const HALF = "(?:p\\.?m\\b|a\\.m\\b|am\\b(?!\\s(?!(?:in|at|to|and|or)\\b)[A-Za-zÄÖÜäöüß\\d]))\\.?";
/** A start alone: "10:15", or a bare hour only with its word ("10 Uhr", "2 pm"). */
const START = new RegExp(
  `(?<![\\d.:])(?:(\\d{1,2})\\s?([:.])\\s?(\\d{2})(?![\\d.])|(\\d{1,2})(?=\\s*(?:Uhr|${HALF})))(?:\\s*(${HALF}))?`,
  "gi",
);
const QUARTERS = ["00", "15", "30", "45"];
const ROOM_WORD = /(?:Hörsaal|Hoersaal|Seminarraum|Übungsraum|Raum|Room|HS|SR)(?![A-Za-zÄÖÜäöüß])/i;
const ROOM_NUMBER = /[A-Z]?\s?\d+(?:[.,]\d+)?[A-Z]?/i;
/** A room without its word right after the time ("14 - 16, E02"): only with a letter, or it could be any number. */
const BARE_ROOM =
  /^[\s,;:–—-]*(?:Uhr\b[\s,;:–—-]*)?(?:[cs]\.?\s?t\b\.?[\s,;:–—-]*)?([A-Z]\s?\d+(?:[.,]\d+)?[A-Z]?)(?![A-Za-z\d])/;
/** What may stand between the weekday and a start without making it unclear: a date ("ab 20.10.") and a room ("HS 21"). */
export const DATE = /\d{1,2}\.\s?\d{1,2}\.(?:\s?\d{2,4})?/g;
export const ROOM = new RegExp(`${ROOM_WORD.source}[\\s:]*${ROOM_NUMBER.source}`, "gi");
/** A second hour right behind a start ("10 Uhr oder 12", "8 Uhr - 13"), not a date ("10 Uhr bis 16.12."), which no "Uhr" follows. */
const SECOND_HOUR =
  /^\s*(?:Uhr\b)?\s*(?:[cs]\.?\s?t\b\.?)?\s*(?:[-–—/&+]|bis\b|to\b|oder\b|or\b|und\b|and\b)\s*(?!\d{1,2}\.\s?(?:0?[1-9]|1[0-2])(?!\d|\s*Uhr))\d/i;
const NAME_WORD = "(Übungsgruppe|Tutoriengruppe|Tutorengruppe|Gruppe|Tutorium|Übung|Group|Tutorial)";
const NAME = new RegExp(`^\\s*${NAME_WORD}\\s*(?:Nr\\.?\\s*)?(\\d{1,3}[a-zA-Z]?)(?![\\dA-Za-z])`, "i");
/** "04 - Tutorium: Donnerstag …": the number first. */
const NUMBER_FIRST = new RegExp(`^\\s*0*(\\d{1,3})\\s*[-–—.:]\\s*${NAME_WORD}(?![A-Za-zÄÖÜäöüß])`, "i");

/**
 * Weekday, time and room from an ILIAS group's text without its brackets (`plainText`). It must have exactly one weekday and one
 * plausible span (07:00–22:00, 30 min to 4 h), or without any span one start ("Dienstag 10 Uhr"), with no other hour it could
 * mean ("8 oder 10 Uhr", or "8 - 13 Uhr", too long for a span); a dotted time only counts on the quarter hour, so
 * "14.10 - 16.12" stays a date range.
 * English titles too ("Thursday 2 pm - 4 pm"): the courses held in English name their groups so.
 */
export function parseGroupSlot(plain: string): ReadSlot | null {
  const named = weekdaysIn(plain);
  const [first] = named;
  if (!first || named.some(({ day }) => day !== first.day)) return null;
  const { day: weekday, from: firstDay, to: firstDayEnd } = first;

  const spans = new Map<string, { start: number; end: number; time: number; to: number }>();
  for (const match of plain.slice(firstDayEnd).matchAll(SPAN)) {
    const span = spanOf(match);
    const time = firstDayEnd + (match.index ?? 0);
    if (span) spans.set(`${span.start}-${span.end}`, { ...span, time, to: time + match[0].length });
  }
  if (!spans.size) {
    const start = startOnly(weekday, plain.slice(firstDayEnd));
    return start && { slot: start.slot, from: firstDay, time: firstDayEnd + start.from, to: firstDayEnd + start.to };
  }
  const [span] = [...spans.values()];
  if (spans.size !== 1 || !span) return null;
  const room = roomIn(plain.slice(span.to));
  const slot = { weekday, startMinute: span.start, endMinute: span.end, ...(room ? { room } : {}) };
  return { slot, from: firstDay, time: span.time, to: span.to };
}

/**
 * The weekdays a text names, in its order. A short name counts only before a time ("Mi. 8:00") or joined to a day that counts, so
 * "Do" in other words doesn't.
 */
export function weekdaysIn(plain: string): { day: number; from: number; to: number }[] {
  const found: { day: number; from: number; to: number }[] = [];
  let next: number | undefined;
  for (const match of [...plain.matchAll(DAY_NAME)].reverse()) {
    const name = match[0].toLowerCase().replace(/\.$/, "");
    const from = match.index;
    const to = from + match[0].length;
    const long = LONG_DAYS[name.replace(/s$/, "")];
    const timed =
      /^\s?,?\s?\d/.test(plain.slice(to, to + 4)) || (next !== undefined && DAY_JOIN.test(plain.slice(to, next)));
    const day = long ?? (timed ? SHORT_DAYS[name] : undefined);
    if (day === undefined) continue;
    found.push({ day, from, to });
    next = from;
  }
  return found.reverse();
}

/** Far more than a group's description ever says: the patterns here take longer than the text grows. */
const MOST_TEXT = 4000;

/** A text without its brackets: they hold tutors' names, and "Montag" can be a surname. */
export function withoutBrackets(text: string): string {
  return text.slice(0, MOST_TEXT).replace(/\([^()]*\)|\[[^\]]*\]/g, " ");
}

/** A text in one line, without its brackets. */
export function plainText(text: string): string {
  return withoutBrackets(text).replace(/\s+/g, " ").trim();
}

function startOnly(weekday: number, whole: string): { slot: GroupSlot; from: number; to: number } | null {
  // A room's number is no hour ("Raum 10.15"); blanked, so the places stay.
  const text = whole.replace(ROOM, (room) => "_".repeat(room.length));
  const starts = new Map<number, { from: number; to: number }>();
  for (const match of text.matchAll(START)) {
    const [, h, separator, m = "00", bare, half] = match;
    const from = match.index ?? 0;
    if (separator === "." && !QUARTERS.includes(m)) continue;
    const start = minuteOf(h ?? bare ?? "", m, half);
    if (start !== null && start >= FIRST_START && start < LAST_END && !starts.has(start))
      starts.set(start, { from, to: from + match[0].length });
  }
  const [only] = [...starts];
  if (starts.size !== 1 || !only) return null;
  const [startMinute, { from, to }] = only;
  if (/\d/.test(text.slice(0, from).replace(DATE, " ")) || SECOND_HOUR.test(text.slice(to))) return null;
  const room = roomIn(whole.slice(to));
  return { slot: { weekday, startMinute, ...(room ? { room } : {}) }, from, to };
}

/** A dated session of a group ("2026-10-20, 10:15 - 11:45"), as ILIAS lists it inside the group. */
export interface GroupDate {
  date: IsoDate;
  startMinute: number;
  endMinute: number;
}

/**
 * The weekly slot of a group whose title is only its number ("Gruppe 3"), from the dated sessions inside it: the weekday and
 * time more than half of them share, three at least, so a moved session or two question hours before the exam decide nothing.
 */
export function slotOfDates(dates: readonly GroupDate[]): GroupSlot | null {
  const counts = new Map<string, { slot: GroupSlot; count: number }>();
  for (const { date, startMinute, endMinute } of dates) {
    const slot = { weekday: weekday(date), startMinute, endMinute };
    const key = `${slot.weekday}|${startMinute}|${endMinute}`;
    counts.set(key, { slot, count: (counts.get(key)?.count ?? 0) + 1 });
  }
  const usual = [...counts.values()].find(({ count }) => count >= 3 && count * 2 > dates.length);
  return usual?.slot ?? null;
}

/** "Gruppe 4", "Tutorium 1" (also from "01 - Tutorium: …"): the group's own name from the start of its ILIAS title, or null. */
export function groupLabel(title: string): string | null {
  const named = NAME.exec(title);
  const numbered = named ? null : NUMBER_FIRST.exec(title);
  const word = (named?.[1] ?? numbered?.[2])?.toLowerCase();
  const number = named?.[2] ?? numbered?.[1];
  return word && number ? `${word.charAt(0).toUpperCase()}${word.slice(1)} ${number}` : null;
}

/**
 * Comparable room number: the number after a room word, else the first number; upper case, no leading zeros, a letter joined to
 * its digits. "Seminarraum E 02 (Bau)" and "Raum E02" → "E2"; "Hörsaal 0.02" → "0.2".
 */
export function roomKey(room: string): string {
  const head = room.split("(")[0] ?? "";
  const word = ROOM_WORD.exec(head);
  const afterWord = word ? ROOM_NUMBER.exec(head.slice(word.index + word[0].length).trimStart()) : null;
  const number = afterWord && afterWord.index === 0 ? afterWord : ROOM_NUMBER.exec(head);
  return number ? normaliseNumber(number[0]) : "";
}

/**
 * Room and time decide among every group, those Alma cancelled too, so a student whose ILIAS group Alma cancelled is found in it
 * even beside a running group at its time. Only where they leave several does a running group win over cancelled ones; where
 * only cancelled ones fit, they are the candidates.
 */
export function matchMyGroup(
  slot: GroupSlot | null,
  moduleCode: ModuleCode | null,
  semester: string,
  offers: readonly GroupOffer[],
): GroupMatch {
  const match = matchAmong(slot, moduleCode, semester, offers);
  if (match.kind !== "ambiguous") return match;
  const running = offers.filter((offer) => !offer.cancelled && match.candidates.includes(offer.seriesId));
  return running.length ? matchAmong(slot, moduleCode, semester, running) : match;
}

/**
 * The offers hold real times; a text on the full hour ("10 - 12") may mean them c.t., so it also matches a quarter past to a
 * quarter to.
 */
function matchAmong(
  slot: GroupSlot | null,
  moduleCode: ModuleCode | null,
  semester: string,
  offers: readonly GroupOffer[],
): GroupMatch {
  if (!moduleCode) return { kind: "no-code" };
  if (!slot) return { kind: "no-time" };
  const nominal = { ...slot, ct: slot.startMinute % 60 === 0 };
  let candidates = offers
    .filter((o) => o.moduleCode === moduleCode && o.semester === semester && o.weekday === slot.weekday)
    .map((group) => ({ group, distance: slotDistance(nominal, group) }))
    .filter((c): c is { group: GroupOffer; distance: number } => c.distance !== null);
  if (!candidates.length) return { kind: "no-match" };
  if (candidates.length > 1 && slot.room) {
    const inRoom = candidates.filter((c) => c.group.room !== undefined && roomKey(c.group.room) === slot.room);
    if (inRoom.length) candidates = inRoom;
  }
  if (candidates.length > 1) {
    const best = Math.min(...candidates.map((c) => c.distance));
    const closest = candidates.filter((c) => c.distance === best);
    if (closest.length === 1) candidates = closest;
  }
  const [only] = candidates;
  if (candidates.length === 1 && only) return { kind: "matched", seriesId: only.group.seriesId };
  return { kind: "ambiguous", candidates: candidates.map((c) => c.group.seriesId).sort() };
}

function spanOf(match: RegExpMatchArray): { start: number; end: number } | null {
  const [, h1 = "", sep1, m1 = "00", half1, h2 = "", sep2, m2 = "00", half2] = match;
  if ((sep1 === "." && !QUARTERS.includes(m1)) || (sep2 === "." && !QUARTERS.includes(m2))) return null;
  // Behind the end only "pm" says something: "am" leaves the hour, and is a German word too ("14 - 16 am Beispielplatz").
  const late = half2 && /^p/i.test(half2) ? half2 : undefined;
  const end = minuteOf(h2, m2, late);
  // "2 - 4 pm" starts in the afternoon too, "11 - 1 pm" before noon.
  const alike = minuteOf(h1, m1, half1 ?? late);
  const start = !half1 && alike !== null && end !== null && alike >= end ? minuteOf(h1, m1, "am") : alike;
  if (start === null || end === null || start < FIRST_START || end > LAST_END) return null;
  return end - start >= 30 && end - start <= 240 ? { start, end } : null;
}

const FIRST_START = 7 * 60;
const LAST_END = 22 * 60;

/** A minute of the day; `half` is "am" or "pm" in any spelling, for an hour up to 12. */
function minuteOf(hour: string, minute: string, half: string | undefined): number | null {
  const h = Number(hour);
  if (Number(minute) > 59 || (half && h > 12)) return null;
  const shift = !half ? 0 : /^p/i.test(half) ? (h === 12 ? 0 : 12) : h === 12 ? -12 : 0;
  return (h + shift) * 60 + Number(minute);
}

/** The room a text names after its time: behind a room word, else a number with a letter right there. */
function roomIn(text: string): string {
  const words = [...text.matchAll(new RegExp(ROOM_WORD.source, "gi"))];
  if (!words.length) return normaliseNumber(BARE_ROOM.exec(text)?.[1] ?? "");
  for (const word of words) {
    // "Raum: SR 105": the number follows the last of them.
    const number = ROOM_NUMBER.exec(text.slice(word.index + word[0].length, word.index + 40).replace(/^[\s:]+/, ""));
    if (number?.index === 0) return normaliseNumber(number[0]);
  }
  return "";
}

function normaliseNumber(value: string): string {
  return value
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/,/g, ".")
    .replace(/\d+/g, (digits) => String(Number(digits)));
}
