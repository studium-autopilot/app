import { groupSlots, weekday, type BerlinTime, type WeeklySlot } from "@studium-autopilot/core";
import type { Canteen, MealDay } from "@studium-autopilot/uni";
import { hoursRange, joinParts, time, weekdayList, weeklyHours } from "../../ui/text";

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

/** "Geschlossen, wieder Mo 11:30–14:00": the next day after `today` (ISO weekday) it opens, within a week. */
function closedUntil(canteen: Canteen, today: number): string {
  for (let ahead = 1; ahead <= 7; ahead++) {
    const day = ((today - 1 + ahead) % 7) + 1;
    const next = canteen.hours.find((s) => s.weekday === day);
    if (next) return `Geschlossen, wieder ${weeklyHours([day], next.start, next.end)}`;
  }
  return "Geschlossen";
}

/**
 * The line under the canteen's name, by the hour (the day group under it already says "Heute"): before it opens "Öffnet um 11:30,
 * schließt um 14:00", while it is open "Geöffnet bis 14:00" ("Geöffnet 11:30–14:00" at 01:42 read as open now, review o4); on a day
 * it is closed, and once it has closed today, the next day it opens ("Geschlossen, wieder Mo 11:30–14:00": at 18:57 the hours read
 * as open, review o3); "Derzeit geschlossen" while it is closed for now.
 */
export function openingToday(canteen: Canteen, now: BerlinTime): OpeningToday {
  if (canteen.closed) return { text: "Derzeit geschlossen", state: null, closedToday: true };
  const today = weekday(now.date);
  const slot = canteen.hours.find((s) => s.weekday === today);
  if (!slot) return { text: closedUntil(canteen, today), state: null, closedToday: true };
  if (now.minute >= (slot.end ?? 24 * 60)) return { text: closedUntil(canteen, today), state: null, closedToday: true };
  const opens = now.minute < slot.start;
  const closes = slot.end === undefined ? null : kept(`schließt um ${time(slot.end)}`);
  const hours = opens
    ? [kept(`Öffnet um ${time(slot.start)}`), closes].filter(Boolean).join(", ")
    : kept(slot.end === undefined ? "Geöffnet" : `Geöffnet bis ${time(slot.end)}`);
  const meals = mealsText(mealsOn(canteen, slot));
  return { text: joinParts(hours, meals && kept(meals)), state: opens ? "today" : "now", closedToday: false };
}

/**
 * The plan's days the canteen opens on by its hours: the feed of the Cafeteria Wilhelmstraße lists "Steakhouse Pommes" every
 * Sunday, a day it is closed, which the page showed as a day to eat there under "Geschlossen, wieder Mo …". A canteen without
 * hours (closed for now) keeps every day, so its plan shows once it reopens.
 */
export function openDays(canteen: Canteen, days: readonly MealDay[]): readonly MealDay[] {
  if (!canteen.hours.length) return days;
  return days.filter((day) => canteen.hours.some((slot) => slot.weekday === weekday(day.date)));
}

/** Today's food is over: the canteen served today and the serving time has passed (a phone then opens the next day). */
export function servingOver(canteen: Canteen, now: BerlinTime): boolean {
  const slot = canteen.hours.find((s) => s.weekday === weekday(now.date));
  const end = mealsOn(canteen, slot)?.end ?? slot?.end;
  return Boolean(slot && end !== undefined && now.minute >= end);
}

/** The week's hours for the canteen's card: "Mo–Fr 11:30–14:00", "Mo–Do 08:00–17:00 · Fr 08:00–16:00 · Essen 11:00–14:30". */
export function weeklyOpening(canteen: Canteen): string {
  if (canteen.closed) return "derzeit geschlossen";
  return joinParts(
    ...groupSlots(canteen.hours).map((group) => weeklyHours(group.weekdays, group.start, group.end)),
    weeklyMeals(canteen),
  );
}
