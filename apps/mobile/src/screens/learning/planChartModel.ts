import {
  addDays,
  isLectureWeek,
  isoWeek,
  type IsoDate,
  type ModuleCode,
  type SemesterChart,
  type TodayPick,
} from "@studium-autopilot/core";
import type { PlanChapter, PlanModule } from "../../services/planView";
import { count, dateRange, joinParts, minutes, shortDate } from "../../ui/text";
import { catchUpWeeks, type OverdueModule, type PlanWeeks } from "./planWeeksModel";

/** Minutes of planned work rounded to a quarter hour: the minutes per chapter are estimates. */
const quarter = (total: number) => minutes(Math.max(15, Math.round(total / 15) * 15));

export interface WeekReadout {
  title: string;
  /**
   * The week's hours in the legend's words: "7 Std. 30 Min. geplant" ("nichts geplant", "Prüfungsvorbereitung" after the last
   * chapter), what of it is understood ("2 Std. verstanden") and the overdue work to catch up in it ("3 Std. nachholen"), or null.
   */
  value: string;
  understood: string | null;
  catchUp: string | null;
  /** Per module the chapters due in that week (`chaptersDue`): "S100 3, 4 · B110 2"; for one module "Kapitel 3, 4". */
  chapters: string;
}

/**
 * The chapters of a week, per module: those due on its Sunday, as a module's weeks list them. The one source for "this week's
 * chapters" on every page (review o2 #10: the chart's line named the chapters the plan works on, "Kapitel 2", while the week's list
 * below said "nichts fällig" and had Kapitel 2 a week later); the hours of a week are the work in it and may belong to a chapter
 * due later.
 */
export function chaptersDue(
  modules: readonly PlanModule[],
  monday: IsoDate,
): { module: PlanModule; chapters: readonly number[] }[] {
  return modules.flatMap((module) => {
    const chapters = module.weeks.find((w) => w.monday === monday)?.chapters ?? [];
    return chapters.length ? [{ module, chapters }] : [];
  });
}

/** A week of the lecture that begins after `day`: there is nothing to learn from it yet. */
export const lectureAhead = ({ title, lectureDate }: PlanChapter, day: IsoDate): boolean =>
  isLectureWeek(title) && lectureDate !== null && lectureDate > day;

/**
 * The picked week's chapters on Lernplan, each once: the overdue ones its "nachholen" stands for (`late`), those due in it, then
 * those its hours work on that fall due later (`later`), so a week with hours says what they are for; never a week of the lecture
 * that begins after it, which nobody can learn yet. Each part in the order of its dates. `index` among the chart's weeks.
 */
export function weekChapters(
  modules: readonly PlanModule[],
  chart: SemesterChart,
  index: number,
  late: readonly { moduleCode: ModuleCode; chapter: number }[],
): { moduleCode: ModuleCode; chapter: number; later: boolean }[] {
  const week = chart.weeks[index];
  if (!week) return [];
  const sunday = addDays(week.monday, 6);
  const due = chaptersDue(modules, week.monday).flatMap(({ module, chapters }) =>
    chapters.map((chapter) => ({ moduleCode: module.moduleCode, chapter })),
  );
  const chapterOf = (r: { moduleCode: ModuleCode; chapter: number }) =>
    modules.find((m) => m.moduleCode === r.moduleCode)?.chapters[r.chapter];
  const worked = week.modules
    .flatMap(({ moduleCode, chapters }) =>
      chapters.map((chapter) => ({ moduleCode, chapter, due: chapterOf({ moduleCode, chapter })?.due ?? "" })),
    )
    .filter((r) => r.due > sunday)
    .sort((a, b) => a.due.localeCompare(b.due))
    .map(({ moduleCode, chapter }) => ({ moduleCode, chapter }));
  const seen = new Set<string>();
  return [
    ...late.map((r) => ({ ...r, later: false })),
    ...due.map((r) => ({ ...r, later: false })),
    ...worked.map((r) => ({ ...r, later: true })),
  ].filter((r) => {
    const chapter = chapterOf(r);
    // Also one due by then: the exam can move the due date of a lecture before the lecture.
    if (chapter && lectureAhead(chapter, sunday)) return false;
    const key = `${r.moduleCode}:${r.chapter}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The week's group under Nachholen, on Lernplan and in Heute's card: what the week works on, whenever it is due. */
export const PLANNED_THIS_WEEK = "Diese Woche eingeplant";

/** A chapter on Lernplan's rest of the week; `after` the share today's row brings it to, where today covers part of it. */
export interface RestRow {
  moduleCode: ModuleCode;
  chapter: number;
  later: boolean;
  after?: number;
}

/**
 * Lernplan's rest of this week under today's rows: every overdue chapter first, in the order they fell due (the plugin's "Von
 * früher"; one week's share of the catch-up refilled itself as rows were ticked, review 12.11.), then this week's chapters as
 * the weeks page lists them (`weekChapters`), less what today's rows hold, open or ticked today. A chapter today covers in part
 * keeps its rest here when it is due this week or overdue, with the share today's row brings it to; one due later stands in
 * Heute alone, with its due date there, its rest in the week it is due (review o4 #7: chapter III, due next week, stood in Heute
 * and again under the week's). `kept`: overdue chapters ticked while the page is open, which keep their place,
 * checked. Empty before the plan begins and after it ends.
 */
export function restOfWeek(
  modules: readonly PlanModule[],
  chart: SemesterChart,
  picks: readonly TodayPick[],
  kept: ReadonlySet<string> = new Set(),
): RestRow[] {
  if (chart.currentWeek < 0) return [];
  const covered = new Map<string, number>();
  for (const pick of picks)
    if (pick.kind === "chapter") covered.set(pick.key, Math.max(pick.to, covered.get(pick.key) ?? 0));
  const late = modules
    .flatMap((m) =>
      m.chapters.flatMap((c, chapter) =>
        c.flags.overdue && (c.share < 1 - 1e-6 || kept.has(c.key))
          ? [{ moduleCode: m.moduleCode, chapter, due: c.due }]
          : [],
      ),
    )
    .map((item, order) => ({ ...item, order }))
    .sort((x, y) => x.due.localeCompare(y.due) || x.order - y.order)
    .map(({ moduleCode, chapter }) => ({ moduleCode, chapter }));
  return weekChapters(modules, chart, chart.currentWeek, late).flatMap((row): RestRow[] => {
    const key = modules.find((m) => m.moduleCode === row.moduleCode)?.chapters[row.chapter]?.key;
    if (key === undefined) return [];
    const after = covered.get(key);
    if (after === undefined) return [row];
    return after < 1 - 1e-6 && !row.later ? [{ ...row, after }] : [];
  });
}

/** A group's line: the chapters still open, their time left after today's rows to the quarter hour, and how many are overdue. */
export function restSummary(rows: readonly { chapter: PlanChapter; after?: number }[]): {
  open: number;
  minutes: number;
  overdue: number;
} {
  const open = rows.filter(({ chapter }) => chapter.share < 1 - 1e-6);
  const left = open.reduce(
    (sum, { chapter, after }) => sum + chapter.minutes * (1 - Math.max(chapter.share, after ?? 0)),
    0,
  );
  return {
    open: open.length,
    minutes: open.length ? Math.max(15, Math.round(left / 15) * 15) : 0,
    overdue: open.filter(({ chapter }) => chapter.flags.overdue).length,
  };
}

/**
 * Per group of the rest of this week, the open chapters today's rows hold whole: overdue ones (Nachholen) and the week's others
 * (Diese Woche eingeplant); one due after Sunday only while its row today is still open. `restOfWeek` leaves them to Heute, so
 * the group's rows don't show them.
 */
export function heldToday(
  modules: readonly PlanModule[],
  chart: SemesterChart,
  { today, done }: { today: readonly TodayPick[]; done: readonly TodayPick[] },
): { late: number; due: number } {
  const rest = new Set(restOfWeek(modules, chart, [...today, ...done]).map((r) => `${r.moduleCode}:${r.chapter}`));
  const openToday = new Set(today.flatMap((pick) => (pick.kind === "chapter" ? [pick.key] : [])));
  const held = { late: 0, due: 0 };
  for (const row of restOfWeek(modules, chart, [])) {
    const chapter = modules.find((m) => m.moduleCode === row.moduleCode)?.chapters[row.chapter];
    if (!chapter || chapter.share >= 1 - 1e-6 || rest.has(`${row.moduleCode}:${row.chapter}`)) continue;
    if (row.later && !openToday.has(chapter.key)) continue;
    held[chapter.flags.overdue ? "late" : "due"] += 1;
  }
  return held;
}

/**
 * A group's line beside its label: its open chapters and their time after today's rows ("2 Kapitel · 1 Std. 30 Min."), "noch" in
 * front where a ticked row stands among them, so the number never disagrees with the rows; with all its rows ticked "geschafft", unless today's rows still hold some of its chapters (`heldToday`): then how many ("1 Kapitel
 * heute"), so the group never reads done while the headline still counts them.
 */
export function restLine(
  rows: readonly { chapter: PlanChapter; after?: number }[],
  held: number,
): { text: string; done: boolean } {
  const sum = restSummary(rows);
  if (sum.open) {
    const open = `${sum.open < rows.length ? "noch " : ""}${count(sum.open, "Kapitel", "Kapitel")}`;
    return { text: joinParts(open, minutes(sum.minutes)), done: false };
  }
  return held ? { text: `${count(held, "Kapitel", "Kapitel")} heute`, done: false } : { text: "geschafft", done: true };
}

/** The readout line over the weeks for the picked one (`index` among the drawn weeks). */
export function weekReadout(
  weeks: PlanWeeks,
  index: number,
  modules: readonly PlanModule[],
  today: IsoDate,
): WeekReadout {
  const bar = weeks.weeks[index]!;
  const title = joinParts(
    index === weeks.current && "Diese Woche",
    `KW ${isoWeek(bar.monday).week}`,
    dateRange(bar.monday, addDays(bar.monday, 6), today),
  );
  const chapters = joinParts(
    ...chaptersDue(modules, bar.monday).map(({ module, chapters: due }) => {
      const numbers = due.map((i) => module.chapters[i]?.number).filter(Boolean);
      // On a module's own plan the code repeats the title, and "S100 2" read as a stray fragment (review o1 #14).
      return numbers.length ? `${modules.length === 1 ? "Kapitel" : module.moduleCode} ${numbers.join(", ")}` : null;
    }),
  );
  const preparation = weeks.preparation && index >= weeks.preparation.from;
  return {
    title,
    value:
      bar.planned >= 1 ? `${quarter(bar.planned)} geplant` : preparation ? "Prüfungsvorbereitung" : "nichts geplant",
    understood: bar.understood >= 1 ? `${quarter(bar.understood)} verstanden` : null,
    catchUp: bar.catchUp >= 1 ? `${quarter(bar.catchUp)} nachholen` : null,
    chapters,
  };
}

export interface Standing {
  headline: string;
  /**
   * Overdue: the way back into the plan, as the plugin's head said it ("nachholen bis So 15.11.", up to two chapters; else
   * "2 Kapitel mehr je Woche bis So 29.11.", spread over this and the next two weeks, as the weeks' "nachholen" is). Otherwise
   * what is due by Sunday ("noch 2 Kapitel bis So 22.11.", "bis So 22.11. alles geschafft"), by its date: "Diese Woche eingeplant"
   * under it also holds chapters due later. Null when nothing is due this week.
   */
  lead: string | null;
}

/**
 * Lernplan's headline over all modules: overdue, everything understood, ahead or on track, as counts of chapters. Overdue
 * counts what the module rows say ("3 überfällig"), so the headline is their sum, also for a module in exam preparation.
 */
export function standing(modules: readonly PlanModule[], chart: SemesterChart, today: IsoDate): Standing {
  const overdue = modules.reduce((n, m) => n + chapterCounts(m.chapters).overdue, 0);
  const ahead = modules.filter((m) => m.status.kind === "ahead").reduce((n, m) => n + m.status.count, 0);
  const allDone = modules.length > 0 && modules.every((m) => m.understood >= 1 - 1e-6);
  const monday = chart.currentWeek >= 0 ? chart.weeks[chart.currentWeek]!.monday : null;
  const sunday = monday ? addDays(monday, 6) : null;
  const due = monday
    ? chaptersDue(modules, monday).flatMap(({ module, chapters }) => chapters.map((i) => module.chapters[i]!))
    : [];
  const open = due.filter((c) => c.share < 1 - 1e-6).length;
  const weeks = catchUpWeeks(overdue);
  const lead =
    overdue && sunday
      ? weeks === 1
        ? `nachholen bis ${shortDate(sunday, today)}`
        : `${count(Math.ceil(overdue / weeks), "Kapitel", "Kapitel")} mehr je Woche bis ${shortDate(addDays(sunday, 7 * (weeks - 1)), today)}`
      : sunday && due.length
        ? open
          ? `noch ${count(open, "Kapitel", "Kapitel")} bis ${shortDate(sunday, today)}`
          : `bis ${shortDate(sunday, today)} alles geschafft`
        : null;
  if (overdue) return { headline: `${count(overdue, "Kapitel", "Kapitel")} überfällig`, lead };
  if (allDone) return { headline: "Alles verstanden", lead };
  if (ahead) return { headline: `${count(ahead, "Kapitel", "Kapitel")} Vorsprung`, lead };
  return { headline: "Im Plan", lead };
}

/** A module's chapters as counted in its row: understood whole, overdue (due before this week, there and reached), all. */
export function chapterCounts(chapters: readonly PlanChapter[]): {
  understood: number;
  overdue: number;
  total: number;
  /** They are the weeks of the lecture, for want of an outline, and are counted as such. */
  weekly: boolean;
} {
  const open = chapters.filter((c) => c.share < 1 - 1e-6);
  return {
    understood: chapters.length - open.length,
    overdue: open.filter((c) => c.flags.overdue).length,
    total: chapters.length,
    weekly: chapters.length > 0 && chapters.every((c) => isLectureWeek(c.title)),
  };
}

/** The modules as the weeks' catch-up counts them. */
export function overdueModules(modules: readonly PlanModule[]): OverdueModule[] {
  return modules.map((m) => ({ moduleCode: m.moduleCode, overdue: chapterCounts(m.chapters).overdue }));
}

/**
 * The overdue chapters split over the catch-up weeks as the headline spreads them ("4 Kapitel mehr je Woche"): in the order
 * they fell due, the first share this week, the next the week after. Per catch-up week the module and chapter index.
 */
export function catchUpChapters(modules: readonly PlanModule[]): { moduleCode: ModuleCode; chapter: number }[][] {
  const overdue = modules
    .flatMap((m) =>
      m.chapters.flatMap((c, chapter) =>
        c.share < 1 - 1e-6 && c.flags.overdue ? [{ moduleCode: m.moduleCode, chapter, due: c.due }] : [],
      ),
    )
    .map((item, order) => ({ ...item, order }))
    .sort((a, b) => a.due.localeCompare(b.due) || a.order - b.order);
  if (!overdue.length) return [];
  const weeks = catchUpWeeks(overdue.length);
  const per = Math.ceil(overdue.length / weeks);
  return Array.from({ length: weeks }, (_, w) =>
    overdue.slice(w * per, (w + 1) * per).map(({ moduleCode, chapter }) => ({ moduleCode, chapter })),
  );
}

/**
 * A module's chapters in list order as the strip draws them: understood, overdue, or open; `share` the part understood of a
 * chapter whose sub-chapters are partly ticked.
 */
export function chapterCells(
  chapters: readonly PlanChapter[],
): { key: string; state: "understood" | "overdue" | "open"; share: number }[] {
  return chapters.map((c) => ({
    key: c.key,
    state: c.share >= 1 - 1e-6 ? "understood" : c.flags.overdue ? "overdue" : "open",
    share: Math.min(1, Math.max(0, c.share)),
  }));
}

/** "2 von 12 Kapiteln verstanden" (one chapter: "0 von 1 Kapitel verstanden"), "11 von 15 Wochen verstanden" (`weekly`). */
export function understoodOf(counts: { understood: number; total: number; weekly: boolean }): string {
  const all = counts.weekly ? count(counts.total, "Woche", "Wochen") : count(counts.total, "Kapitel", "Kapiteln");
  return `${counts.understood} von ${all} verstanden`;
}
