import type { IsoDate } from "@studium-autopilot/core";

/**
 * Whether a class on `date` from `start` to `end` (minutes after midnight) is running at `minute` of `today`: from its first
 * minute to its last. The module page's next date then says how long it still runs ("läuft bis 09:45") instead of "heute".
 */
export function runsNow(date: IsoDate, start: number, end: number, today: IsoDate, minute: number): boolean {
  return date === today && start <= minute && minute < end;
}
