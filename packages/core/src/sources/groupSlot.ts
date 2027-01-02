/**
 * When a group the student is in on ILIAS meets, from what ILIAS says of it. An ILIAS group can't be overruled in the app, so only
 * these are sure: a weekday with a time span in its title, the sessions listed inside it, a weekday with a start alone in its
 * title, and a line of its description with nothing but the slot (`onlySlot`: "Termin: Dienstag 10 - 12, HS 11"). Any other time
 * in the description is free text, and no list of words tells a class from everything else said with a weekday and a time
 * ("Dienstag 10 - 12 muss das Blatt im Briefkasten liegen"): a guess, which only marks the group in the picker. So is a slot the
 * description or the sessions contradict ("ab sofort donnerstags").
 */
import { onlySlot, loneDate, roomOfLine } from "./groupLine";
import { parseGroupSlot, plainText, slotOfDates, weekdaysIn, withoutBrackets } from "./myGroup";
import type { GroupDate, GroupSlot } from "./myGroup";

export interface IliasSlot {
  slot: GroupSlot;
  /** False: a guess. */
  sure: boolean;
}

/** Never the class, in a title either. */
const NO_CLASS =
  /sprechst|sprechzeit|fragest|office hour|consultation hour|einsicht|vorbesprech|kick-?off|ersatztermin|nachhol|(?:nach|probe)klausur/i;
/** What else has a weekday and a time; where one of these stands beside them, not even a guess. */
const OTHER_USE =
  /abgabe|abzugeb|abgeb|einreich|anmeld|registr|deadline|submi|vorlesung|lecture|klausur|\bhand(?:ed)?[ -]?in\b|\b(?:frist|due|exam|office)\b|büro/i;
const UNTIL = /\b(?:bis|by|until|before|vor)(?: zum)?\s*$/i;
const MOVED =
  /verleg|verschob|neuer termin|neue zeit|geändert|entfällt|aufgelöst|moved|rescheduled|new time|cancell?ed|discontinued/i;
/** A time of the day, where no weekday stands with it. */
const CLOCK = /\d\s?Uhr|\d:\d\d|\d\s?[ap]\.?m\b/i;
const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

/** `dates`: the group's sessions in its semester. */
export function slotOfGroup(title: string, description: string, dates: readonly GroupDate[]): IliasSlot | null {
  const head = plainText(title);
  if (NO_CLASS.test(head)) return null;
  const titled = parseGroupSlot(head);
  const titleDays = weekdaysIn(head).map(({ day }) => day);
  const lines = linesOf(description).filter((line) => !NO_CLASS.test(line) && !OTHER_USE.test(line));
  const told = lines.flatMap((line) => slotOfLine(line, titleDays[0]));
  const room = lines.filter(onlySlot).map(roomOfLine).find(Boolean);
  const withRoom = (slot: GroupSlot): GroupSlot => (room && !slot.room ? { ...slot, room } : slot);
  const usual = slotOfDates(dates);
  const moved = [title, ...lines].some((text) => MOVED.test(text) && !loneDate(text));
  const contradicted = (slot: GroupSlot) => moved || told.some((other) => !agree(slot, other.slot));

  if (titled?.slot.endMinute !== undefined) {
    const { slot } = titled;
    const once = loneDate(head.slice(titled.from, titled.time));
    return { slot: withRoom(slot), sure: !once && !contradicted(slot) && (!usual || agree(slot, usual)) };
  }
  if (usual) return { slot: usual, sure: true };
  if (titled && !OTHER_USE.test(head) && !UNTIL.test(head.slice(0, titled.from)))
    return { slot: withRoom(titled.slot), sure: !contradicted(titled.slot) };

  const best = told.find(({ only }) => only) ?? told[0];
  if (!best) return null;
  const clear = !contradicted(best.slot) && titleDays.every((day) => day === best.slot.weekday);
  // Two times in free text say nothing.
  if (!best.only && !clear) return null;
  return { slot: withRoom(best.slot), sure: best.only && clear };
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

/** A description's lines and sentences. An abbreviation's point ends none ("Mi. 8:00", "c.t. Raum 3"). */
function linesOf(description: string): string[] {
  return withoutBrackets(description)
    .split(/[\n\r;•|]+|(?<=[A-Za-zÄÖÜäöüß]{3}|\d)\.\s+(?=[A-ZÄÖÜ])|[!?]+(?=\s|$)/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** The time span a line names, on its own weekday or else on the title's. */
function slotOfLine(line: string, titleDay: number | undefined): { slot: GroupSlot; only: boolean }[] {
  const own = weekdaysIn(line).length > 0;
  if (!own && (titleDay === undefined || !CLOCK.test(line))) return [];
  const read = parseGroupSlot(own ? line : `${DAYS[(titleDay ?? 1) - 1]} ${line}`);
  return read?.slot.endMinute === undefined ? [] : [{ slot: read.slot, only: onlySlot(line) }];
}
