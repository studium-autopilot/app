import { addDays, isLectureWeek, isoWeek, type IsoDate } from "@studium-autopilot/core";
import type { PlanChapter, PlanModule } from "../../services/planView";
import { dateRange, joinParts, minutes, percent, shortDate } from "../../ui/text";

/** "Zeit in dieser Woche": the week factors (`WEEK_FACTORS`) as menu choices. */
export const WEEK_TIME: readonly { key: string; factor: number; label: string }[] = [
  { key: "1", factor: 1, label: "volle Zeit" },
  { key: "0.75", factor: 0.75, label: "¾ Zeit" },
  { key: "0.5", factor: 0.5, label: "halbe Zeit" },
  { key: "0.25", factor: 0.25, label: "¼ Zeit" },
  { key: "0", factor: 0, label: "keine Zeit" },
];

/** The week factors with `monday` set to the time `key` names; the full time is the default and leaves no entry. */
export function weekFactorsWith(
  factors: Readonly<Record<IsoDate, number>>,
  monday: IsoDate,
  key: string,
): Record<IsoDate, number> {
  const factor = WEEK_TIME.find((t) => t.key === key)?.factor ?? 1;
  const { [monday]: _, ...rest } = factors;
  return factor === 1 ? rest : { ...rest, [monday]: factor };
}

export type PlanSection =
  /** Chapters understood before the plan began, in no week of it. */
  | { kind: "known"; chapters: readonly number[] }
  /** Past weeks whose chapters are all understood, folded into one row. */
  | { kind: "past"; weeks: number; chapters: number }
  | {
      kind: "week";
      monday: IsoDate;
      label: string;
      past: boolean;
      current: boolean;
      factor: number;
      chapters: readonly number[];
    };

/**
 * The module plan's weeks: past weeks with everything understood fold into one row (unless `unfolded`); past weeks with open
 * chapters stay. Of the rest, the current week always shows, a later one when chapters are due in it or the student gave it
 * less time (so it can be set back). Before them all, what the student knew when the plan began: no week holds it.
 */
export function planSections(module: PlanModule, today: IsoDate, unfolded: boolean): PlanSection[] {
  const sections: PlanSection[] = [];
  const folded = { kind: "past" as const, weeks: 0, chapters: 0 };
  module.weeks.forEach((week, index) => {
    const past = index < module.currentWeek;
    const current = index === module.currentWeek;
    const understood = week.chapters.every((i) => (module.chapters[i]?.share ?? 0) >= 1);
    if (past && understood && !unfolded) {
      folded.weeks += 1;
      folded.chapters += week.chapters.length;
      return;
    }
    if (!past && !current && !week.chapters.length && week.factor === 1) return;
    if (past && !week.chapters.length) return;
    // "Diese Woche" stands for the week number, so the label fits one line beside "nichts fällig" and the week's menu
    // (review 11.11.: "DIESE WOCHE · KW 46 · 09.–15.11." broke into two caps lines).
    const label = joinParts(
      current ? "Diese Woche" : `KW ${isoWeek(week.monday).week}`,
      dateRange(week.monday, addDays(week.monday, 6), today),
    );
    sections.push({
      kind: "week",
      monday: week.monday,
      label,
      past,
      current,
      factor: week.factor,
      chapters: week.chapters,
    });
  });
  const inWeeks = new Set(module.weeks.flatMap((week) => week.chapters));
  const known = module.chapters.flatMap((chapter, i) => (chapter.share >= 1 && !inWeeks.has(i) ? [i] : []));
  return [
    ...(known.length ? [{ kind: "known" as const, chapters: known }] : []),
    ...(folded.weeks ? [folded] : []),
    ...sections,
  ];
}

/**
 * A chapter row's meta line: time, what is understood, and why it is (not) due. "Überfällig" is the row's pill. A week of the
 * lecture that hasn't begun lacks no slides: its title says when it is.
 */
export function chapterMeta(chapter: PlanChapter, today: IsoDate): string {
  const { flags, share } = chapter;
  return joinParts(
    minutes(chapter.minutes),
    share > 0 && share < 1 ? `${percent(share)} verstanden` : null,
    share < 1 && flags.notAvailable && !isLectureWeek(chapter.title) ? "Folien fehlen noch" : null,
    share < 1 && flags.interimTest ? `Zwischentest ${shortDate(flags.interimTest, today)}` : null,
    share < 1 && flags.estimated ? "geschätzt" : null,
  );
}
