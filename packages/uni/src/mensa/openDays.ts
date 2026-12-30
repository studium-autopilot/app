/**
 * The days a canteen serves on: a weekday of its hours and no closure. The plan alone doesn't say it: the feed of the Cafeteria
 * Wilhelmstraße lists "Steakhouse Pommes" every Sunday, a day it is closed, and over Christmas 2026 the Mensa Wilhelmstraße's
 * listed a salad buffet on closed days.
 */
import { addDays, weekday, type IsoDate, type WeeklySlot } from "@studium-autopilot/core";
import type { Canteen, CanteenOpening } from "./types";

/** What the overview says now; undefined where it couldn't be read: then the hours the app brings stand alone. */
export type OpeningNow = Pick<CanteenOpening, "closures" | "closed"> | undefined;

/** As far ahead as the next open day is looked for: longer than the summer closure. */
const LOOK_AHEAD = 100;

/** Closed until further notice: the overview's word where it was read, else the one the app brings. */
export const closedForNow = (canteen: Canteen, opening: OpeningNow): boolean =>
  opening ? opening.closed : canteen.closed === true;

/** The closure `date` lies in, both ends included. */
export const closureOn = (opening: OpeningNow, date: IsoDate) =>
  opening?.closures.find((closure) => closure.start <= date && date <= closure.end);

/** The hours on `date`: a weekday of its hours and no closure. None for a canteen without hours (closed for now). */
export function slotOn(canteen: Canteen, opening: OpeningNow, date: IsoDate): WeeklySlot | undefined {
  if (closureOn(opening, date)) return undefined;
  return canteen.hours.find((slot) => slot.weekday === weekday(date));
}

/**
 * Whether the plan's meals of `date` can be had. Never while the overview calls the canteen closed for now; one whose hours the
 * app doesn't know keeps every day outside a closure, so its plan shows once it reopens.
 */
export function opensOn(canteen: Canteen, opening: OpeningNow, date: IsoDate): boolean {
  if (opening?.closed) return false;
  return canteen.hours.length ? slotOn(canteen, opening, date) !== undefined : !closureOn(opening, date);
}

/** The next day after `date` it opens, with that day's hours; undefined where the app doesn't know the hours. */
export function nextOpenDay(
  canteen: Canteen,
  opening: OpeningNow,
  date: IsoDate,
): { date: IsoDate; slot: WeeklySlot } | undefined {
  for (let ahead = 1; ahead <= LOOK_AHEAD; ahead++) {
    const day = addDays(date, ahead);
    const slot = slotOn(canteen, opening, day);
    if (slot) return { date: day, slot };
  }
  return undefined;
}
