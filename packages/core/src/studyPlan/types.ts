/**
 * Shared shapes of the study plan. Chapter lists come from the central `kapitel.json` (`central/schemas/chapters.ts`); everything else is
 * computed from them, the student's ticks and the semester calendar. Dates are Europe/Berlin calendar days (`IsoDate`).
 */
import type { ModuleCode } from "../moduleCode";
import type { IsoDate } from "../time/isoDate";

/** Stable identity of a chapter or sub-chapter; ticks are stored under it. Format: see `keys.ts`. */
export type ChapterKey = string;

export interface ChapterPart {
  key: ChapterKey;
  number: string;
  title: string;
}

export interface Chapter {
  key: ChapterKey;
  /** "1", "2.3", "IV", "E" as in the lecture's outline. */
  number: string;
  title: string;
  /** Slide pages of the chapter: its weight in the plan. */
  pages: number | null;
  /** Number of the slide document that covers the chapter, when it differs from the chapter number. */
  slides: number | null;
  /** A freely available textbook chapter (https on an allowed host). */
  url: string | null;
  /** First lecture of this semester that covered the chapter; never in the future. */
  lectureDate: IsoDate | null;
  /** First interim test that asks for the chapter. */
  interimTestDate: IsoDate | null;
  /** In how many of the counted past exams the chapter appeared (see `ChapterList.pastExams`). */
  inPastExams: number | null;
  /** The student's own time for the chapter (own lists, `ownList.ts`); else by pages, sub-chapters or 45 minutes. */
  minutes?: number | null;
  parts: ChapterPart[];
}

export interface ChapterList {
  moduleCode: ModuleCode;
  /** "WS 2026/27" or "SS 2027". */
  semester: string;
  /** Where the list comes from (a slide, a textbook), plain text. */
  source: string;
  /** Partly estimated (e.g. textbook units the lecture hasn't named yet). */
  provisional: boolean;
  /** How many past exams were counted for `Chapter.inPastExams`. */
  pastExams: number | null;
  /** The student's own list (`ownList.ts`): every chapter is there to learn, and the plan starts at `since`. */
  own?: boolean;
  /** An own list's plan start (the week it was made); null: with the lectures. */
  since?: IsoDate | null;
  chapters: Chapter[];
}

/** A lecture-free period, both days inclusive. */
export interface Break {
  from: IsoDate;
  to: IsoDate;
}

/** The student's "less time" per week: Monday of the week → share of a normal week, 0–1. */
export type WeekFactors = Readonly<Record<IsoDate, number>>;

/** "Time per chapter": less (×0.5), normal, more (×1.5). */
export type TimeLevel = "less" | "normal" | "more";
