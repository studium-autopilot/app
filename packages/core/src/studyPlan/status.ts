/**
 * Where a module stands, as enums and counts (the app writes the sentences): on track, ahead, behind (only chapters that are
 * available and that the lecture already covered), pre-learn (due and available but before their lecture), waiting (the due
 * chapters aren't uploaded yet), exam preparation after the target, exam past. Plus per-chapter flags.
 */
import { addDays, mondayOf, type IsoDate } from "../time/isoDate";

const EPS = 1e-6;

export type PlanStatusKind =
  | "examPast"
  | "preparation"
  | "done"
  | "behind"
  | "preLearn"
  | "waiting"
  | "ahead"
  | "onTrack";

export interface StatusChapter {
  share: number;
  available: boolean;
  reached: boolean;
}

export interface PlanStatus {
  kind: PlanStatusKind;
  /** Chapters behind (behind), to pre-learn (preLearn), overdue but not uploaded (waiting), ahead (ahead), open (preparation). */
  count: number;
  /** Open chapters due by this Sunday (in preparation: all open ones). */
  thisWeek: number[];
}

export function moduleStatus(input: {
  chapters: readonly StatusChapter[];
  due: readonly IsoDate[];
  today: IsoDate;
  target: IsoDate;
  exam: IsoDate | null;
  preLearn: boolean;
}): PlanStatus {
  const { chapters, due, today } = input;
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const open = chapters.flatMap((c, i) => (c.share < 1 - EPS ? [i] : []));
  const thisWeek = open.filter((i) => (due[i] ?? "") <= sunday);
  const result = (kind: PlanStatusKind, count: number, week: number[]): PlanStatus => ({ kind, count, thisWeek: week });
  if (input.exam && today > input.exam) return result("examPast", 0, []);
  if (today > input.target) return result("preparation", open.length, open);
  if (!open.length) return result("done", 0, []);
  const overdue = open.filter((i) => (due[i] ?? "") < monday);
  if (overdue.length) {
    const behind = overdue.filter((i) => chapters[i]!.available && chapters[i]!.reached);
    if (behind.length) return result("behind", behind.length, thisWeek);
    const pre = input.preLearn ? overdue.filter((i) => chapters[i]!.available) : [];
    if (pre.length) return result("preLearn", pre.length, thisWeek);
    return result("waiting", overdue.length, thisWeek);
  }
  const ahead = chapters.filter((c, i) => c.share >= 1 - EPS && (due[i] ?? "") > sunday).length;
  return ahead ? result("ahead", ahead, thisWeek) : result("onTrack", 0, thisWeek);
}

export interface ChapterFlags {
  /** Due before this week, available, covered by the lecture and still open. */
  overdue: boolean;
  /** Due before this week but not overdue (not uploaded or not covered yet): show the reason, not a past date. */
  pastDue: boolean;
  notAvailable: boolean;
  /** "before": can be learned before its lecture; "after": waits for the lecture (pre-learning switched off). */
  lecture: "before" | "after" | null;
  /** Upcoming interim test asking for the chapter. */
  interimTest: IsoDate | null;
  /** Due date estimated from the lecture period. */
  estimated: boolean;
}

export function chapterFlags(input: {
  chapters: readonly { available: boolean; reached: boolean; interimTestDate: IsoDate | null }[];
  due: readonly IsoDate[];
  today: IsoDate;
  preLearn: boolean;
  estimated?: readonly boolean[];
}): ChapterFlags[] {
  const monday = mondayOf(input.today);
  const sunday = addDays(monday, 6);
  return input.chapters.map((chapter, i) => {
    const due = input.due[i] ?? "";
    const overdue = due < monday && chapter.available && chapter.reached;
    const pastDue = due < monday && !overdue;
    const lectureNote = chapter.available && !chapter.reached && (pastDue || (input.preLearn && due <= sunday));
    return {
      overdue,
      pastDue,
      notAvailable: !chapter.available,
      lecture: lectureNote ? (input.preLearn ? "before" : "after") : null,
      interimTest: chapter.interimTestDate && chapter.interimTestDate >= input.today ? chapter.interimTestDate : null,
      estimated: input.estimated?.[i] ?? false,
    };
  });
}
