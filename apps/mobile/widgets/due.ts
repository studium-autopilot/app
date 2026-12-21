/**
 * The next deadline or exam at a given moment, from the snapshot alone: the widget keeps counting days ("morgen", "in 5 Tagen")
 * and drops a row once it passed, for days without the app running.
 */
import {
  addDays,
  daysBetween,
  type BerlinTime,
  type IsoDate,
  type WidgetDue,
  type WidgetSnapshot,
} from "@studium-autopilot/core";
import { nameForms } from "../src/ui/charts/pure";
import { distance, joinParts, plural, shortDate, time } from "../src/ui/text";
import { inlineLine, lockLine, setText, type Room } from "./fit";
import type { DueItem } from "./props";

const LABEL: Readonly<Record<WidgetDue["kind"], string>> = {
  deadline: "Nächste Frist",
  exam: "Nächste Prüfung",
  interimTest: "Zwischentest",
};

/**
 * Without a title the lock screen may show (central and own ones), the module stands for the row: on the home screen by its name
 * (`title`), on the lock screen by its code; without a module the kind. Where a title doesn't fit its widget in any size, the
 * module's forms are its shorter ones (`fit.ts`), the kind never: "Frist" alone doesn't say which, the title's first words do.
 */
const KIND: Readonly<Record<WidgetDue["kind"], string>> = {
  deadline: "Frist",
  exam: "Prüfung",
  interimTest: "Zwischentest",
};

const SWATCH: Readonly<Record<WidgetDue["kind"], DueItem["swatch"]>> = {
  deadline: "deadline",
  exam: "exam",
  interimTest: "uni",
};

const isPeriod = (due: WidgetDue) => due.start !== due.end;
const isRunning = (due: WidgetDue, at: BerlinTime) => isPeriod(due) && due.start <= at.date;
/** The day and time that matter now: a running period's end, else the start. */
const keyDate = (due: WidgetDue, at: BerlinTime): IsoDate => (isRunning(due, at) ? due.end : due.start);
const keyMinute = (due: WidgetDue, at: BerlinTime) => (isRunning(due, at) ? due.endMinute : due.startMinute);
/** When the row passes on its last day: a single date's time (a deadline at 12:00, an exam's start), a period's end time. */
const passesAt = (due: WidgetDue) => (isPeriod(due) ? due.endMinute : due.startMinute);

function isOver(due: WidgetDue, at: BerlinTime): boolean {
  if (due.end !== at.date) return due.end < at.date;
  const minute = passesAt(due);
  return minute !== undefined && minute <= at.minute;
}

/** The round lock-screen widget's two lines: days to go, or today's time. */
function dial(days: number, minute: number | undefined): { dialValue: string; dialUnit: string } {
  if (days > 0) return { dialValue: String(days), dialUnit: plural(days, "Tag", "Tage") };
  return minute === undefined ? { dialValue: "heute", dialUnit: "" } : { dialValue: time(minute), dialUnit: "heute" };
}

/**
 * Where a row is drawn: the home widget's room for its title (with or without a note's line) and the sizes it may take, the lock
 * screen's for its head, and the width of the line above the clock.
 */
export interface DueFit {
  title: (note: boolean) => Room;
  sizes: readonly number[];
  head: Room;
  headSizes: readonly number[];
  inline: number;
}

const unique = (forms: readonly (string | undefined)[]) =>
  forms.filter((form, i): form is string => Boolean(form) && forms.indexOf(form) === i);

function item(due: WidgetDue, at: BerlinTime, fit: DueFit): DueItem {
  const day = keyDate(due, at);
  const minute = keyMinute(due, at);
  const running = isRunning(due, at);
  const days = daysBetween(at.date, day);
  const notes: string[] = [];
  if (running) notes.push("läuft");
  else if (isPeriod(due)) notes.push(`bis ${shortDate(due.end, at.date)}`);
  const marks: string[] = [];
  if (due.resit) marks.push("Nachholtermin");
  // From the cohort's chat: the widget can't show ⓘ, so it says the word.
  if (due.unofficial) marks.push("inoffiziell");
  else if (due.estimated) marks.push("geschätzt");
  // Lock screen: a code needs its kind, a central or own title stands alone.
  const coded = due.moduleCode === undefined ? KIND[due.kind] : `${KIND[due.kind]} ${due.moduleCode}`;
  // The kind alone only where there is no title: else a title that misses its room by a hair became "Frist" (review 23.11.).
  const kindOnly = due.title === undefined ? KIND[due.kind] : undefined;
  const head = setText(
    unique([due.title, due.moduleCode === undefined ? kindOnly : coded]),
    fit.head,
    fit.headSizes,
    "semibold",
  );
  const note = joinParts(...notes, ...marks);
  const title = setText(
    unique([due.title, ...(due.moduleName ? nameForms(due.moduleName) : []), due.moduleCode, kindOnly]),
    fit.title(note !== ""),
    fit.sizes,
    "semibold",
  );
  const soon =
    minute !== undefined && days <= 1 ? `${distance(day, at.date)}, ${time(minute)}` : distance(day, at.date);
  const countdown = running ? `endet ${soon}` : soon;
  const stamp = joinParts(
    minute === undefined ? shortDate(day, at.date) : `${shortDate(day, at.date)}, ${time(minute)}`,
    ...marks,
  );
  // A head on two lines leaves the rectangular widget one line below it, as its neighbours have: the countdown with the date
  // where that fits, else with the marks ("geschätzt"), which the countdown can't say; four lines reached its rounded corners.
  const below =
    head.lines > 1
      ? lockLine([joinParts(countdown, stamp), joinParts(countdown, ...marks), countdown], fit.head.width)
      : null;
  return {
    swatch: SWATCH[due.kind],
    label: LABEL[due.kind],
    title: title.text,
    titleSize: title.size,
    titleLines: title.lines,
    day: shortDate(day, at.date),
    meta: joinParts(distance(day, at.date), minute !== undefined && time(minute)),
    note,
    head: head.text,
    headSize: head.size,
    headLines: head.lines,
    countdown: below ?? countdown,
    stamp: below === null ? stamp : "",
    code: due.moduleCode ?? KIND[due.kind],
    ...dial(days, minute),
    // Above the clock there is room for about 30 characters: a module code with its kind rather than a long central title, and
    // a title without a code by its first words where it doesn't fit ("Anmeldefrist Steuern… heute"): the countdown stays whole.
    inline:
      due.moduleCode === undefined ? inlineLine(due.title ?? coded, countdown, fit.inline) : `${coded} ${countdown}`,
  };
}

/** Open deadlines and exams at `at`, soonest first; `kinds` narrows to e.g. deadlines only; their texts set to `fit`. */
export function dueItems(
  snapshot: WidgetSnapshot,
  at: BerlinTime,
  kinds: readonly WidgetDue["kind"][],
  limit: number,
  fit: DueFit,
): DueItem[] {
  return snapshot.due
    .filter((due) => kinds.includes(due.kind) && !isOver(due, at))
    .map((due) => ({ due, day: keyDate(due, at), minute: keyMinute(due, at) ?? 1440 }))
    .sort((a, b) => (a.day === b.day ? a.minute - b.minute : a.day < b.day ? -1 : 1))
    .slice(0, limit)
    .map(({ due }) => item(due, at, fit));
}

/** Instants (Berlin wall time) within `days` at which a shown deadline or exam passes, so the widget can move on. */
export function dueChanges(snapshot: WidgetSnapshot, from: BerlinTime, days: number): BerlinTime[] {
  const horizon = addDays(from.date, days);
  return snapshot.due.flatMap((due) => {
    const minute = passesAt(due);
    return minute !== undefined && due.end >= from.date && due.end <= horizon ? [{ date: due.end, minute }] : [];
  });
}
