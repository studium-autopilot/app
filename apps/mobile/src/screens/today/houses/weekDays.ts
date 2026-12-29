/** The days of the week shown as its houses have them. */
import type { IsoDate, WeekGrid } from "@studium-autopilot/core";
import type { Day } from "./houseShapes";

/** Between two houses, and between the columns under them. */
const LANE = 3;

export interface Columns {
  /** Where Monday's column begins, and how wide each is. */
  start: number;
  width: number;
}

/** A column's place without the lane beside it. */
export const plotOf = ({ start, width }: Columns, index: number) => ({
  x: start + index * width + LANE / 2,
  width: Math.max(0, width - LANE),
});

/** The day has no session of its own. */
export const isFree = (grid: Pick<WeekGrid, "items">, day: IsoDate) => !grid.items.some((item) => item.date === day);

export function weekDays(grid: Pick<WeekGrid, "days" | "items" | "empty">, today: IsoDate, columns: Columns): Day[] {
  const middle = Math.floor(grid.days.length / 2);
  return grid.days.map((day, i) => ({
    ...plotOf(columns, i),
    state: day < today ? "past" : day === today ? "today" : "ahead",
    // In a week without sessions every day is free: one cat is enough.
    free: grid.empty ? i === middle : isFree(grid, day),
  }));
}
