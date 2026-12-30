/**
 * "Wo stehst du?" (`PlanSetup`): the modules it asks about with their chapters, what the student's bars say, and what the rest costs
 * per week. A module without a chapter list comes with the best one the device can propose, so every module has a bar at once and
 * nobody types before the plan works; the last resort is the weeks of its lecture (`suggestChapterLists`).
 */
import {
  chooseShare,
  draftMinutes,
  isLectureWeek,
  lectureStand,
  mondayOf,
  parseChapterText,
  semesterDates,
  semesterOfDate,
  targetAsGrade,
  weeklyPace,
  type IsoDate,
  type ListSuggestion,
  type ModuleCode,
  type PlanSettings,
  type SemesterName,
  type StudyData,
} from "@studium-autopilot/core";
import type { ModuleAnswer } from "../../services/planSetup";
import type { PlanSnapshot } from "../../services/planView";
import type { AssistantChange } from "../../state/assistantChanges";
import { count, joinParts, minutes, shortDate } from "../../ui/text";
import { sheetStart, withSuggestions } from "./chapterListModel";

/**
 * Whether the Lernplan asks "Wo stehst du?" before it shows a plan: open for this semester, and there is a module to ask about.
 * Not before the central data came (`loading`): the modules would show without their chapter lists.
 */
export const asksForStand = (plan: Pick<PlanSnapshot, "setup" | "modules" | "without">, loading: boolean): boolean =>
  !loading && plan.setup !== null && plan.modules.length + plan.without.length > 0;

export interface SetupModule {
  moduleCode: ModuleCode;
  exam: IsoDate;
  examEstimated: boolean;
  chapters: readonly { number: string; title: string; minutes: number; share: number }[];
  /** How many chapters the lecture has covered, by their dates or, where they have none, by the weeks gone (`estimated`). */
  lecture: { count: number; estimated: boolean };
  /** The chapters are a proposal, which the setup stores with this source; null: the module has its list. */
  proposal: { text: string; source: string } | null;
}

/** Per module how many chapters, from the first, the student's bar covers; a module not in it stays as it is stored. */
export type Stands = ReadonlyMap<ModuleCode, number>;

/** The modules with a list, then those with a proposal; `found` the device's suggestions per module. */
export function setupModules(
  plan: Pick<PlanSnapshot, "modules" | "without" | "lists">,
  found: ReadonlyMap<ModuleCode, readonly ListSuggestion[]>,
  calendar: StudyData["calendar"],
  today: IsoDate,
): SetupModule[] {
  const { lectureStart, lectureEnd } = semesterDates(calendar, semesterOfDate(today));
  const covered = (chapters: readonly { minutes: number; lectureDate?: IsoDate | null }[]) =>
    lectureStand(
      chapters.map((c) => ({ weight: c.minutes, lectureDate: c.lectureDate ?? null })),
      lectureStart,
      lectureEnd,
      today,
    );
  const planned = plan.modules.map((m): SetupModule => ({
    moduleCode: m.moduleCode,
    exam: m.exam,
    examEstimated: m.examEstimated,
    chapters: m.chapters,
    lecture: covered(m.chapters),
    proposal: null,
  }));
  const proposed = plan.without.flatMap(({ moduleCode, exam, examEstimated }): SetupModule[] => {
    const suggestions = found.get(moduleCode) ?? [];
    const start = sheetStart(moduleCode, semesterOfDate(today), plan.lists);
    const [choice] = withSuggestions(start, suggestions);
    if (!choice) return [];
    const weekly = suggestions.find((s) => s.source === choice.source)?.weekly;
    const chapters = parseChapterText(choice.text).map((c, i) => ({
      number: c.number ?? String(i + 1),
      title: c.title,
      minutes: draftMinutes(c),
      share: 0,
    }));
    if (!chapters.length) return [];
    return [
      {
        moduleCode,
        exam,
        examEstimated,
        chapters,
        lecture: weekly
          ? { count: weekly.filter((monday) => monday < mondayOf(today)).length, estimated: false }
          : covered(chapters),
        proposal: { text: choice.text, source: choice.source },
      },
    ];
  });
  return [...planned, ...proposed];
}

/**
 * Whether the device still looks for chapters to propose (`found` has no answer for a module yet, not even that there are none):
 * a plan made now would leave that module out, and the question would not come back.
 */
export const stillProposing = (
  without: readonly { moduleCode: ModuleCode }[],
  found: ReadonlyMap<ModuleCode, unknown>,
): boolean => without.some((module) => !found.has(module.moduleCode));

/** The modules whose stored stand an assistant's changes set; not those whose chapters it brought and the student's stayed. */
export const standsSetBy = (
  changes: readonly Pick<AssistantChange, "module" | "listKept">[],
): ReadonlySet<ModuleCode> =>
  new Set(changes.flatMap((change) => (change.module && !change.listKept ? [change.module] : [])));

/** "Plan beginnt" as chosen: with the lectures, or in the week it began in this semester, else in this one. */
export function planStart(
  choice: "start" | "week",
  held: PlanSettings["start"],
  now: { semester: SemesterName; monday: IsoDate; ms: number },
): NonNullable<PlanSettings["start"]> {
  const { semester, monday, ms } = now;
  if (choice === "start") return { semester, from: null };
  // Another semester's answer says nothing about what was known before this one's plan.
  const start = held?.semester === semester ? held : null;
  return { ...start, semester, from: start?.from ?? monday, at: start?.at ?? ms };
}

/** How many chapters from the first are understood without a gap: where the bar's handle stands. */
export function standOf(module: SetupModule, stands: Stands): number {
  const set = stands.get(module.moduleCode);
  if (set !== undefined) return Math.min(set, module.chapters.length);
  const open = module.chapters.findIndex((c) => c.share < 1);
  return open < 0 ? module.chapters.length : open;
}

/** The understood share of each chapter as the bar draws it: the student's, or as stored (an assistant's may have gaps). */
export function sharesOf(module: SetupModule, stands: Stands): number[] {
  const set = stands.get(module.moduleCode);
  return module.chapters.map((c, i) => (set === undefined ? c.share : i < set ? 1 : 0));
}

/** Its chapters are the weeks of the lecture, for want of an outline: the page calls them that. */
const byWeeks = (module: SetupModule): boolean => module.chapters.every((c) => isLectureWeek(c.title));

/** The line under a bar: what the bar says, in the chapter's own words. */
export function standLine(module: SetupModule, stands: Stands): string {
  const { chapters } = module;
  const weekly = byWeeks(module);
  const done = sharesOf(module, stands).filter((share) => share >= 1).length;
  if (done === chapters.length) return weekly ? "Alle Wochen verstanden" : "Alle Kapitel verstanden";
  if (!done) return weekly ? "Noch keine Woche verstanden" : "Noch kein Kapitel verstanden";
  const stand = standOf(module, stands);
  // An assistant ticked chapters further on: no single chapter names that.
  if (done !== stand) return `${done} von ${count(chapters.length, "Kapitel", "Kapiteln")} verstanden`;
  const last = chapters[stand - 1]!;
  return weekly ? `Bis zur ${last.title}` : `Bis ${last.number} ${last.title}`;
}

/** Where a proposal's chapters come from: "6 Kapitel aus den ILIAS-Sitzungen", "15 Vorlesungswochen statt Kapiteln". */
export function proposalLine(module: SetupModule): string | null {
  const { chapters, proposal } = module;
  if (!proposal) return null;
  return byWeeks(module)
    ? `${count(chapters.length, "Vorlesungswoche", "Vorlesungswochen")} statt Kapiteln`
    : `${count(chapters.length, "Kapitel", "Kapitel")} ${proposal.source}`;
}

/** Each bar at what the lecture has covered. */
export const atLecture = (modules: readonly SetupModule[]): Stands =>
  new Map(modules.map((m) => [m.moduleCode, m.lecture.count]));

export interface SetupPace {
  headline: string;
  text: string;
}

/** Hours of an estimate: to the half hour, from ten hours on to the hour. */
const about = (total: number) =>
  minutes(total >= 600 ? Math.round(total / 60) * 60 : Math.max(30, Math.round(total / 30) * 30));

/**
 * What the bars leave to learn, per week, and how far the student's study time goes. Before they said anything the hours of a whole
 * semester would stand there, a verdict on a question nobody answered: then it says what happens when they leave it so.
 */
export function setupPace(
  modules: readonly SetupModule[],
  stands: Stands,
  study: StudyData,
  settings: PlanSnapshot["settings"],
  today: IsoDate,
): SetupPace {
  if (!modules.some((m) => sharesOf(m, stands).some((share) => share > 0)))
    return {
      headline: "Noch nichts eingetragen",
      text: "Auch das ist in Ordnung: Dann fängt der Plan in jedem Modul vorne an.",
    };
  const dates = semesterDates(study.calendar, semesterOfDate(today));
  const monday = mondayOf(today);
  const { share } = chooseShare(settings.sharePercent, targetAsGrade(study.catalog.grades, study.profile.targetGrade));
  const pace = weeklyPace({
    modules: modules.map((m) => {
      const shares = sharesOf(m, stands);
      return { exam: m.exam, minutes: m.chapters.reduce((sum, c, i) => sum + c.minutes * (1 - shares[i]!), 0) };
    }),
    start: monday > dates.lectureStart ? monday : dates.lectureStart,
    share,
    breaks: dates.breaks.map((b) => ({ from: b.start, to: b.end })),
    daysOff: dates.daysOff.map((d) => d.date),
    factors: settings.weekFactors,
  });
  if (!pace) return { headline: "Alles verstanden", text: "Bis zu den Prüfungen bleibt Zeit zum Wiederholen." };
  const time = settings.minutes.reduce((sum, m) => sum + m, 0);
  const headline = `Etwa ${about(pace.minutes)} ${pace.until ? "je Woche" : "bis zur Prüfung"}`;
  // Before the comparison: next to nothing left would "fit" into no time at all.
  if (!time) return { headline, text: "Ohne Lernzeit plant Heute nichts davon ein." };
  if (!pace.until)
    return { headline, text: "Sie ist schon bald. Heute zeigt dir jeden Tag zuerst, was am dringendsten ist." };
  const until = `Dann hast du bis ${shortDate(pace.until, today)} alles verstanden.`;
  const fits = pace.minutes - time <= 15;
  return {
    headline,
    text: fits
      ? `${until} Das passt in deine Lernzeit.`
      : `Deine Lernzeit reicht für ${minutes(time)} davon. Heute zeigt dir jeden Tag zuerst, was am dringendsten ist.`,
  };
}

/** The setup's answer: every module shown, a proposal with its chapters. */
export function answerOf(modules: readonly SetupModule[], stands: Stands): ModuleAnswer[] {
  return modules.map((m) => ({
    moduleCode: m.moduleCode,
    understood: stands.get(m.moduleCode) ?? null,
    ...(m.proposal ? { list: m.proposal } : {}),
  }));
}

/**
 * The answer an assistant gave in the student's name: every module with chapters as it is stored. The device's own proposals aren't
 * in it: the student saw them neither here nor in the chat (the bars show them, and "Ohne Lernplan" offers them later).
 */
export const answerAsStored = (plan: Pick<PlanSnapshot, "modules">): ModuleAnswer[] =>
  plan.modules.map(({ moduleCode }) => ({ moduleCode, understood: null }));

const SCALE = 30;
const WEEKDAYS = 5;
/** Monday to Friday the same, half of it on Saturday: the shape the defaults have. */
const evenWeek = (day: number) => [...Array.from({ length: WEEKDAYS }, () => day), Math.round(day / 2 / 15) * 15, 0];
const isEven = (week: readonly number[]) => evenWeek(week[0] ?? 0).every((m, i) => m === week[i]);

/** The week's study time a step (half an hour a day) longer or shorter; days set one by one move together, free days stay free. */
export function stepWeek(week: readonly number[], direction: 1 | -1, max: number): number[] {
  // The shortest day is half an hour; one that is shorter or free already stays as it is.
  const step = (m: number) => (direction > 0 ? Math.min(max, m + SCALE) : Math.min(m, Math.max(SCALE, m - SCALE)));
  if (isEven(week)) return evenWeek(step(week[0] ?? 0));
  return week.map((m) => (m ? step(m) : 0));
}

/** "2 Std. am Tag" and "Mo–Fr, samstags 1 Std. · 11 Std. je Woche"; days set one by one as the week's sum alone. */
export function weekTimeText(week: readonly number[]): { value: string; meta: string } {
  const sum = `${minutes(week.reduce((a, b) => a + b, 0))} je Woche`;
  if (!week.some(Boolean)) return { value: "keine Zeit", meta: "Ohne Lernzeit bleibt Heute leer" };
  if (!isEven(week)) return { value: sum, meta: "Tage einzeln eingestellt" };
  return {
    value: `${minutes(week[0]!)} am Tag`,
    meta: joinParts(`Mo bis Fr, samstags ${minutes(week[WEEKDAYS]!)}`, sum),
  };
}
