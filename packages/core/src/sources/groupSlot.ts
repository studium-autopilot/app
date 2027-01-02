/**
 * When a group the student is in on ILIAS meets, from what ILIAS says of it. These are sure: a weekday with a time span in its
 * title, the sessions listed inside it, a weekday with a start alone in its title, and a description that opens with the slot, in
 * a line with nothing else (`onlySlot`: "Termin: Dienstag 10 - 12, HS 11"). Any other time in the description is free text, and no
 * list of words tells a class from everything else said with a weekday and a time ("Dienstag 10 - 12 muss das Blatt im Briefkasten
 * liegen"): a guess, which only marks the group in the picker. So is a slot that the description or the sessions contradict ("ab
 * sofort donnerstags"). What is sure can still be wrong, so the student can correct it (`CourseGroups.ilias`).
 */
import { loneDate, onlySlot, roomOfLine } from "./groupLine";
import { parseGroupSlot, plainText, slotOfDates, weekdaysIn, withoutBrackets } from "./myGroup";
import type { GroupDate, GroupSlot } from "./myGroup";

export interface IliasSlot {
  slot: GroupSlot;
  /** False: a guess. */
  sure: boolean;
}

/** Never the class, in a title either. */
const NO_CLASS =
  /sprechst|sprechzeit|fragest|office hour|consultation hour|einsicht(?!en)|vorbesprech|kick-?off|ersatztermin|nachhol|(?:nach|probe)klausur|warteliste|waiting list|lerngruppe|^(?:klausur|exam)\b/i;
/** They wait for a place in it: in the title also in brackets, which say nothing else about the class. */
const WAITING = /warteliste|waiting list/i;
/** What else has a weekday and a time; where one of these stands beside them, not even a guess. */
const OTHER_USE =
  /abgabe|abzugeb|abgeb|einreich|anmeld|registr|deadline|submi|(?<!zur )vorlesung|lecture|klausur|\bhand(?:ed)?[ -]?in\b|\b(?:frist|due|exam|office)\b|büro/i;
const UNTIL = /\b(?:bis|by|until|before|vor)(?: zum)?\s*$/i;
const MOVED =
  /verleg|verschob|neue[rs]? (?:termin|zeit|uhrzeit)|geändert|entfällt|fällt aus|ab sofort|\bjetzt\b|künftig|nicht mehr|moved|rescheduled|new time|cancell?ed|from now|now on|no longer/i;
const GONE = /aufgelöst|zustande|zusammengelegt|discontinued/i;
/** A time of the day, where no weekday stands with it. */
const CLOCK = /\d\s?Uhr|\d:\d\d|\d\s?[ap]\.?m\b/i;
const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

/** `dates`: the group's sessions in its semester. */
export function slotOfGroup(title: string, description: string, dates: readonly GroupDate[]): IliasSlot | null {
  const head = plainText(title);
  if (NO_CLASS.test(head) || WAITING.test(title)) return null;
  const titled = parseGroupSlot(head);
  const titleDays = weekdaysIn(head).map(({ day }) => day);
  const lines = linesOf(description);
  const more = lines.findIndex((line) => !onlySlot(line));
  const opening = more < 0 ? lines : lines.slice(0, more);
  const room = opening.map(roomOfLine).find(Boolean);
  const answer = (slot: GroupSlot, sure: boolean): IliasSlot => ({
    slot: room && !slot.room ? { ...slot, room } : slot,
    sure,
  });
  const told = lines
    .filter((line) => !NO_CLASS.test(line) && !OTHER_USE.test(line))
    .flatMap((line) => slotOfLine(line, titleDays[0]) ?? []);
  const moved = [title, ...lines].some(saysMoved);
  const doubtful = (slot: GroupSlot) => moved || told.some((other) => !agree(slot, other));
  const usual = slotOfDates(dates);
  const fits = (slot: GroupSlot) => !usual || agree(slot, usual);

  if (titled?.slot.endMinute !== undefined) {
    const once = loneDate(head.slice(titled.from, titled.time));
    return answer(titled.slot, !once && !doubtful(titled.slot) && fits(titled.slot));
  }
  const start = titled && !OTHER_USE.test(head) && !UNTIL.test(head.slice(0, titled.from)) ? titled.slot : undefined;
  // The weekday and the time may stand on lines of their own.
  const opened = slotOfLine(opening.join(", "), titleDays[0]);
  const named = start ?? (opened && !doubtful(opened) ? opened : undefined);
  if (usual && (!named || fits(named))) return { slot: usual, sure: true };
  if (start) return answer(start, !usual && !doubtful(start));

  const slot = opened ?? told[0];
  // Two times in a description say nothing.
  if (!slot || doubtful(slot) || titleDays.some((day) => day !== slot.weekday)) return null;
  return answer(slot, slot === opened && !usual);
}

/** The group meets at another time than before, or not at all; a single date moves only one of its sessions. */
function saysMoved(line: string): boolean {
  if (GONE.test(line)) return true;
  const ofClass = !OTHER_USE.test(line) || weekdaysIn(line).length > 0 || CLOCK.test(line);
  return MOVED.test(line) && !loneDate(line) && ofClass;
}

/** One time in two writings: "10 - 12" and "10:15 - 11:45", or a start alone. */
function agree(a: GroupSlot, b: GroupSlot): boolean {
  const near = (one: number, other: number) => Math.abs(one - other) <= 15;
  return (
    a.weekday === b.weekday &&
    near(a.startMinute, b.startMinute) &&
    (a.endMinute === undefined || b.endMinute === undefined || near(a.endMinute, b.endMinute))
  );
}

/** A description's lines and sentences. An abbreviation's point or a date's ends none ("Mi. 8:00", "20. Oktober"). */
function linesOf(description: string): string[] {
  return withoutBrackets(description)
    .split(
      /[\n\r;•|]+|(?<=[A-Za-zÄÖÜäöüß]{3}|\d)\.\s+(?=[A-ZÄÖÜ])(?!(?:Jan|Feb|März|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez))|[!?]+(?=\s|$)/,
    )
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** The time span a line names, on its own weekday or else on the title's. */
function slotOfLine(line: string, titleDay: number | undefined): GroupSlot | undefined {
  const own = weekdaysIn(line).length > 0;
  if (!own && (titleDay === undefined || !CLOCK.test(line))) return undefined;
  const slot = parseGroupSlot(own ? line : `${DAYS[(titleDay ?? 1) - 1]} ${line}`)?.slot;
  return slot?.endMinute === undefined ? undefined : slot;
}
