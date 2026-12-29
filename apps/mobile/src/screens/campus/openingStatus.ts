import {
  addDays,
  formatClock,
  groupSlots,
  publicHolidays,
  weekday,
  type BerlinTime,
  type Contact,
  type IsoDate,
  type Place,
  type WeeklySlot,
} from "@studium-autopilot/core";
import { weekdayShort } from "../../ui/text";

/** Where an office or a building stands: open, opening later today, or on another day. */
export interface OpeningStatus {
  state: "now" | "today" | "later";
  /** "jetzt bis 12:00", "heute ab 14:30", "morgen ab 10:00", "Do ab 08:40". */
  text: string;
  /** The hours are on the phone: the row draws a receiver, `spoken` says it. */
  phone: boolean;
  spoken: string;
}

/** Slots reached the same way: in person, or on the phone. */
interface Way {
  slots: readonly WeeklySlot[];
  phone: boolean;
}

/** How far ahead the next opening is looked for: every weekday once. A day further off would read as this week's. */
const DAYS_AHEAD = 6;

/** Weekly hours don't hold on a public holiday, nor on 24 and 31 December, when the university is closed. */
export function closedDay(date: IsoDate): boolean {
  return /-12-(24|31)$/.test(date) || publicHolidays(Number(date.slice(0, 4))).has(date);
}

const says = (state: OpeningStatus["state"], day: string, rest: string, phone: boolean): OpeningStatus => ({
  state,
  text: `${day} ${rest}`,
  phone,
  spoken: `${day}${phone ? " telefonisch" : ""} ${rest}`,
});

/** The hours that hold on `date`, the earliest first and a visit before a call at the same time. */
function onDay(ways: readonly Way[], date: IsoDate) {
  if (closedDay(date)) return [];
  const day = weekday(date);
  return ways
    .flatMap((way) =>
      groupSlots(way.slots)
        .filter((group) => group.weekdays.includes(day))
        .map((group) => ({ start: group.start, end: group.end, phone: way.phone })),
    )
    .sort((a, b) => a.start - b.start || Number(a.phone) - Number(b.phone));
}

/** Open now (a visit before a call), else the next opening within a week; null where the page names no hours. */
function statusOf(ways: readonly Way[], now: BerlinTime): OpeningStatus | null {
  const today = onDay(ways, now.date);
  const open = today
    .filter((slot) => slot.end !== undefined && slot.start <= now.minute && now.minute < slot.end)
    .sort((a, b) => Number(a.phone) - Number(b.phone))[0];
  if (open?.end !== undefined) return says("now", "jetzt", `bis ${formatClock(open.end)}`, open.phone);
  const later = today.find((slot) => slot.start > now.minute);
  if (later) return says("today", "heute", `ab ${formatClock(later.start)}`, later.phone);
  for (let ahead = 1; ahead <= DAYS_AHEAD; ahead++) {
    const date = addDays(now.date, ahead);
    const next = onDay(ways, date)[0];
    if (next)
      return says("later", ahead === 1 ? "morgen" : weekdayShort(date), `ab ${formatClock(next.start)}`, next.phone);
  }
  return null;
}

export function contactStatus(contact: Contact, now: BerlinTime): OpeningStatus | null {
  return statusOf(
    contact.hours
      .filter((hours) => hours.kind !== "mail")
      .map((hours) => ({ slots: hours.slots, phone: hours.kind === "phone" })),
    now,
  );
}

export function placeStatus(place: Place, now: BerlinTime): OpeningStatus | null {
  return statusOf([{ slots: place.hours ?? [], phone: false }], now);
}

export interface OwnerGroup<T> {
  key: "own" | "university";
  label: string;
  entries: readonly T[];
}

/**
 * The student's own subject before the whole university: seven offices in one run had nothing to find one by. "Deine Fächer"
 * where the degree has several (Lehramt); a group without entries is left out.
 */
export function byOwner<T extends { department?: string }>(entries: readonly T[]): OwnerGroup<T>[] {
  const own = entries.filter((entry) => entry.department !== undefined);
  const several = new Set(own.map((entry) => entry.department)).size > 1;
  const groups: OwnerGroup<T>[] = [
    { key: "own", label: several ? "Deine Fächer" : "Dein Fach", entries: own },
    { key: "university", label: "Universität", entries: entries.filter((entry) => entry.department === undefined) },
  ];
  return groups.filter((group) => group.entries.length > 0);
}
