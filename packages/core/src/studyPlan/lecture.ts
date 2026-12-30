/**
 * Following the lecture. A chapter is "reached" once a lecture covered it; when the list carries no lecture dates at all, or the
 * lecture period is over, every chapter counts as reached (in the exam season a chapter the list never dated stayed "not reached",
 * and Heute showed it due on a past date without "überfällig", review o1). With "learn before the lecture" switched off, a chapter is due at the earliest on the Sunday of the
 * week after its lecture; chapters the lecture hasn't covered yet are estimated: the rest of the lecture period is spread over
 * them by weight, the chapter the lecture is currently in counting too.
 */
import { addDays, daysBetween, mondayOf, type IsoDate } from "../time/isoDate";

export function reachedFlags(
  lectureDates: readonly (IsoDate | null)[],
  today: IsoDate,
  lectureEnd: IsoDate | null = null,
): boolean[] {
  const tracked = lectureDates.some((date) => date !== null);
  const over = lectureEnd !== null && today > lectureEnd;
  return lectureDates.map((date) => over || !tracked || (date !== null && date <= today));
}

export interface LectureBound {
  /** Due at the earliest on this Sunday. */
  earliest: IsoDate;
  /** Estimated from the lecture period, not from a lecture date. */
  estimated: boolean;
}

const sundayAfterWeekOf = (day: IsoDate) => addDays(mondayOf(day), 13);

export function lectureBounds(
  chapters: readonly { weight: number; lectureDate: IsoDate | null }[],
  lectureStart: IsoDate,
  lectureEnd: IsoDate | null,
): LectureBound[] {
  let last = -1;
  chapters.forEach((chapter, i) => {
    if (chapter.lectureDate) last = i;
  });
  const lastDate = last >= 0 ? chapters[last]!.lectureDate : null;
  const from = lastDate ?? lectureStart;
  const front = last >= 0 ? chapters[last]!.weight : 0;
  const rest = chapters.slice(last + 1).reduce((sum, c) => sum + c.weight, 0);
  const span = Math.max(0, daysBetween(from, lectureEnd ?? from));
  let running = front;
  return chapters.map((chapter, i) => {
    if (chapter.lectureDate) return { earliest: sundayAfterWeekOf(chapter.lectureDate), estimated: false };
    if (i < last) {
      // A chapter the lecture skipped counts as covered with the next one that has a date.
      const next = chapters.slice(i + 1).find((c) => c.lectureDate)?.lectureDate ?? from;
      return { earliest: sundayAfterWeekOf(next), estimated: false };
    }
    const day = addDays(from, Math.round((span * running) / (front + rest || 1)));
    running += chapter.weight;
    return { earliest: sundayAfterWeekOf(day), estimated: true };
  });
}

/**
 * How many chapters, from the first, the lecture has covered: by their dates (one it skipped with the next that has a date), and
 * past the last date by the same estimate as above, up to the start of today's week (`estimated` when one counts only by that).
 */
export function lectureStand(
  chapters: readonly { weight: number; lectureDate: IsoDate | null }[],
  lectureStart: IsoDate,
  lectureEnd: IsoDate | null,
  today: IsoDate,
): { count: number; estimated: boolean } {
  if (today < lectureStart) return { count: 0, estimated: false };
  const over = lectureEnd !== null && today > lectureEnd;
  const bounds = lectureBounds(chapters, lectureStart, lectureEnd);
  const covered = chapters.map((_, i) => {
    const date = chapters.slice(i).find((c) => c.lectureDate)?.lectureDate;
    return date ? date <= today : over || bounds[i]!.earliest < sundayAfterWeekOf(today);
  });
  const open = covered.indexOf(false);
  const count = open < 0 ? chapters.length : open;
  return { count, estimated: !over && bounds.slice(0, count).some((bound) => bound.estimated) };
}

/** Later of plan and lecture, at most the Sunday before the exam week. */
export function alignToLectures(
  due: readonly IsoDate[],
  bounds: readonly LectureBound[],
  exam: IsoDate,
): { due: IsoDate[]; estimated: boolean[] } {
  const latest = addDays(mondayOf(exam), -1);
  const aligned = due.map((date, i) => {
    const bound = bounds[i];
    const later = bound && bound.earliest > date ? bound.earliest : date;
    return later < latest ? later : latest;
  });
  return { due: aligned, estimated: aligned.map((date, i) => !!bounds[i]?.estimated && date === bounds[i]?.earliest) };
}
