/** What Heute's designs on a phone draw: the facts of the moment, worked out once (`dayOf`), without a colour or a size of a design's own. */
import type { IsoDate } from "@studium-autopilot/core";

/** A room as the plate beside its door says it: "Raum" over "037", the building apart. */
export interface Door {
  building: string | null;
  label: string | null;
  number: string;
}

/** A class or an exam of the drawn day. */
export interface Block {
  key: string;
  start: number;
  end: number;
  /** False for an exam without a published end: `end` is then only how long it is drawn, and no text may say it. */
  ends: boolean;
  colour: string;
  name: string;
  /** "Vorlesung"; none for an exam or a course without a kind. */
  kind: string | null;
  /** The student's group of a tutorial ("Gruppe 4"), as the course names it. */
  group: string | null;
  door: Door | null;
  /** The door it usually has, when it moved. */
  before: Door | null;
  /** The room in one line, building first ("Kupferbau, Hörsaal 21"), or how many groups meet; null where nothing is known. */
  place: string | null;
  off: boolean;
  /** What the course changed, in a word ("fällt aus", "Raum geändert"), or an exam's guess ("geschätzt"). */
  state: string | null;
  /** The usual time where it moved ("statt 10:00–12:00"). */
  was: string | null;
  /** What the cohort's chat says of it. */
  chat: string | null;
  /** The student's own group isn't known, so the class may not be theirs: "je nach Gruppe" stands on it, cancelled or not. */
  unsure: boolean;
  exam: boolean;
  /** Has a start; an exam without one stands by its day only. */
  timed: boolean;
  open: () => void;
  /** Everything above as VoiceOver reads it. */
  spoken: string;
}

export interface HorizonDay {
  date: IsoDate;
  weekend: boolean;
  /** Lecture-free by a break or a day off. */
  free: boolean;
  /** A day off's name ("Allerheiligen"). */
  holiday: string | null;
  /** The next deadline's day (`Day.deadline`). */
  deadline: boolean;
  /** An exam of the student's. */
  exam: boolean;
  /** Another deadline than the next one. */
  due: boolean;
  /** That deadline's module ("Mathe"); null without one, and without another deadline. */
  dueFor: string | null;
  /** The colours of that day's classes, in order. */
  classes: readonly string[];
  /** The day of the next class or exam, the horizon's last. */
  back: boolean;
}

/** A week of a horizon too long for its days (`Day.weeks`). */
export type HorizonWeek = Omit<HorizonDay, "date" | "holiday" | "weekend" | "dueFor"> & { monday: IsoDate };

/** A change of the timetable the student hasn't seen in Änderungen: "Di" "Jahresabschluss" "fällt aus". */
export interface News {
  key: string;
  date: IsoDate;
  /** Its (first) day: "heute", "morgen", within six days the weekday ("Di"), else with the date ("Do 07.01."). */
  when: string;
  /** "+ 3 Termine" where the same change holds for more days. */
  more: string | null;
  name: string;
  word: string;
  off: boolean;
}

/** Whether what is next runs, comes later today, within the week, or lies further away; `none` without anything ahead. */
export type Moment = "running" | "today" | "soon" | "far" | "none";

export interface Deadline {
  title: string;
  date: IsoDate;
  /** Days to it. */
  left: number;
  /** "in 2 Tagen", "heute". */
  distance: string;
  /** "12:00" */
  at: string | null;
  /** The whole of it, as the app says it elsewhere ("Mi 18.11. · in 2 Tagen · 12:00", "läuft · bis …"). */
  when: string;
  soon: boolean;
  /** "geschätzt" or what the chat's word is called; null for an official date. */
  guess: string | null;
  open: () => void;
}

export interface Registration {
  key: string;
  count: number;
  /** "4 Prüfungen nicht angemeldet" */
  what: string;
  /** "noch 4 Tage"; empty for a window without a published end. */
  left: string;
  /** Null without a published end. */
  days: number | null;
  warn: boolean;
  open: () => void;
}

export interface Day {
  today: IsoDate;
  minute: number;
  moment: Moment;
  /** The day drawn: today while something of it is left, else the next one with something on. */
  date: IsoDate;
  /** Days from today to `date`. */
  away: number;
  /** All of the drawn day, what is over today too. */
  blocks: readonly Block[];
  lead: Block | null;
  /** Parallel to the lead. */
  beside: readonly Block[];
  /** The drawn day's other entries still ahead, cancelled ones too, and what fell out today before a lead of another day. */
  later: readonly Block[];
  /** The one number of the moment: minutes, a clock time or days, with what stands before and after it. */
  big: { before: string; value: string; unit: string; after: string };
  /** What the time is called where the next class lies far away: "Weihnachtspause", "Vorlesungsfrei"; null while lectures run. */
  pause: string | null;
  /** From today to the drawn day, both counted; empty today, and where it is longer than `HORIZON_DAYS` (`weeks` then). */
  horizon: readonly HorizonDay[];
  /** From today's week to the drawn day's where `horizon` would be too long. */
  weeks: readonly HorizonWeek[];
  dayOf: (date: IsoDate) => HorizonDay;
  registrations: readonly Registration[];
  /** The unseen changes: `news` those of the timetable, `ilias` how many in ILIAS; null without any. */
  changes: { count: number; ilias: number; spoken: string; open: () => void } | null;
  news: readonly News[];
  documents: { count: number; open: () => void } | null;
  deadline: Deadline | null;
  /** What stands in the deadline's place: "Noch nicht geladen", "keine" with a second line. */
  noDeadline: { value: string; sub?: string };
  /** The next exam, unless it is the lead. */
  exam: Deadline | null;
  /** An interim test within the week that the drawn day doesn't show itself: the next exam (`exam`) is never one. */
  test: Deadline | null;
  /** In the exam's place "Termin folgt" or "Noch nicht geladen"; null where it is the lead or the programme has none in the app. */
  noExam: { value: string; open: () => void } | null;
  /** Today's part of the Lernplan in minutes, in words (`value`, `sub`) as Lernen's tile says it; null for a programme without one. */
  learn: { open: number; spent: number; value: string; sub?: string; go: () => void } | null;
  /** Flashcards due. */
  cards: { count: number; open: () => void };
  /** Without anything ahead: what the calendar says of the time, or that the data isn't there yet. */
  empty: { title: string; meta: string } | null;
  /** The way to the Uni-Login where nothing is ahead without one; else its card stands with the page's other notices. */
  login: { refused: boolean; text: string; button: string; open: () => void; later: (() => void) | null } | null;
  /** How old the data is once that matters ("Keine Verbindung · Stand 08:12"). */
  age: { text: string; warn: boolean } | null;
}
