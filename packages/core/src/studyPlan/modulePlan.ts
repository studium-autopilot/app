/**
 * Everything for one module's plan in one call: understood shares from the ticks, weights, lecture progress, target date, the
 * weekly plan, lecture alignment when pre-learning is off, status and chapter flags. Which exam date, lecture period and
 * semester apply comes from the study rules; this function only combines.
 */
import { addDays, mondayOf, type IsoDate } from "../time/isoDate";
import { alignToLectures, lectureBounds, reachedFlags } from "./lecture";
import { plan, type StudyPlan } from "./plan";
import { chapterFlags, moduleStatus, type ChapterFlags, type PlanStatus } from "./status";
import { targetDate } from "./target";
import { understoodShares } from "./ticks";
import { chapterMinutes } from "./today";
import type { Break, Chapter, ChapterKey, ChapterList, WeekFactors } from "./types";
import { chapterWeights, timeLevel } from "./weights";

export interface ModulePlanInput {
  list: ChapterList;
  /** Ticked chapter and sub-chapter keys. */
  done: ReadonlySet<ChapterKey>;
  lectureStart: IsoDate;
  lectureEnd: IsoDate | null;
  /** The student's own plan start ("plan from today"). */
  since?: IsoDate | null;
  exam: IsoDate;
  share: number;
  preLearn: boolean;
  /** "Time per chapter": weight chapters by how often past exams asked for them. */
  timePerChapter: boolean;
  breaks: readonly Break[];
  daysOff: readonly IsoDate[];
  factors?: WeekFactors;
  today: IsoDate;
}

export interface ModulePlan {
  weights: number[];
  /** Minutes for each whole chapter, for "Heute". */
  minutes: number[];
  shares: number[];
  /** Material is there (`hasMaterial`). */
  available: boolean[];
  reached: boolean[];
  plan: StudyPlan;
  /** Due Sunday per chapter after lecture alignment. */
  due: IsoDate[];
  estimated: boolean[];
  /** "Understood by": from the share, later when the lectures hold it back. */
  target: IsoDate;
  status: PlanStatus;
  flags: ChapterFlags[];
}

/**
 * Material for a chapter is there: the lecture covered it, its slides are in ILIAS (the export sets `folien` only for a slide
 * document that exists), or it has a free textbook chapter. The chapters of an own list are there: the student entered them.
 */
const hasMaterial = (list: ChapterList, chapter: Chapter) =>
  list.own === true || chapter.lectureDate !== null || chapter.slides !== null || chapter.url !== null;

export function buildModulePlan(input: ModulePlanInput): ModulePlan {
  const { list, today } = input;
  const chapters = list.chapters;
  const shares = understoodShares(list, input.done);
  const sized = chapters.map((c) => ({
    pages: c.pages,
    partCount: c.parts.length,
    level: timeLevel(c, list.pastExams, input.timePerChapter),
  }));
  // An own chapter's minutes are the student's where given; an own list weighs its chapters by their minutes, which already
  // follow the pages, so the student's own times shape the plan too.
  const minutes = chapters.map((c, i) => c.minutes ?? chapterMinutes(sized[i]!));
  const weights = list.own ? minutes : chapterWeights(sized);
  const reached = reachedFlags(
    chapters.map((c) => c.lectureDate),
    today,
    input.lectureEnd,
  );
  const available = chapters.map((c) => hasMaterial(list, c));
  const start = input.since && input.since > input.lectureStart ? input.since : input.lectureStart;
  const planTarget = targetDate(start, input.exam, input.share);
  const studyPlan = plan({
    chapters: chapters.map((c, i) => ({
      weight: weights[i]!,
      share: shares[i]!,
      deadline: c.interimTestDate ? addDays(mondayOf(c.interimTestDate), -1) : null,
    })),
    start,
    target: planTarget,
    today,
    breaks: input.breaks,
    daysOff: input.daysOff,
    ...(input.factors ? { factors: input.factors } : {}),
  });
  let due = studyPlan.due;
  let estimated = chapters.map(() => false);
  let target = planTarget;
  if (!input.preLearn) {
    const end = input.lectureEnd && input.lectureEnd < input.exam ? input.lectureEnd : input.exam;
    const bounds = lectureBounds(
      chapters.map((c, i) => ({ weight: weights[i]!, lectureDate: c.lectureDate })),
      input.lectureStart,
      end,
    );
    const aligned = alignToLectures(studyPlan.due, bounds, input.exam);
    due = aligned.due;
    estimated = aligned.estimated;
    for (const date of due) if (date > target) target = date;
  }
  const statusChapters = chapters.map((_, i) => ({
    share: shares[i]!,
    available: available[i]!,
    reached: reached[i]!,
  }));
  return {
    weights,
    minutes,
    shares,
    available,
    reached,
    plan: studyPlan,
    due,
    estimated,
    target,
    status: moduleStatus({ chapters: statusChapters, due, today, target, exam: input.exam, preLearn: input.preLearn }),
    flags: chapterFlags({
      chapters: chapters.map((c, i) => ({
        available: available[i]!,
        reached: reached[i]!,
        interimTestDate: c.interimTestDate,
      })),
      due,
      today,
      preLearn: input.preLearn,
      estimated,
    }),
  };
}
