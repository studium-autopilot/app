/**
 * Which parallel group is the student's: ILIAS shows the group they joined with a title such as "Gruppe 4: Dienstag 10 - 12,
 * Hörsaal 11"; the central timetable has each group of the module as a series with its sessions. They are matched by module,
 * semester, weekday and time (`slotDistance`), with the room breaking ties, and never by number: ILIAS and Alma count groups
 * differently. When the text doesn't say enough, the result says so and the student picks.
 */
import type { CourseKind } from "../events/types";
import type { ModuleCode } from "../moduleCode";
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
};
const SHORT_DAYS: Readonly<Record<string, number>> = { mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6 };
const LONG_DAY = /(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag)s?/gi;
/** Short names only right before a time ("Mi. 8:00"), so "Do" in other words doesn't count. */
const SHORT_DAY = /\b(Mo|Di|Mi|Do|Fr|Sa)\b\.?(?=\s*,?\s*\d)/gi;
const SPAN =
  /(\d{1,2})(?:\s?([:.])\s?(\d{2}))?\s*(?:Uhr\s*)?(?:-|–|—|bis)\s*(\d{1,2})(?:\s?([:.])\s?(\d{2}))?(?!\d|\.\d)/g;
const QUARTERS = ["00", "15", "30", "45"];
const ROOM_WORD = /(?:Hörsaal|Hoersaal|Seminarraum|Übungsraum|Raum|HS|SR)(?![A-Za-zÄÖÜäöüß])/i;
const ROOM_NUMBER = /[A-Z]?\s?\d+(?:[.,]\d+)?[A-Z]?/i;
const NAME =
  /^\s*(Übungsgruppe|Tutoriengruppe|Tutorengruppe|Gruppe|Tutorium|Übung|Group|Tutorial)\s*(?:Nr\.?\s*)?(\d{1,3}[a-zA-Z]?)(?![\dA-Za-z])/i;

/**
 * Weekday, time and room from an ILIAS group's title and description. Brackets are dropped first (they hold tutors' names, and
 * "Montag" can be a surname). Exactly one weekday and one plausible span (07:00–22:00, 30 min to 4 h) must remain; a dotted
 * time only counts on the quarter hour, so "14.10 - 16.12" stays a date range.
 */
export function parseGroupSlot(text: string): GroupSlot | null {
  const plain = text.replace(/\([^()]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ");
  const days = new Set<number>();
  let firstDayEnd = -1;
  for (const [pattern, names] of [
    [LONG_DAY, LONG_DAYS],
    [SHORT_DAY, SHORT_DAYS],
  ] as const) {
    for (const match of plain.matchAll(pattern)) {
      const day = names[(match[1] ?? "").toLowerCase()];
      if (day === undefined) continue;
      days.add(day);
      const end = (match.index ?? 0) + match[0].length;
      if (firstDayEnd < 0 || end < firstDayEnd) firstDayEnd = end;
    }
  }
  if (days.size !== 1 || firstDayEnd < 0) return null;

  const spans = new Map<string, { start: number; end: number; after: number }>();
  for (const match of plain.slice(firstDayEnd).matchAll(SPAN)) {
    const span = spanOf(match);
    if (span)
      spans.set(`${span.start}-${span.end}`, { ...span, after: firstDayEnd + (match.index ?? 0) + match[0].length });
  }
  if (spans.size !== 1) return null;
  const [span] = [...spans.values()];
  if (!span) return null;
  const room = roomAfterWord(plain.slice(span.after));
  return { weekday: [...days][0] ?? 0, startMinute: span.start, endMinute: span.end, ...(room ? { room } : {}) };
}

/** "Gruppe 4", "Tutorium 1": the group's own name from the start of its ILIAS title, or null. */
export function groupLabel(title: string): string | null {
  const match = NAME.exec(title);
  if (!match?.[1] || !match[2]) return null;
  const word = match[1].toLowerCase();
  return `${word.charAt(0).toUpperCase()}${word.slice(1)} ${match[2]}`;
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
  const [, h1, sep1, m1 = "00", h2, sep2, m2 = "00"] = match;
  if ((sep1 === "." && !QUARTERS.includes(m1)) || (sep2 === "." && !QUARTERS.includes(m2))) return null;
  const start = Number(h1) * 60 + Number(m1);
  const end = Number(h2) * 60 + Number(m2);
  if (Number(m1) > 59 || Number(m2) > 59 || start < 7 * 60 || end > 22 * 60) return null;
  return end - start >= 30 && end - start <= 240 ? { start, end } : null;
}

function roomAfterWord(text: string): string {
  const word = ROOM_WORD.exec(text);
  if (!word) return "";
  const number = ROOM_NUMBER.exec(text.slice(word.index + word[0].length).trimStart());
  return number && number.index === 0 ? normaliseNumber(number[0]) : "";
}

function normaliseNumber(value: string): string {
  return value
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/,/g, ".")
    .replace(/\d+/g, (digits) => String(Number(digits)));
}
