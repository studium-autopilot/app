/** Invented plans for the Lernplan's tests: a module's chapters with what a test cares about, and the chart that works on them. */
import type { IsoDate, SemesterChart, TodayPick } from "@studium-autopilot/core";
import type { PlanChapter, PlanModule } from "../../services/planView";

/** Monday to Sunday of the week the tests stand in. */
export const MONDAY = "2026-11-16";
export const SUNDAY = "2026-11-22";

export function testChapter(
  moduleCode: string,
  number: string,
  due: IsoDate,
  { share = 0, overdue = false, lecture = null }: { share?: number; overdue?: boolean; lecture?: IsoDate | null } = {},
): PlanChapter {
  return {
    key: `${moduleCode}:${number}` as PlanChapter["key"],
    number,
    // With `lecture`, a week of the lecture instead of a topic.
    title: lecture ? `Vorlesung ab ${lecture.slice(8)}.${lecture.slice(5, 7)}.` : `Kapitel ${moduleCode}`,
    share,
    ticked: share >= 1,
    known: false,
    due,
    minutes: 60,
    flags: { overdue, pastDue: false, notAvailable: false, lecture: null, interimTest: null, estimated: false },
    url: null,
    lectureDate: lecture,
    interimTestDate: null,
    parts: [],
  };
}

export function testModule(moduleCode: string, chapters: readonly PlanChapter[]): PlanModule {
  const thisWeek = chapters.flatMap((c, i) => (c.due === SUNDAY ? [i] : []));
  return {
    moduleCode,
    chapters,
    weeks: [{ monday: MONDAY, factor: 1, chapters: thisWeek }],
    status: { kind: "onTrack", count: 0, thisWeek: thisWeek.length },
    understood: 0,
  } as unknown as PlanModule;
}

/** One week, whose hours work on every chapter of the modules that isn't overdue. */
export function testChart(modules: readonly PlanModule[]): SemesterChart {
  const loads = modules.map((m) => ({
    moduleCode: m.moduleCode,
    understood: 0,
    open: 60,
    overdue: 0,
    chapters: m.chapters.flatMap((c, i) => (c.flags.overdue ? [] : [i])),
  }));
  return { weeks: [{ monday: MONDAY, minutes: 60, modules: loads }], currentWeek: 0 } as unknown as SemesterChart;
}

export function testPick(moduleCode: string, chapter: PlanChapter, to = 1): TodayPick {
  const { key, due } = chapter;
  return {
    kind: "chapter",
    id: `c|${key}`,
    rank: 3,
    due,
    minutes: 60,
    moduleCode,
    index: 0,
    key,
    from: 0,
    to,
    parts: [],
    overdue: false,
  } as TodayPick;
}
