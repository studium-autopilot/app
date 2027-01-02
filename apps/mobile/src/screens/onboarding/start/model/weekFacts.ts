import { addDays, type IsoDate, type GridItem, type WeekGrid } from "@studium-autopilot/core";
import { roomForm } from "../../../../ui/charts/pure";
import { weekdayLong } from "../../../../ui/text";

/** The one thing of this week the student should know first: a tile (`of`, as the road names it) or the deadline's flag. */
export interface News {
  title: string;
  text: string | null;
  of: string | null;
}

export interface WeekFacts {
  /** "7 Vorlesungen, 3 Übungen und 1 Abgabe."; null for a week without any. */
  counted: string | null;
  /** What is off or elsewhere from now on; without any, the next deadline; null in a quiet week. */
  news: News | null;
}

export interface WeekNow {
  grid: WeekGrid;
  /** What its box in the week is called. */
  nameOf: (item: GridItem) => string;
  now: { date: IsoDate; minute: number };
  /** The next deadline, if it is this week's. */
  due: { date: IsoDate; title: string } | null;
}

const some = (count: number, one: string, many: string) =>
  count === 0 ? [] : [`${count} ${count === 1 ? one : many}`];

/** As one says it: "heute", "morgen", "am Mittwoch". */
const dayOf = (date: IsoDate, today: IsoDate): string =>
  date === today ? "heute" : date === addDays(today, 1) ? "morgen" : `am ${weekdayLong(date)}`;

/** What Heute's week holds, counted, not described, and what of it is news. */
export function weekFacts({ grid, nameOf, now, due }: WeekNow): WeekFacts {
  const held = grid.items.filter((item) => item.cancelReason === null && !item.placeholder);
  const count = (...kinds: readonly string[]) => held.filter((item) => kinds.includes(item.kind)).length;
  const parts = [
    ...some(count("lecture"), "Vorlesung", "Vorlesungen"),
    ...some(count("exercise", "tutorial"), "Übung", "Übungen"),
    ...some(due ? 1 : 0, "Abgabe", "Abgaben"),
  ];
  const last = parts.pop();
  const counted = last === undefined ? null : `${parts.length > 0 ? `${parts.join(", ")} und ` : ""}${last}.`;
  const off = grid.items.find(
    (item) =>
      item.column < 5 &&
      (item.date > now.date || (item.date === now.date && item.endMinute > now.minute)) &&
      (item.cancelReason === "cancelled" || item.exception),
  );
  if (!off) {
    const comes = due !== null && due.date >= now.date;
    return {
      counted,
      news: comes ? { title: `Abgabe ${dayOf(due.date, now.date)}.`, text: due.title, of: null } : null,
    };
  }
  const name = nameOf(off);
  const day = dayOf(off.date, now.date);
  const title =
    off.cancelReason === "cancelled"
      ? `${name} fällt ${day} aus.`
      : off.room
        ? `${name} ist ${day} in\u00a0${roomForm(off.room, "number").replace(" ", "\u00a0")}.`
        : `${name} ist ${day} anders als sonst.`;
  return { counted, news: { title, text: null, of: `${off.seriesId} ${off.date}` } };
}
