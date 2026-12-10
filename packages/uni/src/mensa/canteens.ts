import type { WeeklySlot } from "@studium-autopilot/core";
import type { Canteen, CanteenId } from "./types";

const PAGES = "https://www.my-stuwe.de/mensa";
const HOURS = "https://www.my-stuwe.de/oeffnungszeiten/?location=tubingen&facility=";
const MENSEN = { url: `${HOURS}mensen`, checked: "2026-11-12" };
const CAFETERIEN = { url: `${HOURS}cafeterien`, checked: "2026-11-16" };

/** "11:30" → minutes after midnight. */
const at = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
/** The same hours on each of `weekdays` (1 = Monday). */
const days = (weekdays: readonly number[], start: string, end: string): WeeklySlot[] =>
  weekdays.map((weekday) => ({ weekday, start: at(start), end: at(end) }));

/**
 * Tübingen's canteens with a plan in the feed, the two Mensen students eat at most first. The feed numbers are the ones the
 * Studierendenwerk's own pages load (`data-canteen`, checked 11.11.2026). Prinz Karl is closed for now and its feed is empty; it
 * stays, so its plan shows once it reopens. The cafeterias of the Neuphilologicum, Theologicum and the UB have no plan.
 */
export const CANTEENS: readonly Canteen[] = [
  {
    id: "morgenstelle",
    feed: "621",
    name: "Mensa Morgenstelle",
    address: { street: "Auf der Morgenstelle 26", postcode: "72076", city: "Tübingen" },
    page: `${PAGES}/mensa-morgenstelle-tuebingen/`,
    hours: days([1, 2, 3, 4, 5], "11:30", "14:00"),
    hoursSource: MENSEN,
  },
  {
    id: "wilhelmstrasse",
    feed: "611",
    name: "Mensa Wilhelmstraße",
    address: { street: "Wilhelmstraße 13", postcode: "72074", city: "Tübingen" },
    page: `${PAGES}/mensa-wilhelmstrasse-tuebingen/`,
    // The overview gives the serving time without days; the plan has Monday to Friday.
    hours: days([1, 2, 3, 4, 5], "11:15", "14:00"),
    hoursSource: MENSEN,
  },
  {
    id: "cafeteria-morgenstelle",
    feed: "724",
    name: "Cafeteria Morgenstelle",
    address: { street: "Auf der Morgenstelle 26", postcode: "72076", city: "Tübingen" },
    page: `${PAGES}/cafeteria-morgenstelle-tuebingen/`,
    hours: [...days([1, 2, 3, 4], "08:00", "17:00"), ...days([5], "08:00", "16:00")],
    meals: { start: at("11:00"), end: at("14:30") },
    hoursSource: CAFETERIEN,
  },
  {
    id: "cafeteria-wilhelmstrasse",
    feed: "715",
    name: "Cafeteria Wilhelmstraße",
    address: { street: "Wilhelmstraße 13", postcode: "72074", city: "Tübingen" },
    page: `${PAGES}/cafeteria-wilhelmstrasse-tuebingen/`,
    // The overview's "Warmes Mittagessen bis 16:00 Uhr" has no days and is the weekdays': on Saturday, 10:00–15:00, the warm dish
    // is part of what it serves while open (www.my-stuwe.de/cafeteria-wilhelmstrasse-oeffnet-samstags/, read 16.11.2026), so the
    // page ends the meals at closing (`mealsOn`).
    hours: [...days([1, 2, 3, 4], "08:00", "18:00"), ...days([5], "08:00", "17:00"), ...days([6], "10:00", "15:00")],
    meals: { end: at("16:00") },
    hoursSource: CAFETERIEN,
  },
  {
    id: "prinz-karl",
    feed: "623",
    name: "Mensa Prinz Karl",
    address: { street: "Hafengasse 6", postcode: "72070", city: "Tübingen" },
    page: `${PAGES}/mensa-prinz-karl-tuebingen/`,
    hours: [],
    closed: true,
    hoursSource: MENSEN,
  },
];

export const DEFAULT_CANTEEN: CanteenId = "morgenstelle";

export function canteenOf(id: string): Canteen | undefined {
  return CANTEENS.find((canteen) => canteen.id === id);
}
