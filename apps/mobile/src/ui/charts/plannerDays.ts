/** What each day of the semester's sheet holds. */
import { addDays, type IsoDate } from "@studium-autopilot/core";
import type { MonthEntry } from "./monthLanes";

const ORDER = { exam: 0, deadline: 1, uni: 2, event: 3 } as const;

/** The date a day's line draws: what the student must do, or, where there is room for its name (`named`), an optional one. */
export function leadOf(dates: readonly MonthEntry[], named: boolean): MonthEntry | undefined {
  const lead = dates[0];
  return lead && (named || lead.kind !== "event") ? lead : undefined;
}

/** The dates of each day from `from` to `to`, what counts most first; one over several days stands on each of them. */
export function plannerDays(
  entries: readonly MonthEntry[],
  from: IsoDate,
  to: IsoDate,
): ReadonlyMap<IsoDate, readonly MonthEntry[]> {
  const days = new Map<IsoDate, MonthEntry[]>();
  for (const entry of [...entries].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]))
    for (let day = entry.first < from ? from : entry.first; day <= entry.last && day <= to; day = addDays(day, 1)) {
      const dates = days.get(day);
      if (dates) dates.push(entry);
      else days.set(day, [entry]);
    }
  return days;
}
