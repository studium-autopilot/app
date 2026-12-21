import { planWeek, type IsoDate, type SemesterWeeks } from "@studium-autopilot/core";

/** What a week of the semester strip shows: an exam period wins over the lectures it overlaps, as in the plugin's strip. */
export type StripKind = "lecture" | "break" | "exam" | "free";

export interface StripWeek {
  monday: IsoDate;
  kind: StripKind;
  /** Before the plan week: drawn apart from the weeks ahead, so the strip reads as how far the semester has come. */
  past: boolean;
  /** The plan week (on Saturday and Sunday already the coming one), drawn with the "jetzt" ring. */
  now: boolean;
}

export interface SemesterStrip {
  weeks: readonly StripWeek[];
  /** The kinds the strip draws, in legend order. */
  kinds: readonly StripKind[];
  /** An exam period on the strip is only estimated: the legend says "Prüfungen (geschätzt)". */
  examEstimated: boolean;
  /** The ring marks the coming week (weekend). */
  nextWeek: boolean;
}

const ORDER: readonly StripKind[] = ["lecture", "break", "exam", "free"];

/** Heute's semester strip: one cell per calendar week of the semester, from core's `semesterWeeks`, the single source. */
export function semesterStrip(semester: SemesterWeeks, today: IsoDate): SemesterStrip {
  const plan = planWeek(today);
  const weeks = semester.weeks.map((week): StripWeek => {
    const kind: StripKind = week.examPeriod
      ? "exam"
      : week.kind === "lecture"
        ? "lecture"
        : week.kind === "break"
          ? "break"
          : "free";
    return { monday: week.monday, kind, past: week.monday < plan.monday, now: week.monday === plan.monday };
  });
  const drawn = new Set(weeks.map((week) => week.kind));
  return {
    weeks,
    kinds: ORDER.filter((kind) => drawn.has(kind)),
    examEstimated: semester.weeks.some((week) => week.examPeriod?.estimated === true),
    nextWeek: plan.shifted,
  };
}
