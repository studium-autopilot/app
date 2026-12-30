/**
 * What the rest costs per week, before there is a plan: the student moves a bar and sees the hours at once. The same rule as
 * `plan` (work spread over the weeks to the target by what they can carry), without interim tests and lecture dates. It says what
 * a normal week takes; a week off takes less.
 */
import { addDays, mondayOf, type IsoDate } from "../time/isoDate";
import { weekCapacity } from "./capacity";
import { targetDate } from "./target";
import type { Break, WeekFactors } from "./types";

export interface PaceInput {
  /** Per module the minutes still to learn. */
  modules: readonly { minutes: number; exam: IsoDate }[];
  /** The plan's first day. */
  start: IsoDate;
  share: number;
  breaks: readonly Break[];
  daysOff: readonly IsoDate[];
  factors?: WeekFactors;
}

/**
 * Minutes a full week takes, and the day everything is understood by (null: the exams are too close for one before them); null
 * when nothing is left to learn.
 */
export function weeklyPace(input: PaceInput): { minutes: number; until: IsoDate | null } | null {
  let minutes = 0;
  let until: IsoDate | null = null;
  for (const module of input.modules) {
    if (module.minutes <= 0) continue;
    const target = targetDate(input.start, module.exam, input.share);
    let capacity = 0;
    for (let monday = mondayOf(input.start); monday <= target; monday = addDays(monday, 7))
      capacity += weekCapacity(monday, input.breaks, input.daysOff, input.factors?.[monday] ?? 1);
    // The exam is days away, or no week has any time: all of it now.
    minutes += module.minutes / (capacity || 1);
    if (until === null || target > until) until = target;
  }
  return until === null ? null : { minutes, until: until < input.start ? null : until };
}
