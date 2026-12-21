import type { Milestone } from "@studium-autopilot/core";

/**
 * The parts' milestones of one kind due on one day (two subjects' Orientierungsprüfungen) as one diamond on the path: done once
 * every part's is, reached when the last was. Apart, each keeps its part.
 */
export function onePerDay(milestones: readonly Milestone[]): Milestone[] {
  const sameDay = (a: Milestone, b: Milestone) => a.kind === b.kind && a.date === b.date;
  return milestones.flatMap((m, index) => {
    const same = milestones.filter((other) => sameDay(other, m));
    if (same.length < 2) return [m];
    if (milestones.findIndex((other) => sameDay(other, m)) !== index) return [];
    const { part: _part, reached: _reached, ...rest } = m;
    const done = same.every((other) => other.done === true);
    const reached = done
      ? same
          .map((other) => other.reached ?? other.date)
          .sort()
          .at(-1)
      : undefined;
    return [{ ...rest, done, ...(reached ? { reached } : {}) }];
  });
}
