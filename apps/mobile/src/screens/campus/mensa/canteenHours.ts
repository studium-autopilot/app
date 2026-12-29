import {
  addDays,
  daysBetween,
  groupSlots,
  weekday,
  type BerlinTime,
  type IsoDate,
  type WeeklySlot,
} from "@studium-autopilot/core";
import type { Canteen, CanteenOpening, MealDay } from "@studium-autopilot/uni";
import { hoursRange, joinParts, shortDate, time, weekdayList, weeklyHours } from "../../../ui/text";

/** What the overview says now; undefined before it was read once, then the hours the app brings stand alone. */
type Opening = Pick<CanteenOpening, "closures" | "closed"> | undefined;

/** One unit that never breaks inside: "Heute 11:30–14:00". */
const kept = (text: string) => text.replace(/ /g, "\u00a0").replace(/–/g, "\u2060–\u2060");

/** "Essen 11:00–14:30", "Essen bis 16:00": a cafeteria's warm meals, or "" where it serves food all the time it is open. */
function mealsText(meals: Canteen["meals"]): string {
  if (!meals) return "";
  return meals.start === undefined ? `Essen bis ${time(meals.end)}` : `Essen ${hoursRange(meals.start, meals.end)}`;
}

/**
 * A cafeteria's warm meals on a day with `slot`'s hours: never past closing. The Wilhelmstraße's "bis 16:00" is its weekdays'; on
 * Saturday, open 10:00–15:00, the warm dish is there while it is open ("Geöffnet bis 15:00 · Essen bis 16:00" read as food after
 * closing). Meals up to closing that start with the opening are food all the time it is open; meals that would start at or after
 * closing are none that day ("Essen 16:00–15:00").
 */
function mealsOn(canteen: Canteen, slot: WeeklySlot | undefined): Canteen["meals"] {
  const meals = canteen.meals;
  if (!meals || slot?.end === undefined || meals.end < slot.end) return meals;
  if (meals.start === undefined || meals.start <= slot.start || meals.start >= slot.end) return undefined;
  return { start: meals.start, end: slot.end };
}

/**
 * The warm meals on the card, true for each day: as one where every open day has the same, else by days ("Mo–Fr Essen bis
 * 16:00": "Sa 10:00–15:00 · Essen bis 16:00" read as food after Saturday's closing).
 */
function weeklyMeals(canteen: Canteen): string {
  const days = new Map<string, number[]>();
  for (const slot of canteen.hours) {
    const text = mealsText(mealsOn(canteen, slot));
    if (text) days.set(text, [...(days.get(text) ?? []), slot.weekday]);
  }
  const open = new Set(canteen.hours.map((slot) => slot.weekday)).size;
  const [only] = days;
  if (days.size === 1 && only && new Set(only[1]).size === open) return kept(only[0]);
  return joinParts(...[...days].map(([text, weekdays]) => kept(`${weekdayList(weekdays)} ${text}`)));
}

export interface OpeningToday {
  text: string;
  /** Open right now, still to open today, or neither (closed today, over, or closed for now). */
  state: "now" | "today" | null;
  /** No hours today, or closed for the rest of it: the line says so, so the page doesn't add "Heute kein Speiseplan.". */
  closedToday: boolean;
}

/** The closure `date` lies in, both ends included. */
function closureOn(opening: Opening, date: IsoDate) {
  return opening?.closures.find((closure) => closure.start <= date && date <= closure.end);
}

/** The canteen serves on `date`: a weekday of its hours and no closure. One without hours (closed for now) serves on none. */
function slotOn(canteen: Canteen, opening: Opening, date: IsoDate): WeeklySlot | undefined {
  if (closureOn(opening, date)) return undefined;
  return canteen.hours.find((slot) => slot.weekday === weekday(date));
}

/** As far ahead as the next open day is looked for: longer than the summer closure. */
const LOOK_AHEAD = 100;

/**
 * "Geschlossen, wieder Mo 11:30–14:00", and over a closure "Geschlossen bis 06.01., wieder Do 07.01. um 11:30": the next day after
 * `today` it opens. Within a week the weekday is enough.
 */
function closedUntil(canteen: Canteen, opening: Opening, today: IsoDate): string {
  const closure = closureOn(opening, today);
  const closed = closure ? `Geschlossen bis ${shortDate(closure.end, today)}` : "Geschlossen";
  for (let ahead = 1; ahead <= LOOK_AHEAD; ahead++) {
    const date = addDays(today, ahead);
    const next = slotOn(canteen, opening, date);
    if (!next) continue;
    const when =
      ahead < 7 && !closure
        ? weeklyHours([weekday(date)], next.start, next.end)
        : kept(`${shortDate(date, today)} um ${time(next.start)}`);
    return `${kept(closed)}, wieder ${when}`;
  }
  return kept(closed);
}

/**
 * The line under the canteen's name, by the hour (the day under it already says "Heute"): before it opens "Öffnet um 11:30,
 * schließt um 14:00", while it is open "Geöffnet bis 14:00" ("Geöffnet 11:30–14:00" at 01:42 read as open now, review o4); on a day
 * it is closed, and once it has closed today, the next day it opens ("Geschlossen, wieder Mo 11:30–14:00": at 18:57 the hours read
 * as open, review o3); "Derzeit geschlossen" while it is closed for now. Nothing for a canteen the overview calls open again but
 * whose hours the app doesn't know: its card has them as the overview writes them.
 */
export function openingToday(canteen: Canteen, now: BerlinTime, opening?: Opening): OpeningToday {
  if (opening ? opening.closed : canteen.closed) return { text: "Derzeit geschlossen", state: null, closedToday: true };
  if (!canteen.hours.length && !closureOn(opening, now.date)) return { text: "", state: null, closedToday: false };
  const slot = slotOn(canteen, opening, now.date);
  if (!slot || now.minute >= (slot.end ?? 24 * 60))
    return { text: closedUntil(canteen, opening, now.date), state: null, closedToday: true };
  const opens = now.minute < slot.start;
  const closes = slot.end === undefined ? null : kept(`schließt um ${time(slot.end)}`);
  const hours = opens
    ? [kept(`Öffnet um ${time(slot.start)}`), closes].filter(Boolean).join(", ")
    : kept(slot.end === undefined ? "Geöffnet" : `Geöffnet bis ${time(slot.end)}`);
  const meals = mealsText(mealsOn(canteen, slot));
  return { text: joinParts(hours, meals && kept(meals)), state: opens ? "today" : "now", closedToday: false };
}

/** From two weeks before it begins, a closure is announced: "Geschlossen Mi 23.12. bis Mi 06.01.". Null without one. */
export function closureAhead(opening: Opening, today: IsoDate): string | null {
  const next = [...(opening?.closures ?? [])]
    .sort((a, b) => (a.start < b.start ? -1 : 1))
    .find((closure) => closure.start > today && daysBetween(today, closure.start) <= 14);
  if (!next) return null;
  const from = kept(shortDate(next.start, today));
  return next.start === next.end
    ? `Geschlossen am ${from}`
    : `Geschlossen ${from} bis ${kept(shortDate(next.end, today))}`;
}

/**
 * The plan's days the canteen opens on: the feed of the Cafeteria Wilhelmstraße lists "Steakhouse Pommes" every Sunday, a day it is
 * closed, and over Christmas 2026 the Mensa Wilhelmstraße's listed a salad buffet on closed days; the page showed them as days to
 * eat there under "Geschlossen, wieder Mo …". None while the overview calls it closed for now; one whose hours the app doesn't
 * know keeps every day outside a closure, so its plan shows once it reopens.
 */
export function openDays(canteen: Canteen, days: readonly MealDay[], opening?: Opening): readonly MealDay[] {
  if (opening?.closed) return [];
  return days.filter((day) =>
    canteen.hours.length ? slotOn(canteen, opening, day.date) : !closureOn(opening, day.date),
  );
}

/** Today's food is over: the canteen served today and the serving time has passed (a phone then opens the next day). */
export function servingOver(canteen: Canteen, now: BerlinTime): boolean {
  const slot = slotOn(canteen, undefined, now.date);
  const end = mealsOn(canteen, slot)?.end ?? slot?.end;
  return Boolean(slot && end !== undefined && now.minute >= end);
}

/**
 * A line of the overview for the card, set as the app writes hours: "8.00 Uhr - 18.00 Uhr, Kaffeebar von 10.00 bis 18.00 Uhr" →
 * "08:00–18:00, Kaffeebar von 10:00 bis 18:00". A day ("12.01.") is no time and stays.
 */
export function tidyHours(text: string): string {
  return text
    .replace(
      /\b(\d{1,2})[.:]([0-5]\d)(?![.\d])(?:\s*Uhr\b)?/g,
      (_, hour: string, minute: string) => `${hour.padStart(2, "0")}:${minute}`,
    )
    .replace(/\s*[-–]\s*(?=\d{2}:)/g, "–");
}

/** "Mo - Do" → "Mo–Do", "23.12.26.-06.01.27" → "23.12.26–06.01.27". */
export function tidyDays(label: string): string {
  return label.replace(/(\d\d)\.?\s*[-–]\s*(?=\d)/, "$1–").replace(/^([A-Z][a-z])\s*[-–]\s*(?=[A-Z][a-z]$)/, "$1–");
}

/** The week's hours for the canteen's card before the overview was read: "Mo–Fr 11:30–14:00", "Mo–Do 08:00–17:00 · Fr 08:00–16:00 · Essen 11:00–14:30". */
export function weeklyOpening(canteen: Canteen): string {
  if (canteen.closed) return "derzeit geschlossen";
  return joinParts(
    ...groupSlots(canteen.hours).map((group) => weeklyHours(group.weekdays, group.start, group.end)),
    weeklyMeals(canteen),
  );
}
