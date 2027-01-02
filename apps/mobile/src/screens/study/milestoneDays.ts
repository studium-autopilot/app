import type { Milestone, Sourced } from "@studium-autopilot/core";

/** A milestone on the path, optionally merged from several parts' milestones of the same kind due on one day. */
export interface DayMilestone extends Milestone {
  /** The merged parts' indices in order when several parts share one diamond. */
  parts?: readonly number[];
  /** Every merged milestone's rule when more than one part supplied a rule. */
  rules?: readonly Sourced[];
}

/**
 * The parts' milestones of one kind due on one day (two subjects' Orientierungsprüfungen, two studyAbroad recommendations) as one
 * diamond on the path: done once every part's is (or null when every part's is null), reached when the last was, keeping the
 * merged parts' indices and rules so neither another part's orientation nor a second rule is lost. Apart, each keeps its part.
 */
export function onePerDay(milestones: readonly Milestone[]): DayMilestone[] {
  const sameDay = (a: Milestone, b: Milestone) => a.kind === b.kind && a.date === b.date;
  return milestones.flatMap((m, index): DayMilestone[] => {
    const same = milestones.filter((other) => sameDay(other, m));
    if (same.length < 2) return [m];
    if (milestones.findIndex((other) => sameDay(other, m)) !== index) return [];
    const { part: _part, reached: _reached, late: _late, rule: _rule, ...rest } = m;
    const late = same.find((other) => other.late === "missed")?.late ?? same.find((other) => other.late)?.late;
    const done = same.every((other) => other.done === null) ? null : same.every((other) => other.done === true);
    const reached =
      done === true
        ? same
            .map((other) => other.reached ?? other.date)
            .sort()
            .at(-1)
        : undefined;
    const parts = same.flatMap((other) => (other.part === undefined ? [] : [other.part]));
    const rules = same.flatMap((other) => (other.rule ? [other.rule] : []));
    return [
      {
        ...rest,
        done,
        ...(reached ? { reached } : {}),
        ...(late ? { late } : {}),
        ...(parts.length > 0 ? { parts } : {}),
        ...(rules.length === 1 ? { rule: rules[0] } : rules.length > 1 ? { rules } : {}),
      },
    ];
  });
}
